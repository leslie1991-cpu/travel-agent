// Versioned source ownership and migration prerequisites, not a production cutover.
const assert=require('node:assert/strict');
const {order,layouts,demo}=require('./trip-workbook-demo.cjs');
const {headers:profileHeaders}=require('./registry-users.cjs');
const version='trip-tables-preview-1';
const extensions={
 ...require('./food-shortlist.cjs').headers,
 'Meal exceptions':['Event ID','Reason','原因','Evidence status','Source URL'],
 'Schedule days':['Day ID','Start','End','Start place','End place'],
 'Schedule policy':['Setting','Value'],
 'Schedule followers':['Event ID','Follows','Gap minutes'],
 'Flight services':['Flight ID','Check-in URL'],
 Participants:profileHeaders.Participants,
 'Place coordinates':['Place ID','Latitude','Longitude','Status','Source URL'],
 'Plan origins':['Event ID','Original day'],
 'Backup options':['Option ID','Place ID','From day','Until day','Minutes','Setting','Note','备注','Evidence status','Source URL'],
 'Lunch Choices':['Restaurant','Cuisine','菜系','Note','备注','Event ID','Place ID','Choice ID'],
};
const identities={Plan:[12],Days:[7],Places:[8],Flights:[6],'Flight Groups':[2],Passengers:[4,5],Stays:[13],Reservations:[8],Reading:[7],Media:[0],Photos:[0,2],People:[3],Groups:[0,1],'Dinner Choices':[7],'Quiz Questions':[0],Documents:[0],Availability:[0,1],'Travel links':[0,1,2],'Trip setup':[0],Participants:[0],'Place coordinates':[0],'Plan origins':[0],'Backup options':[0]};
identities['Lunch Choices']=[7];
identities['Food shortlist']=[0];identities['Food meals']=[0];
identities['Flight services']=[0];
Object.assign(identities,{'Meal exceptions':[0],'Schedule days':[0],'Schedule policy':[0],'Schedule followers':[0]});
const sourceTables=Object.keys(identities);
const derivedTables=order.filter(name=>!sourceTables.includes(name));
const identity=(name,row)=>JSON.stringify(identities[name].map(c=>String(row[c]??'')));
function trim(row){const result=row.map(v=>v??'');while(result.at(-1)==='')result.pop();return result;}
function rows(table,name,header){
 assert.ok(Array.isArray(table)&&table.length<=5001,'Invalid source table: '+name);
 assert.deepEqual(table[0],header,'Unexpected columns: '+name);
 return table.slice(1).filter(row=>row.some(v=>v!==''&&v!=null)).map(row=>{
  assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every((v,c)=>v==null||['string','number','boolean'].includes(typeof v)||
   (layouts[name]?.fields[c]?.[1]===null||name==='Lunch Choices'&&c===0||name==='Plan'&&c===1&&row[11])&&v&&Object.keys(v).join()==='formula'&&typeof v.formula==='string'&&v.formula.startsWith('=')),'Invalid row: '+name);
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
  const owned=body.map(row=>row.map((value,c)=>layouts[name]?.fields[c]?.[1]===null||name==='Lunch Choices'&&c===0||name==='Plan'&&c===1&&row[11]?'':value));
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
 const backupOptions=[],usedPlaces=new Set();
 const byPlace=new Map(model.tables.Places.map(p=>[p['Place ID'],p])),byDay=new Map(model.tables.Days.map(d=>[d['Day ID'],d]));
 for(const [id,place,first,last,value,setting,en,zh,evidence,source]of tables['Backup options']??[]){
  assert.match(id??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid backup ID');
  const p=byPlace.get(place),from=byDay.get(first),until=byDay.get(last),minutes=typeof value==='string'&&/^[1-9]\d*$/.test(value)?Number(value):value;
  assert.ok(p?.Kind==='attraction'&&from&&until&&from.Date<=until.Date,'Invalid backup place/day window');
  assert.ok(!events.has(id)&&!usedPlaces.has(place),'Duplicate backup identity or place');usedPlaces.add(place);
  assert.ok(!model.events.some(e=>e['Place ID']===place),'A backup place is already retained in Plan; use that existing event instead');
  assert.ok(Number.isSafeInteger(minutes)&&minutes>0&&minutes<=1440&&['indoor','outdoor','mixed'].includes(setting),'Invalid backup duration/setting');
  assert.ok([en,zh].every(text=>typeof text==='string'&&text.trim())&&['synthetic','unverified','verified'].includes(evidence),'Incomplete backup notes/evidence');
  assert.equal(typeof source,'string','Invalid backup source URL');
  const link=new URL(source);assert.ok(link.protocol==='https:'&&!link.username&&!link.password,'Invalid backup source URL');
  const candidates=model.tables.Days.filter(d=>d.Date>=from.Date&&d.Date<=until.Date);
  assert.ok(candidates.every(d=>d['City ID']===p['City ID']),'Backup day window leaves its city');
  const city=byPlace.get(p['City ID']);assert.ok(city?.Kind==='city','Missing backup city');
  backupOptions.push({id,placeId:place,name:[p.Name,p['名称']],city:[city.Name,city['名称']],dates:candidates.map(d=>d.Date),minutes,setting,note:[en,zh],evidence,source});
 }
 const flightServices=Object.fromEntries((tables['Flight services']??[]).map(([id,url])=>{
  assert.ok(model.tables.Flights.some(f=>f['Flight ID']===id),'Unknown flight service identity');
  if(url!==''){const parsed=new URL(url);assert.ok(parsed.protocol==='https:'&&!parsed.username&&!parsed.password,'Invalid airline check-in URL');}
  return [id,url];
 }));
 const lunchChoices=(tables['Lunch Choices']??[]).map(row=>Object.fromEntries(extensions['Lunch Choices'].map((key,i)=>[key,row[i]])));
 for(const choice of lunchChoices){
  const event=events.get(choice['Event ID']),place=byPlace.get(choice['Place ID']);
  assert.ok(event?.Kind==='lunch'&&event.Party==='all'&&event.State==='scheduled','Lunch choice needs a scheduled whole-group lunch event');
  assert.ok(place?.Kind==='restaurant'&&place['City ID']===byDay.get(event['Day ID'])['City ID'],'Lunch restaurant must be in the event city');
  assert.match(choice['Choice ID']??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid lunch choice ID');
  assert.ok(['Cuisine','菜系'].every(key=>typeof choice[key]==='string'&&choice[key].trim()),'Missing bilingual lunch cuisine');
  assert.ok(['Note','备注'].every(key=>typeof choice[key]==='string'),'Invalid lunch notes');
 }
 const foodShortlist=require('./food-shortlist.cjs').prepare(tables,model,{allowSynthetic:tables['Trip setup']?.some(row=>row[0]==='Food travel evidence'&&row[1]==='synthetic-demo')});
 return {version,source,base,model,members,coordinates,origins,backupOptions,lunchChoices,foodShortlist,flightServices,profileSource:shared?'registry':'legacy-trip',sharedProfiles:shared?sharedProfiles:undefined};
}
function ownership(){
 return {version,tables:Object.fromEntries([...order,...Object.keys(extensions)].map(name=>[name,{role:name==='People'?'legacy-profile-or-derived-cache':sourceTables.includes(name)?'authoritative':'derived-or-documentation',keyColumns:identities[name]??[],columns:extensions[name]??demo().tabs[name][0]}])),
  services:{'Quiz Results':'quiz-only','Dinner Votes':'preferences-only','Lunch Votes':'lunch-preferences-only','Schedule History':'authenticated-coordinator-only'},
  migration:'Full real-trip field bindings, exact private/public parity and Google/browser checks are required before cutover.'};
}
module.exports={version,extensions,identities,identity,sourceTables,derivedTables,inspect,ownership,trim};
