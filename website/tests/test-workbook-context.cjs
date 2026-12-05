const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {tripRows}=require('./fixtures/site.cjs');
const {prepare,compile,decode,structure,headers}=require('../scripts/workbook-context.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const rows=tripRows(0),pair=['Synthetic context detail','测试上下文细节'],days=rows.filter((r,i)=>i&&r[0]).map(r=>r[0]),routeRow=rows.findIndex(r=>r[11]==='route '+days[1]),arrivalRow=rows.findIndex(r=>r[11]==='arrival '+days[0]),overviewRow=rows.findIndex(r=>r[11]==='overview');
const section=(name,value)=>[...Array(11).fill(''),name,JSON.stringify(value)];
const overview=JSON.parse(rows[overviewRow][12]);Object.assign(overview,{title:pair,places:pair,image:'example-art',countryTitle:true,illustratedHeader:false,compactArtwork:true,participants:[{id:'example',name:['Example Traveller','示例旅客']}],scheduleEditor:{endpoint:'https://script.google.com/macros/s/'+'s'.repeat(30)+'/exec'},dataFeed:{endpoint:'https://script.google.com/macros/s/'+'f'.repeat(30)+'/exec'},lunchVoting:{endpoint:'https://script.google.com/macros/s/'+'l'.repeat(30)+'/exec'},dinnerVoting:{endpoint:'https://script.google.com/macros/s/'+'d'.repeat(30)+'/exec'},routeMap:{points:[{id:'hotel',name:pair,latitude:35,longitude:135,status:'synthetic',kind:'hotel',nights:1,dates:days},{id:'airport',name:['Example airport','示例机场'],latitude:35.1,longitude:135.1,status:'synthetic',kind:'airport',nights:0,dates:[days[0]]}],links:[{from:'airport',to:'hotel',date:days[0],mode:'Train',verified:false}]},backupOptions:[{id:'backup-one',placeId:'backup-place',name:['Optional museum','备选博物馆'],city:['Example City','示例城市'],dates:[days[1]],minutes:60,setting:'indoor',note:pair,evidence:'synthetic',source:'https://example.org/optional'}]});rows[overviewRow][12]=JSON.stringify(overview);
const route=JSON.parse(rows[routeRow][12]);Object.assign(route,{overviewTitle:pair,scheduleAdjusted:false,actions:[[pair,'hotel','garden','walk',['hotel','garden']]],locations:[[pair,'garden']],map:{fit:['hotel','garden'],walk:['hotel','garden'],markers:[['hotel','Hotel'],['garden','Garden']],label:pair,loading:pair,walkSummary:{km:2.5,minutes:40}},agentRecommendation:{ahead:pair,behind:pair,next:pair,sources:['https://example.org/recommendation'],timingType:'planned'},walkingPlan:{method:'Synthetic estimate',totalSteps:11000,coreSteps:11000,distanceKm:2.5,coreDistanceKm:2.5,movingMinutes:40,optionalSourceOrders:[],schedule:[{time:'09:00am',activity:pair}],restRule:pair}});rows[routeRow][12]=JSON.stringify(route);
const arrival=JSON.parse(rows[arrivalRow][12]);Object.assign(arrival,{overviewTitle:pair,note:pair,direction:[pair,'airport','hotel','train'],fallback:[pair],map:{fit:['airport','hotel'],markers:[['airport','Airport'],['hotel','Hotel']],label:pair,loading:pair},agentRecommendation:{ahead:pair,behind:pair,next:pair,timingType:'planned'}});rows[arrivalRow][12]=JSON.stringify(arrival);
rows.push(section('points',{hotel:[35,135,'Example Hotel','示例酒店'],garden:[35.1,135.1,'Example Garden','示例花园'],airport:[35.2,135.2,'Example Airport','示例机场']}));
rows.push(section('estimatedSteps',{unit:'steps',method:'Synthetic estimate',stepsPerAddedAttraction:1000,defaultPerStop:1000,roundTo:100,byDate:Object.fromEntries(days.map(d=>[d,1000])),baselineStopCountByDate:Object.fromEntries(days.map(d=>[d,1])),perStopByDate:Object.fromEntries(days.map(d=>[d,[{sourceOrder:1,steps:11000}]])),parallelDates:[days[1]],aggregationRules:{parallel:'maximum',splitDisplayStops:'once',newStopFallback:1000,roundTo:100}}));
const original=structuredClone(rows),stage=prepare(rows,'example'),next=compile(stage,rows,'example');assert.deepEqual(rows,original);assert.equal(digest(importTrip(next,'example')),digest(importTrip(rows,'example')));
assert.ok(decode(stage).length>10);assert.ok(!JSON.stringify(stage.bindings).includes('Synthetic context detail'),'Mutable content must not be stored in structural bindings');assert.ok(!JSON.stringify(stage.bindings).includes('https://example.org/recommendation'),'URLs live only in explicit cells');
for(const transform of [s=>{for(const t of Object.values(s.tables))for(const row of t.slice(1))for(let c=0;c<row.length;c++)row[c]=String(row[c]);},s=>{for(const t of Object.values(s.tables))t.splice(1,t.length-1,...t.slice(1).reverse());}]){const formatted=structuredClone(stage);transform(formatted);assert.equal(digest(importTrip(compile(formatted,rows,'example'),'example')),digest(importTrip(rows,'example')));}
const edited=structuredClone(stage),h=headers.Recommendations,target=edited.tables.Recommendations.find(r=>r[1]==='route '+days[1]);target[h.indexOf('Ahead')]='A prepared useful revision';const changed=compile(edited,rows,'example');assert.equal(JSON.parse(changed[routeRow][12]).agentRecommendation.ahead[0],'A prepared useful revision');const a=JSON.parse(changed[routeRow][12]);assert.deepEqual(a.stops,route.stops);assert.deepEqual(a.journey,route.journey);for(let n=0;n<rows.length;n++)if(n!==routeRow)assert.deepEqual(changed[n],rows[n]);
const standalone=decode(edited);assert.ok(standalone.some(p=>p.row===routeRow&&p.path[0]==='agentRecommendation'&&p.value.ahead[0]==='A prepared useful revision'),'Decoder uses changed tables without original legacy rows');
for(const mutate of [s=>s.tables['Day Context'].pop(),s=>s.tables['Day Context'].push(s.tables['Day Context'][1]),s=>s.tables['Trip Context'][0].push('Unexpected'),s=>s.tables['Day Context'][1][1]='route 2099-02-01',s=>s.tables['Map Frame'][1][2]='2',s=>s.tables.Points[1][headers.Points.indexOf('Point key')]='renamed-key',s=>s.tables['Climate Hours'][1][headers['Climate Hours'].indexOf('01:00')]='',s=>s.tables['Trip Context'][1][headers['Trip Context'].indexOf('Illustrated header')]='maybe',s=>s.tables['Weather Places'][1][headers['Weather Places'].indexOf('Latitude')]='not numeric',s=>s.tables['Day Context'][1][headers['Day Context'].indexOf('Schedule adjusted')]='yes']){const bad=structuredClone(stage);mutate(bad);assert.throws(()=>compile(bad,rows,'example'));}
const nullable=structuredClone(rows),nr=JSON.parse(nullable[routeRow][12]);nr.map.walkSummary=null;nr.map.label=null;nr.actions=null;nr.locations=null;nr.walkingPlan=null;nullable[routeRow][12]=JSON.stringify(nr);const ns=prepare(nullable,'example');assert.equal(digest(importTrip(compile(ns,nullable,'example'),'example')),digest(importTrip(nullable,'example')),'Accepted null context values remain null');
const stale=structuredClone(rows);stale[1][9]+=' newer';assert.throws(()=>compile(stage,stale,'example'),/Source changed/);assert.throws(()=>compile(stage,rows,'wrong'),/Wrong trip/);
console.log('Context entities passed: complete current overview/day context, artwork, maps/actions/locations, climate hours, point/weather tuples, step estimates, recommendations, walking plans, services, route maps/backups; literal/sorted cells, decoder-only patches, accepted nulls and strict identity/source guards.');

const metadata=structure(stage);assert.ok(Object.values(metadata.tables).every(rows=>rows.length===1),'Structure retains table headers only');assert.ok(!JSON.stringify(metadata).includes('Synthetic context detail'),'Structure contains no mutable prose');assert.ok(!JSON.stringify(metadata).includes('https://example.org/recommendation'),'Structure contains no mutable URLs');assert.deepEqual(decode({...metadata,tables:edited.tables}),decode(edited),'Structure plus fresh tables reproduces decoder patches');

const hidden=structuredClone(stage);Object.values(hidden.bindings.roots)[0].shape.note=['Hidden manifest fallback','隐藏回退'];assert.throws(()=>decode(hidden),/Mutable content is forbidden in context shape/);

// New optional service configuration is ordinary Sheet data, not a manifest edit.
const serviceRows=tripRows(0),serviceStage=prepare(serviceRows,'example');
const endpoint='https://script.google.com/macros/s/'+'f'.repeat(30)+'/exec';
serviceStage.tables.Services.push(['service-data-feed','overview',1,'dataFeed',endpoint]);
const serviceOutput=compile(serviceStage,serviceRows,'example');
const serviceOverview=serviceOutput.find(row=>row[11]==='overview');
assert.deepEqual(JSON.parse(serviceOverview[12]).dataFeed,{endpoint});
assert.deepEqual(serviceRows,tripRows(0),'Service setup never mutates input');
for(const mutate of [
 s=>s.tables.Services.push(s.tables.Services[1]),
 s=>s.tables.Services[1][0]='made-up-service-id',
 s=>s.tables.Services[1][1]='route '+days[1],
 s=>s.tables.Services[1][2]='2',
 s=>s.tables.Services[1][3]='finances',
 s=>s.tables.Services[1][3]='__proto__',
 s=>s.tables.Services[1][4]='https://example.org/unreviewed',
 s=>s.tables.Services[1][4]='',
 s=>s.tables.Services[1].push('unexpected'),
]){const bad=structuredClone(serviceStage);mutate(bad);assert.throws(()=>compile(bad,serviceRows,'example'));}
const conflicting=structuredClone(stage);conflicting.tables.Services.push(['service-data-feed','overview',1,'dataFeed',endpoint]);assert.throws(()=>decode(conflicting),/Duplicate service/);
const removedService=structuredClone(stage);removedService.tables.Services.pop();assert.throws(()=>decode(removedService),/Missing context record/,'Existing bound service records retain preservation');
console.log('Optional Services setup passed without a manifest change; unknown, duplicate, conflicting, unsafe and removed bound services rejected.');
// Optional planning metadata uses existing typed scalar cells; old Services
// headers and endpoint-only source remain readable without a forced migration.
const planningRows=structuredClone(rows),planningOverview=JSON.parse(planningRows[overviewRow][12]);
planningOverview.scheduleEditor.evidenceMode='planning';planningOverview.scheduleEditor.supportedDates=[days[1]];
planningRows[overviewRow][12]=JSON.stringify(planningOverview);
const planningStage=prepare(planningRows,'example');
assert.deepEqual(planningStage.tables.Services[0],stage.tables.Services[0]);
assert.ok(planningStage.tables['Schedule fields'].length>1);
assert.deepEqual(importTrip(compile(planningStage,planningRows,'example'),'example').sections.overview.scheduleEditor,planningOverview.scheduleEditor);
assert.deepEqual(stage.tables.Services,prepare(rows,'example').tables.Services,'Existing service rows retain exact endpoint representation');
