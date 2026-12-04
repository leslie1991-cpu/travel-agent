const assert=require('node:assert/strict');
const {dummy}=require('../scripts/trip-workbook-dummy.cjs'),users=require('../scripts/registry-users.cjs'),contract=require('../scripts/trip-template-contract.cjs'),feed=require('../scripts/table-feed.cjs');
const {headers}=require('../scripts/food-shortlist.cjs');
const clone=v=>JSON.parse(JSON.stringify(v));
const original=users.stage(dummy().tabs),tabs=clone(original.tabs),shared=original.shared;
tabs['Trip setup'].find(row=>row[0]==='Source format')[1]=contract.version;
const envelope=t=>({v:1,trip:'demo',tabs:t,sharedProfiles:shared,retrievedAt:'2026-12-04T00:00:00Z'});
const baseline=feed.read(envelope(tabs),{publicFlightDetails:true});
tabs['Food shortlist']=[headers['Food shortlist'],
 ['choice-cafe','example-cafe','Local','本地菜','Noodles to share','分享面食','yes','yes','day-1','day-3'],
 ['choice-grill','example-grill','Grill','烧烤','Grilled dishes','烧烤菜品','no','yes','',''],
 ['choice-dumplings','dumpling-room','Dumplings','饺子','Dumplings to share','分享饺子','yes','yes','','']];
