// Versioned source ownership and migration prerequisites, not a production cutover.
const assert=require('node:assert/strict');
const {order,layouts,demo}=require('./trip-workbook-demo.cjs');
const {headers:profileHeaders}=require('./registry-users.cjs');
const version='trip-tables-preview-1';
const extensions={
 Participants:profileHeaders.Participants,
 'Place coordinates':['Place ID','Latitude','Longitude','Status','Source URL'],
 'Plan origins':['Event ID','Original day'],
};
const identities={Plan:[12],Days:[7],Places:[8],Flights:[6],'Flight Groups':[2],Passengers:[4,5],Stays:[13],Reservations:[8],Reading:[7],Media:[0],Photos:[0,2],People:[3],Groups:[0,1],'Dinner Choices':[7],'Quiz Questions':[0],Documents:[0],Availability:[0,1],'Travel links':[0,1,2],'Trip setup':[0],Participants:[0],'Place coordinates':[0],'Plan origins':[0]};
const sourceTables=Object.keys(identities);
const derivedTables=order.filter(name=>!sourceTables.includes(name));
const identity=(name,row)=>JSON.stringify(identities[name].map(c=>String(row[c]??'')));
function trim(row){const result=row.map(v=>v??'');while(result.at(-1)==='')result.pop();return result;}
function rows(table,name,header){
 assert.ok(Array.isArray(table)&&table.length<=5001,'Invalid source table: '+name);
 assert.deepEqual(table[0],header,'Unexpected columns: '+name);
 return table.slice(1).filter(row=>row.some(v=>v!==''&&v!=null)).map(row=>{
  assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every((v,c)=>v==null||['string','number','boolean'].includes(typeof v)||
   (layouts[name]?.fields[c]?.[1]===null||name==='Plan'&&c===1&&row[11])&&v&&Object.keys(v).join()==='formula'&&typeof v.formula==='string'&&v.formula.startsWith('=')),'Invalid row: '+name);
  return header.map((_,i)=>row[i]??'');
 });
}
function inspect(tabs,{sharedProfiles}={}){
 const expected=demo().tabs,allowed=new Set([...order,...Object.keys(extensions)]);
 for(const name of Object.keys(tabs))assert.ok(allowed.has(name),'Unknown trip table: '+name);
 for(const name of order)if(name!=='People'||!tabs.Participants)assert.ok(tabs[name],'Missing trip table: '+name);
 const shared=Boolean(tabs.Participants);
 assert.equal(shared,Boolean(sharedProfiles),'Participants requires the shared Registry directory');
 const source={},tables={};
 for(const name of sourceTables){
  if(!tabs[name]||shared&&name==='People')continue;
  const header=extensions[name]??expected[name][0],body=rows(tabs[name],name,header),seen=new Set();
  for(const row of body){const key=identity(name,row);assert.ok(!seen.has(key),'Duplicate source identity: '+name);seen.add(key);}
  // Looked-up names and fixed-flight clocks are views, not editable owners.
  const owned=body.map(row=>row.map((value,c)=>layouts[name]?.fields[c]?.[1]===null||name==='Plan'&&c===1&&row[11]?'':value));
  source[name]=[header,...owned.map(trim)];tables[name]=body;
 }
 const base=Object.fromEntries(order.filter(n=>n!=='People'||!shared).map(n=>[n,tabs[n]]));
 let members;
 if(shared){base.Participants=tabs.Participants;const joined=require('./registry-users.cjs').join(base,sharedProfiles);members=joined.members;Object.assign(base,joined.tabs);delete base.Participants;}
 // The legacy reader is reused on an in-memory projection, not another source.
 const model=require('./trip-workbook-demo.cjs').read(base);
 const places=new Set(model.tables.Places.map(r=>r['Place ID']));
 const coordinates=new Map();
 for(const row of tables['Place coordinates']??[]){
  const [place,lat,lon,status,url]=row;
  assert.ok(places.has(place),'Unknown coordinate place');
  assert.ok(['verified','synthetic'].includes(status),'Unprepared coordinate status');
  const number=value=>typeof value==='number'?value:typeof value==='string'&&/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)?Number(value):NaN;
  const latitude=number(lat),longitude=number(lon);
  assert.ok(Number.isFinite(latitude)&&Math.abs(latitude)<=85&&Number.isFinite(longitude)&&Math.abs(longitude)<=180,'Invalid place coordinates');
  const parsed=new URL(url);assert.ok(parsed.protocol==='https:'&&!parsed.username&&!parsed.password,'Invalid coordinate evidence URL');
  coordinates.set(place,{latitude,longitude,status,source:url});
 }
 const origins=new Map(),events=new Map(model.events.map(e=>[e['Event ID'],e])),days=new Set(model.tables.Days.map(d=>d['Day ID']));
 for(const [event,day]of tables['Plan origins']??[]){assert.ok(events.has(event)&&days.has(day),'Unknown original event/day');origins.set(event,day);}
 return {version,source,base,model,members,coordinates,origins,profileSource:shared?'registry':'legacy-trip',sharedProfiles:shared?sharedProfiles:undefined};
}
function ownership(){
 return {version,tables:Object.fromEntries([...order,...Object.keys(extensions)].map(name=>[name,{role:name==='People'?'legacy-profile-or-derived-cache':sourceTables.includes(name)?'authoritative':'derived-or-documentation',keyColumns:identities[name]??[],columns:extensions[name]??demo().tabs[name][0]}])),
  services:{'Quiz Results':'quiz-only','Dinner Votes':'preferences-only','Schedule History':'authenticated-coordinator-only'},
  migration:'Full real-trip field bindings, exact private/public parity and Google/browser checks are required before cutover.'};
}
module.exports={version,extensions,identities,identity,sourceTables,derivedTables,inspect,ownership,trim};
