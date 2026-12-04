// Exercise the complete optional-family path, not only the pool projector:
// literal editable cells -> compact sections -> full source -> public export.
const assert=require('node:assert/strict');
const {tripRows,date}=require('./fixtures/site.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs');
const compact=require('../scripts/workbook-compact.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {digest,compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const {sourceLosses}=require('../scripts/entity-table-feed.cjs');
const rows=tripRows(0),pair=['Synthetic restaurant','测试餐厅'];
const option=id=>({id,name:pair,dish:pair,queue:pair,source:'https://example.org/'+id});
const routeRow=rows.find(row=>row[11]==='route '+date(1)),route=JSON.parse(routeRow[12]);
route.dinner={id:'synthetic-dinner',timing:{start:'18:00',minutes:90},suggestedStart:'18:00',groups:[[pair,[option('old-near'),option('old-distant')]]]};
routeRow[12]=JSON.stringify(route);
const pool={v:1,restaurants:['near','distant'].map(id=>({id,city:'synthetic-city',place:id,cuisine:pair,option:{...option(id),id:undefined},lunch:false,dinner:true})),areas:[{id:'hotel-area',city:'synthetic-city',place:'hotel',label:['Hotel area','酒店附近']}],meals:[{id:'synthetic-meal',date:date(1),kind:'dinner',enabled:true,area:'hotel-area'}],travel:['near','distant'].map((id,index)=>({id:'travel-'+id,date:date(1),area:'hotel-area',restaurant:id,minutes:index?31:30,mode:'taxi',status:'verified',source:'https://example.org/route'})),aliases:['near','distant'].map(id=>({id:'alias-'+id,date:date(1),kind:'dinner',restaurant:id,choice:'old-'+id}))};
for(const restaurant of pool.restaurants)delete restaurant.option.id;
rows.push([...Array(11).fill(''),'itineraryRules',JSON.stringify({foodPool:pool})]);
const prepare=value=>reader.prepare(value,'example',Object.fromEntries(Object.entries(reader.defaultFamilies()).filter(([name])=>name!=='quizzes').map(([name,module])=>[name,module.prepare(value,'example')])));
const prepared=prepare(rows),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
const literal=Object.fromEntries(Object.entries(packed.sheets).map(([name,table])=>[name,table.map((row,index)=>row.map(value=>index<2?value:String(value)))]));
const tables=compact.split(manifest,literal),finance=JSON.parse(rows.find(row=>row[11]==='finances')[12]);
const before=structuredClone(tables),result=reader.compile(reader.readManifest(reader.manifestTable(manifest)),tables,{linkedFinance:finance});
const expected=importTrip(rows,'example'),source={trips:{example:expected}};
assert.equal(digest(result.source),digest(expected),'Typed cells reconstruct all original source including excluded choices');
assert.deepEqual(result.source.sections.itineraryRules.foodPool,pool);
assert.equal(result.source.sections.route[date(1)].dinner.groups[0][1].length,2);
assert.deepEqual(result.public.trips.example.sections.route[date(1)].dinner.groups[0][1].map(option=>option.id),['old-near']);
assert.equal(result.public.trips.example.sections.itineraryRules.foodPool,undefined,'Pool evidence stays private');
assert.deepEqual(result.public.trips.example.sections.finances,finance,'Actual finance remains independent');
assert.deepEqual(result.public,projectExport({trips:{example:result.model}}),'Display model remains safely exportable once');
enforcePreservation(compareItineraries(source,{trips:{example:result.source}}));
assert.deepEqual(sourceLosses(source,{trips:{example:result.source}}),[]);
assert.deepEqual(tables,before,'Compile/export never mutate editable source cells');
// A literal Sheet edit changes the reusable canonical definition, while the
// old ballot ID survives. No renderer or manifest edit is required.
const edited=structuredClone(tables),header=edited['Food restaurants'][0];
edited['Food restaurants'][1][header.indexOf('Name')]='Renamed restaurant';
const changed=reader.compile(manifest,edited,{linkedFinance:finance});
const displayed=changed.public.trips.example.sections.route[date(1)].dinner.groups[0][1][0];
assert.equal(displayed.name[0],'Renamed restaurant');assert.equal(displayed.id,'old-near');
assert.deepEqual(changed.source.sections.bookings,result.source.sections.bookings);
// Existing sources remain exactly the old table set, without five mandatory
// empty tables or a new scheduling ownership shape.
const legacy=prepare(tripRows(0));
assert.equal(legacy.manifest.families.foodPool,undefined);
assert.ok(Object.keys(require('../scripts/workbook-food-pool.cjs').headers).every(name=>!Object.hasOwn(legacy.tables,name)));
const bad=structuredClone(tables);bad['Food restaurants'][0].push('Payment method');
assert.throws(()=>reader.compile(manifest,bad,{linkedFinance:finance}));
console.log('Optional compact food source integration passed: literal cells, full preservation, one public projection, canonical edits, stable ballots, finance/privacy and legacy absence.');