const meals=tabs.Plan.slice(1).filter(row=>['lunch','dinner'].includes(row[4]));
tabs['Food meals']=[headers['Food meals'],...meals.map(row=>[row[12],row[10]==='airport-cafe'?'no':'yes','Choose from the city shortlist.','从城市餐厅备选中挑选。','example-cafe',30])];
for(const row of tabs['Food meals'].slice(1))if(row.length===4)row.push('example-cafe',30);
for(const day of tabs.Days.slice(1))for(const place of ['example-grill','dumpling-room'])tabs['Travel links'].push(['example-cafe',place,day[7],15,'taxi','verified','https://example.org/synthetic-test-evidence']);
const before=JSON.stringify(tabs),result=feed.read(envelope(tabs),{publicFlightDetails:true});
assert.equal(JSON.stringify(tabs),before,'Compilation never consumes or mutates candidates');
feed.preserve(baseline.source,result.source);
const routes=result.data.sections.route,options=(date,meal)=>routes[date][meal]?.groups.flatMap(([,rows])=>rows)??[];
for(const date of ['2099-04-01','2099-04-02','2099-04-03']){
 for(const meal of ['lunch','dinner'])assert.ok(options(date,meal).some(row=>row.name[0]==='Pearl Noodle Kitchen'),'One restaurant reappears for '+date+' '+meal);
 assert.ok(!options(date,'lunch').some(row=>row.id==='choice-grill'),'Dinner-only candidate stays out of lunch');
}
assert.equal(result.report.shortlistRestaurants,3);assert.equal(result.report.shortlistMeals,7);
assert.equal(routes['2099-04-04'].dinner,undefined,'Airport meal explicitly opts out of the city shortlist');
assert.ok(!options('2099-04-04','lunch').some(row=>row.id==='choice-cafe'),'Day window applies across meals');
assert.deepEqual(options('2099-04-02','dinner').map(row=>row.id),['choice-cafe','choice-grill','choice-dumplings'],'Existing dinner catalog/fingerprint remains exact when all candidates already exist');
assert.deepEqual(options('2099-04-03','dinner').map(row=>row.id),['choice-grill-day3','choice-cafe-day3','choice-dumplings'],'Legacy meal-specific IDs survive reuse without duplicated restaurants');
assert.equal(options('2099-04-02','dinner').find(row=>row.id==='choice-dumplings').dish[0],'A quieter alternative to the grill.','Existing contextual notes survive');
for(const key of ['bookings','stays','overview'])assert.deepEqual(result.data.sections[key],baseline.data.sections[key],'Unrelated '+key+' remains intact');
assert.deepEqual(result.data.images,baseline.data.images);assert.deepEqual(result.source.tables.Plan,baseline.source.tables.Plan,'Meal times and scheduled restaurants remain unchanged');
const renamed=clone(tabs);renamed.Places.find(row=>row[8]==='example-cafe')[0]='Renamed Noodle Kitchen';
const updated=feed.read(envelope(renamed),{publicFlightDetails:true});
for(const date of ['2099-04-01','2099-04-02','2099-04-03'])for(const meal of ['lunch','dinner'])assert.ok(updated.data.sections.route[date][meal].groups.flatMap(([,rows])=>rows).some(row=>row.name[0]==='Renamed Noodle Kitchen'),'One Place edit updates every referencing meal');
for(const mutate of [
 t=>t['Food shortlist'].push(clone(t['Food shortlist'][1])),
 t=>t['Food shortlist'][1][1]='unknown',
 t=>t['Food shortlist'][1][1]='example-museum',
 t=>t['Food shortlist'][1][0]='=formula',
 t=>t['Food shortlist'][1][6]='maybe',
 t=>{t['Food shortlist'][1][6]='no';t['Food shortlist'][1][7]='no';},
 t=>t['Food shortlist'][1][8]='day-4',
 t=>t['Food shortlist'][1][9]='missing-day',
 t=>t['Food shortlist'][1][2]='',
 t=>t['Food meals'][1][0]='event-1-1-all',
 t=>t['Food meals'][1][1]='maybe',
 t=>t['Food meals'].push(clone(t['Food meals'][1])),
 t=>t['Food shortlist'][0].push('Unreviewed field'),
]){const bad=clone(tabs);mutate(bad);assert.throws(()=>feed.read(envelope(bad),{publicFlightDetails:true}));}
const collision=clone(tabs);collision['Food shortlist'][3][0]='choice-cafe';assert.throws(()=>feed.read(envelope(collision),{publicFlightDetails:true}));
// Eligibility comes from city references, never from translated place names.
const elsewhere=clone(tabs);elsewhere.Places.push(['Elsewhere','其他城市','city','','','','unknown','','elsewhere']);elsewhere.Places.find(row=>row[8]==='dumpling-room')[7]='elsewhere';
// Existing explicit choices are still independently city-validated by the old contract.
elsewhere['Dinner Choices']=elsewhere['Dinner Choices'].filter(row=>row[6]!=='dumpling-room');
const otherResult=feed.read(envelope(elsewhere),{publicFlightDetails:true});
assert.ok(Object.values(otherResult.data.sections.route).every(route=>['lunch','dinner'].every(meal=>!route[meal]?.groups.flatMap(([,rows])=>rows).some(row=>row.id==='choice-dumplings'))));
// Dining areas are practical travel catchments, never an entire city or an
// invented kilometre radius. Exact 30 minutes passes; 31 does not.
const scoped=clone(tabs);scoped['Food shortlist'][2][6]='yes';
for(const row of scoped['Food meals'].slice(1)){row[5]='';if(row[0].startsWith('event-2-'))row[4]='example-museum';}
for(const row of scoped['Travel links'].slice(1))if(row[0]==='example-cafe')row[3]=row[1]==='example-grill'?30:31;
for(const place of ['example-cafe','example-grill','dumpling-room']){const row=['example-museum',place,'day-2',place==='dumpling-room'?20:31,'taxi','verified','https://example.org/synthetic-test-evidence'],index=scoped['Travel links'].findIndex(r=>r[0]===row[0]&&r[1]===row[1]&&r[2]===row[2]);if(index<0)scoped['Travel links'].push(row);else scoped['Travel links'][index]=row;}
const scopedValue=feed.read(envelope(scoped),{publicFlightDetails:true});
assert.deepEqual(scopedValue.data.sections.route['2099-04-02'].lunch.origin,['Lantern Courtyard Museum','灯庭博物馆'],'Widget directions use the same area origin as eligibility');
const scopedOptions=(date,meal)=>scopedValue.data.sections.route[date][meal]?.groups.flatMap(([,p])=>p)??[];
for(const meal of ['lunch','dinner']){
 assert.ok(scopedOptions('2099-04-01',meal).some(row=>row.id==='choice-grill'),'30 minutes is within the default area');
 assert.ok(!scopedOptions('2099-04-01',meal).some(row=>row.id==='choice-dumplings'),'31 minutes is outside the default area');
 assert.deepEqual(scopedOptions('2099-04-02',meal).map(row=>row.id),['choice-dumplings'],'A different area surfaces its own reachable restaurants');
 assert.ok(scopedOptions('2099-04-03',meal).some(row=>row.name[0]==='Cedar Roof Grill'),'Returning to the same area can surface the same restaurant again');
}
assert.equal(scopedValue.source.tables['Food shortlist'].length,4,'Out-of-area candidates are retained, not deleted');
const unknown=clone(scoped);unknown['Travel links']=unknown['Travel links'].filter(row=>row[0]!=='example-museum');
const noArea=feed.read(envelope(unknown),{publicFlightDetails:true});assert.equal(noArea.data.sections.route['2099-04-02'].lunch,undefined,'Missing route evidence is not silently treated as local');
assert.deepEqual(noArea.source.tables.Plan,baseline.source.tables.Plan,'Missing area evidence never removes a meal');
for(const status of ['unverified','expired','synthetic']){
 const changed=clone(tabs);for(const row of changed['Travel links'].slice(1))if(row[0]==='example-cafe')row[5]=status;
 const hidden=feed.read(envelope(changed),{publicFlightDetails:true});assert.deepEqual(hidden.data.sections.route['2099-04-01'].lunch.groups.flatMap(([,p])=>p.map(p=>p.id)),['choice-cafe'],'Unusable evidence stays out of the nearby list');
 if(status==='synthetic'){changed['Trip setup'].push(['Food travel evidence','synthetic-demo','Fictional example only']);assert.equal(feed.read(envelope(changed),{publicFlightDetails:true}).data.sections.route['2099-04-01'].lunch.groups.flatMap(([,p])=>p).length,2,'Synthetic routes are an explicit demo policy, never verified real evidence');}
}
for(const mutation of [row=>row[4]='missing',row=>row[5]=0,row=>row[5]=30.5,row=>row[5]='thirty']){const invalid=clone(tabs);mutation(invalid['Food meals'][1]);assert.throws(()=>feed.read(envelope(invalid),{publicFlightDetails:true}));}
console.log('Reusable food shortlist passed: one Place edit across meals/days, explicit airport exclusion, city/day/meal scopes, exact legacy IDs/catalog preservation, contextual notes, unchanged itinerary/bookings/media, immutable source and strict malformed-source rejection. Google activation remains separate.');
