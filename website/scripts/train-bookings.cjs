// Prepared rail records. Identities and geometry are source data, never inferred from prose.
const assert=require('node:assert/strict');
const fields=['id','date','number','route','routeZh','time','label','journeyId','sourceId','travellers','seatLayout','status','notes'];
const passengerFields=['id','en','zh','portrait','carriage','seat','cabin','bookingCode','ticket','status'];
const shapes={
 'bookings.trains[]':fields.join(' '),
 'bookings.trains[].travellers[]':passengerFields.join(' '),
 'bookings.trains[].seatLayout':'seatGroups'
};
const seat=value=>{const match=String(value??'').replace(/\s/g,'').toUpperCase().match(/^0*([1-9]\d{0,2})([A-Z])$/);return match?{row:String(Number(match[1])),letter:match[2]}:null;};
const carriage=value=>/^\d{1,3}$/.test(String(value??''))?String(Number(value)):null;
function validate(trains,sections,label='trains'){
 if(trains===undefined)return;
 assert.ok(Array.isArray(trains)&&trains.length<=100,'Expected bounded train records: '+label);
 const ids=new Set(),joins=new Set();
 const scalar=(value,at)=>assert.ok(typeof value==='string'&&value.trim()&&value.length<=300&&!/[\r\n]/.test(value),'Expected prepared train text: '+at);
 const slug=(value,at)=>assert.match(value??'',/^[a-z][a-z0-9-]{0,79}$/,'Expected stable train identity: '+at);
 for(const [i,train]of trains.entries()){
  const at=label+'['+i+']';assert.ok(train&&typeof train==='object'&&!Array.isArray(train),'Expected train record: '+at);
  assert.ok(Object.keys(train).every(k=>fields.includes(k)),'Unexpected train field: '+at);
  for(const key of ['id','date','route','routeZh','travellers'])assert.ok(Object.hasOwn(train,key),'Missing train field: '+at+'.'+key);
  slug(train.id,at);assert(!ids.has(train.id),'Duplicate train identity: '+at);ids.add(train.id);
  assert.match(train.date??'',/^\d{4}-\d\d-\d\d$/);assert.equal(new Date(train.date).toISOString().slice(0,10),train.date,'Invalid train date: '+at);
  assert.ok(train.journeyId||train.sourceId,'Train needs an exact journey or source binding: '+at);
  for(const key of ['number','route','routeZh','time','label','status'])if(train[key]!==undefined)scalar(train[key],at+'.'+key);
  if(train.notes!==undefined){assert.ok(Array.isArray(train.notes)&&train.notes.length===2,'Expected bilingual train notes: '+at);train.notes.forEach(v=>assert.ok(typeof v==='string'&&v.trim(),'Expected bilingual train notes: '+at));}
  for(const key of ['route','routeZh'])assert.ok(train[key].split(/\s*(?:→|->)\s*/).length===2&&train[key].split(/\s*(?:→|->)\s*/).every(v=>v.trim()),'Train route needs exact station endpoints: '+at+'.'+key);
  const route=sections?.route?.[train.date]??sections?.arrival?.[train.date];
  for(const key of ['journeyId','sourceId'])if(train[key]!==undefined){
   slug(train[key],at+'.'+key);const join=train.date+'/'+key+'/'+train[key];assert(!joins.has(join),'Duplicate train binding: '+at);joins.add(join);
   if(sections)assert.equal((key==='journeyId'?route?.journey??[]:route?.stops??[]).filter(r=>(key==='journeyId'?r.id:r.sourceId)===train[key]).length,1,'Unknown or ambiguous train binding: '+at+'.'+key);
  }
  if(sections&&train.journeyId&&train.sourceId){const group=route.journey.find(g=>g.id===train.journeyId),stop=route.stops.find(s=>s.sourceId===train.sourceId);assert.ok(group.placement==='before'&&group.sourceOrder===stop.sourceOrder,'Train journey/source bindings disagree: '+at);}
  let letters;
  if(train.seatLayout!==undefined){const layout=train.seatLayout;assert.ok(layout&&Object.keys(layout).join()==='seatGroups'&&Array.isArray(layout.seatGroups)&&layout.seatGroups.length>0&&layout.seatGroups.length<=4,'Invalid prepared train layout: '+at);letters=layout.seatGroups.flat();assert.ok(layout.seatGroups.every(g=>Array.isArray(g)&&g.length>0&&g.length<=6)&&letters.every(l=>typeof l==='string'&&/^[A-Z]$/.test(l))&&new Set(letters).size===letters.length,'Invalid prepared train seat groups: '+at);}
  assert.ok(Array.isArray(train.travellers)&&train.travellers.length<=100,'Expected bounded train travellers: '+at);const assigned=new Set();
  for(const [p,person]of train.travellers.entries()){
   const where=at+'.travellers['+p+']';assert.ok(person&&typeof person==='object'&&!Array.isArray(person)&&Object.keys(person).every(k=>passengerFields.includes(k)),'Unexpected train passenger field: '+where);
   for(const [key,value]of Object.entries(person)){scalar(value,where+'.'+key);if(['id','portrait'].includes(key))slug(value,where+'.'+key);if(key==='carriage')assert.notEqual(carriage(value),null,'Invalid recorded carriage: '+where);if(key==='ticket'){const url=new URL(value);assert.ok(url.protocol==='https:'&&!url.username&&!url.password,'Invalid train ticket URL: '+where);}}
   if(person.seat&&letters){const parsed=seat(person.seat);assert.ok(parsed&&letters.includes(parsed.letter),'Train seat outside prepared layout: '+where);}
   const parsed=seat(person.seat),car=carriage(person.carriage);
   if(parsed&&car!==null){const key=car+'/'+parsed.row+parsed.letter;assert(!assigned.has(key),'Duplicate assigned seat in carriage: '+where);assigned.add(key);}
  }
 }
}
module.exports={fields,passengerFields,shapes,seat,carriage,validate};
