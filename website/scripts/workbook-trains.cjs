// Optional typed tables inside the existing bookingRecords source family.
// Legacy manifests have none of these tables or bindings and decode unchanged.
const assert=require('node:assert/strict'),{fields,passengerFields}=require('./train-bookings.cjs');
const scalar=fields.filter(k=>!['travellers','seatLayout','notes'].includes(k));
const headers={
 'Train Records':['Train ID','Order',...scalar,'Notes','备注'],
 'Train Passengers':['Passenger row ID','Train ID','Order',...passengerFields],
 'Train Seats':['Train ID','Group order','Seat order','Letter'],
 'Train Checklist Links':['Item row ID','Train ID']
};
function prepare(rows){
 const bookings=JSON.parse(rows.find(r=>r[11]==='bookings')?.[12]??'{}'),checklist=JSON.parse(rows.find(r=>r[11]==='bookingChecklist')?.[12]??'{}'),links=(checklist.items??[]).filter(i=>i.record?.kind==='train');
 if(!Object.hasOwn(bookings,'trains')&&!links.length)return null;
 const tables=Object.fromEntries(Object.entries(headers).map(([n,h])=>[n,[h.slice()]])),binding={present:Object.hasOwn(bookings,'trains'),records:{},passengers:{},links:{}};
 for(const [i,train]of (bookings.trains??[]).entries()){
  const id=train.id;assert(!binding.records[id],'Duplicate train source identity');binding.records[id]={fields:Object.keys(train),order:i+1,...(train.seatLayout?{layout:train.seatLayout.seatGroups.map(g=>g.length)}:{})};
  tables['Train Records'].push([id,i+1,...scalar.map(k=>train[k]??''),...(train.notes??['',''])]);
  for(const [p,person]of train.travellers.entries()){const pid=id+'-person-'+(p+1);binding.passengers[pid]={fields:Object.keys(person),parent:id,order:p+1};tables['Train Passengers'].push([pid,id,p+1,...passengerFields.map(k=>person[k]??'')]);}
  for(const [g,group]of (train.seatLayout?.seatGroups??[]).entries())for(const [s,letter]of group.entries())tables['Train Seats'].push([id,g+1,s+1,letter]);
 }
 for(const item of links){const id='checklist-'+require('./itinerary-diff.cjs').digest(item.id).slice(0,16);binding.links[id]=item.record.id;tables['Train Checklist Links'].push([id,item.record.id]);}
 return {binding,tables};
}
function decode(binding,tables){
 assert.ok(binding&&Object.keys(binding).sort().join()==='links,passengers,present,records'&&typeof binding.present==='boolean','Invalid train bindings');
 for(const key of ['records','passengers','links'])assert.ok(binding[key]&&typeof binding[key]==='object'&&!Array.isArray(binding[key]),'Invalid train binding map');
 const presence=(bound,allowed,keys)=>{
  assert.ok(bound&&Object.keys(bound).every(k=>keys.includes(k))&&Array.isArray(bound.fields)&&new Set(bound.fields).size===bound.fields.length&&bound.fields.every(k=>allowed.includes(k))&&Number.isSafeInteger(bound.order)&&bound.order>0,'Invalid train presence binding');
 };
 for(const bound of Object.values(binding.records)){presence(bound,fields,['fields','order','layout']);assert.ok(['id','date','route','routeZh','travellers'].every(k=>bound.fields.includes(k)),'Missing train presence binding');if(bound.fields.includes('seatLayout'))assert.ok(Array.isArray(bound.layout)&&bound.layout.length<=4&&bound.layout.every(n=>Number.isSafeInteger(n)&&n>0&&n<=6),'Invalid train layout binding');else assert.ok(!Object.hasOwn(bound,'layout'),'Unexpected train layout binding');}
 for(const bound of Object.values(binding.passengers)){presence(bound,passengerFields,['fields','parent','order']);assert.ok(Object.hasOwn(binding.records,bound.parent),'Orphan train passenger binding');}
 for(const id of Object.values(binding.links))assert.ok(Object.hasOwn(binding.records,id),'Orphan train checklist binding');
 assert.ok(binding.present||!Object.keys(binding.records).length,'Absent train root has records');
 const data={};
 for(const [name,header]of Object.entries(headers)){
  const table=tables[name];assert.ok(Array.isArray(table)&&table.length<=20000,'Missing train table');assert.deepEqual(table[0],header,'Unexpected train columns');
  data[name]=table.slice(1).map(row=>{assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(c=>typeof c==='string'||typeof c==='number'&&Number.isFinite(c)),'Invalid train cells');return header.map((_,i)=>row[i]??'');});
 }
 const seen=new Set(),peopleSeen=new Set(),seatsSeen=new Set(),linksSeen=new Set(),out=[];
 const value=(names,row,present,offset)=>Object.fromEntries(names.flatMap((k,i)=>{const v=row[offset+i];if(!present.includes(k)){assert.equal(v,'','Unexpected absent train field value');return [];}assert.equal(typeof v,'string','Train source text must stay text');return [[k,v]];}));
 for(const row of data['Train Records']){
  const [id,order]=row,bound=binding.records[id];assert.ok(bound&&!seen.has(id),'Unexpected/duplicate train entity');seen.add(id);assert.equal(String(order),String(bound.order),'Reordered train source');assert.equal(row[2+scalar.indexOf('id')],id,'Train identity changed');
  assert.ok(bound.fields.every(k=>fields.includes(k)),'Unknown train presence field');const train=value(scalar,row,bound.fields,2);train.travellers=[];
  if(bound.fields.includes('notes'))train.notes=row.slice(2+scalar.length,4+scalar.length);else assert.ok(row.slice(2+scalar.length).every(v=>v===''),'Unexpected absent train notes');
  for(const personRow of data['Train Passengers'].filter(r=>r[1]===id)){
   const [pid,parent,porder]=personRow,pbound=binding.passengers[pid];assert.ok(pbound&&!peopleSeen.has(pid),'Unexpected/duplicate train passenger');peopleSeen.add(pid);assert.equal(parent,pbound.parent,'Reassigned train passenger');assert.equal(String(porder),String(pbound.order),'Reordered train passenger');assert.ok(pbound.fields.every(k=>passengerFields.includes(k)),'Unknown train passenger presence field');train.travellers.push({order:pbound.order,value:value(passengerFields,personRow,pbound.fields,3)});
  }
  train.travellers=train.travellers.sort((a,b)=>a.order-b.order).map(p=>p.value);
  if(bound.fields.includes('seatLayout')){
   assert.ok(Array.isArray(bound.layout)&&bound.layout.length,'Missing train layout binding');train.seatLayout={seatGroups:bound.layout.map((size,g)=>Array.from({length:size},(_,s)=>{const matches=data['Train Seats'].filter(r=>r[0]===id&&String(r[1])===String(g+1)&&String(r[2])===String(s+1));assert.equal(matches.length,1,'Missing/duplicate train layout seat');seatsSeen.add(id+'/'+(g+1)+'/'+(s+1));return matches[0][3];}))};
  }
  out.push({order:bound.order,value:train});
 }
 assert.deepEqual([...seen].sort(),Object.keys(binding.records).sort(),'Missing train source entity');assert.deepEqual([...peopleSeen].sort(),Object.keys(binding.passengers).sort(),'Missing train passenger');assert.equal(seatsSeen.size,data['Train Seats'].length,'Unexpected train layout row');
 const links={};for(const [item,id]of data['Train Checklist Links']){assert.ok(Object.hasOwn(binding.links,item)&&!linksSeen.has(item),'Unexpected/duplicate train checklist link');assert.equal(id,binding.links[item],'Train checklist identity changed');linksSeen.add(item);links[item]=id;}
 assert.deepEqual([...linksSeen].sort(),Object.keys(binding.links).sort(),'Missing train checklist link');
 return {present:binding.present,trains:out.sort((a,b)=>a.order-b.order).map(t=>t.value),links};
}
module.exports={headers,prepare,decode};
