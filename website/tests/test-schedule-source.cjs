const assert=require('node:assert/strict');
const {fixture:base}=require('./fixtures/schedule.cjs');
const {factory}=require('../scripts/schedule-source.cjs');
const {model}=require('../scripts/itinerary-edit.cjs');
const {patch,run}=require('../scripts/schedule-transactions.cjs');
const {digest,compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const fs=require('node:fs'),path=require('node:path');
const {importTrip,renderPages}=require('../scripts/import-website-data.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const rows=base().filter(row=>!String(row[11]).startsWith('arrival ')),dates=model(rows,'example',true).dates,bindings=[];
 for(const date of dates){
  const routeRow=rows.find(row=>row[11]==='route '+date),route=JSON.parse(routeRow[12]),items=rows.filter(row=>row[0]===date);
  route.journey=[];
  for(const [i,stop] of route.stops.entries()){
   stop.sourceId=items[i][10];if(i===1)stop.timing.minutes=90;
   const group={id:'edge-'+dates.indexOf(date)+'-'+i,placement:i?'before':'start',...(i?{sourceOrder:i+1}:{}),suggestedStart:['08:50','11:50','17:50'][i],title:['Existing route '+i,'现有路线'+i],note:['Unique preserved route note','保留路线说明'],legs:[{from:['Existing origin','原起点'],to:['Existing destination','原终点'],mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://www.google.com/maps/'}]};
   route.journey.push(group);bindings.push({date,id:group.id,from:i?items[i-1][10]:'hotel',to:stop.sourceId});
   const row=Array(18).fill('');row[14]=date;row[15]=i+1;row[16]=stop.timing.start;row[17]=stop.timing.minutes;rows.push(row);
  }
  const group={id:'return-'+dates.indexOf(date),placement:'end',suggestedStart:'19:00',suggestedArrival:'19:10',title:['Hotel return','回酒店'],legs:[{from:['Dinner','晚餐'],to:['Hotel','酒店'],mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://www.google.com/maps/'}]};
  route.journey.push(group);bindings.push({date,id:group.id,from:items.at(-1)[10],to:'hotel'});routeRow[12]=JSON.stringify(route);
 }
 const stops=model(rows,'example',true).stops;
 const rules={v:1,verifiedAt:'2020-01-01T00:00:00Z',validUntil:'2100-01-01T00:00:00Z',sources:['https://example.org/synthetic-scheduling-evidence'],days:dates.map(date=>({date,city:'example-city',start:'08:00',end:'22:00',startPoint:'hotel',endPoint:'hotel'})),
  stops:stops.map(stop=>({id:stop.id,city:'example-city',kind:stop.id.endsWith('-1')?'lunch':stop.id.endsWith('-2')?'dinner':'flexible',minimumMinutes:stop.id.endsWith('-1')?90:60,mealException:[],windows:dates.map(date=>({date,start:'08:00',end:'21:00'}))})),
  links:dates.flatMap(date=>{const ids=['hotel',...stops.map(stop=>stop.id)];return ids.flatMap(from=>ids.filter(to=>to!==from).map(to=>({date,from,to,minutes:10})));})};
 rows.push([...Array(11).fill(''),'itineraryRules',JSON.stringify({scheduling:rules,schedulingJourneys:bindings})]);return rows;
}
if(require.main===module){
 const rows=fixture(),original=clone(rows),adapter=factory('example',true,Date.parse('2026-12-02T00:00:00Z')),info=adapter.describe(rows),date=info.plan[0].date;
 const operations=[{id:'stop-0-0',kind:'time',date,start:'16:00',minutes:60},{id:'stop-0-2',kind:'time',date,start:'19:00',minutes:90}];
 // The display order remains unchanged; moving the first attraction after lunch
 // would need an order-aware source adapter, so it is deliberately rejected.
 assert.throws(()=>adapter.prepare(rows,operations));
 const prepared=adapter.prepare(rows,[{id:'stop-0-0',kind:'time',date,start:'09:30',minutes:60},{id:'stop-0-2',kind:'time',date,start:'19:00',minutes:90}]);
 const next=patch(rows,prepared.writes);assert.deepEqual(rows,original);adapter.validate(rows,next);
 const route=JSON.parse(next.find(row=>row[11]==='route '+date)[12]);assert.equal(route.stops[0].timing.start,'09:30');assert.equal(route.journey[0].suggestedStart,'09:20');assert.equal(route.journey.at(-1).suggestedStart,'20:30');assert.equal(route.journey.at(-1).suggestedArrival,'20:40');
 const row=next.find(row=>row[10]==='stop-0-0');assert.equal(row[6],'09:30–10:30');assert.equal(row[28],row[6]);assert.equal(next.find(row=>row[14]===date&&row[15]===1)[16],'09:30');
 assert.equal(enforcePreservation(compareItineraries({trips:{example:importTrip(rows,'example')}},{trips:{example:importTrip(next,'example')}})).changes.filter(change=>change.destructive).length,0);
 const output=projectExport({trips:{example:importTrip(next,'example')}});assert.equal(output.trips.example.sections.itineraryRules.schedulingJourneys,undefined);
 const rendered=renderPages({...output,registry:[{key:'example',href:'/example/',flag:'',code:'TEST',name:'Example'}]},fs.readFileSync(path.resolve(__dirname,'../src/index.html'),'utf8'));for(const [,html]of rendered)assert.doesNotMatch(html,/synthetic-scheduling-evidence|schedulingJourneys/,'Private routing constraints stay out of generated HTML');
 for(const operation of [{id:'stop-0-0',kind:'skip'},{id:'stop-0-0',kind:'time',date:info.plan[3].date,start:'15:00',minutes:60},{id:'stop-0-0',kind:'time',date,start:'11:45',minutes:60},{id:'stop-0-1',kind:'time',date,start:'12:00',minutes:45}])assert.throws(()=>adapter.prepare(rows,[operation]));
 const bad=clone(next);bad.find(row=>row[10]==='stop-0-0')[9]='Changed prose';assert.throws(()=>adapter.validate(rows,bad),/immutable/);
 const tampered=clone(next),rr=tampered.find(row=>row[11]==='route '+date),r=JSON.parse(rr[12]);r.journey[0].legs[0].note=['Injected route','注入路线'];rr[12]=JSON.stringify(r);assert.throws(()=>adapter.validate(rows,tampered),/immutable/);
 const missing=clone(rows),config=missing.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]);delete rules.schedulingJourneys;config[12]=JSON.stringify(rules);assert.throws(()=>adapter.describe(missing),/journey bindings/);assert.throws(()=>enforcePreservation(compareItineraries({trips:{example:importTrip(rows,'example')}},{trips:{example:importTrip(missing,'example')}})),/Unapproved/,'Source journey bindings are protected from removal');
 const unknown=clone(rows),cf=unknown.find(row=>row[11]==='itineraryRules'),ru=JSON.parse(cf[12]);ru.schedulingJourneys[0].unexpected=true;cf[12]=JSON.stringify(ru);assert.throws(()=>adapter.describe(unknown),/fields/);
 const fixed=clone(rows),fr=fixed.find(row=>row[11]==='itineraryRules'),f=JSON.parse(fr[12]);f.scheduling.stops[0].kind='fixed';fr[12]=JSON.stringify(f);assert.throws(()=>adapter.prepare(fixed,[{id:'stop-0-0',kind:'time',date,start:'09:30',minutes:60}]),/Fixed/);
 // Arrival rendering takes precedence even without journey groups. Refuse a
 // hidden route edit until the arrival layout itself has an explicit adapter.
 const arrival=clone(rows);arrival.push([...Array(11).fill(''),'arrival '+date,'{}']);
 assert.throws(()=>adapter.describe(arrival),/Arrival layouts/);
 console.log('Normalized source adapter passed: same-day linked clocks, both languages, schedule aliases, journey/return timing, exact immutable source preservation, strict/private bindings, fixed locks, unsupported route mutations blocked.');
}
module.exports={fixture};
