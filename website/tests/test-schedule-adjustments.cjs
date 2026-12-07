// Synthetic ripple previews. All source records remain immutable; no service calls.
const assert=require('node:assert/strict');
const engine=require('../src/schedule-options.js'),adjustments=require('../src/schedule-adjustments.js'),{digest}=require('../scripts/itinerary-diff.cjs');
const dates=['2099-01-01','2099-01-02'],copy=v=>JSON.parse(JSON.stringify(v));
let count=0;const test=(name,run)=>{run();count++;};
function setup(entries=[['selected','14:00',60],['next','15:00',30],['following','15:30',30]],journeys=[]){
 const days=dates.map(date=>({date,stops:[]})),routes=Object.fromEntries(dates.map(date=>[date,{stops:[],journey:[]}]))
 const rules=[];
 for(const [id,start,minutes,settings={}]of entries){const day=settings.day??0,type=settings.kind==='transfer'?'Transit':settings.kind==='lunch'||settings.kind==='dinner'?'Food':'Attraction';days[day].stops.push({id,title:id,type});routes[dates[day]].stops.push({sourceId:id,sourceOrder:days[day].stops.length,timing:{start,minutes},...(settings.skipped?{scheduleState:{skipped:true}}:{}),...(settings.parallelGroup?{parallelGroup:settings.parallelGroup}:{})});rules.push({id,canEdit:settings.canEdit??!['fixed','transfer'].includes(settings.kind),kind:settings.kind??'flexible',minimumMinutes:settings.minimum??1,windows:settings.windows??[{date:dates[day],start:'08:00',end:'23:59'}]});}
 routes[dates[0]].journey=copy(journeys);
 const data={days,sections:{route:routes,arrival:{}}},model={publicRevision:digest(data),evidenceMode:'planning',fixed:rules.filter(rule=>!rule.canEdit).map(rule=>rule.id),stops:rules};
 const metadata=engine.project(model,data,'example',digest(data),digest(engine.identity(data)));
 return {data,metadata};
}
const draft=(start='14:30',minutes=60,date=dates[0])=>({date,start,minutes});
const option=(result,kind)=>result.alternatives.find(alternative=>alternative.kind===kind);
function freeze(value){if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;}

test('Delay offers either shorten or a bounded two-stop ripple',()=>{
 const {data,metadata}=setup(),before=JSON.stringify(data),result=adjustments.propose(freeze(data),freeze(metadata),'selected',draft());
 assert.equal(result.direct,null);const short=option(result,'shorten'),shift=option(result,'shift');assert.ok(short&&shift);
 assert.deepEqual(short.operations,[{id:'selected',kind:'time',date:dates[0],start:'14:30',minutes:30}]);
 assert.deepEqual(shift.operations,[{id:'selected',kind:'time',date:dates[0],start:'14:30',minutes:60},{id:'next',kind:'time',date:dates[0],start:'15:30',minutes:30},{id:'following',kind:'time',date:dates[0],start:'16:00',minutes:30}]);
 assert.deepEqual(shift.changes.map(change=>[change.id,change.before.start,change.after.start]),[['selected','14:00','14:30'],['next','15:00','15:30'],['following','15:30','16:00']]);assert.equal(JSON.stringify(data),before);
 assert.equal(result.planning,true);assert.ok(shift.uncertainties.some(warning=>warning.code==='unknown_travel'),'Unknown links are explicitly planning uncertainty, not verified zero travel');
});
test('Fixed 16:00 transport blocks the ripple but still permits shortening',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['next','15:00',30],['following','15:30',30],['train','16:00',60,{kind:'transfer'}]]),result=adjustments.propose(data,metadata,'selected',draft());
 assert.ok(option(result,'shorten'));assert.equal(option(result,'shift'),undefined);assert.ok(result.blocked.some(item=>item.kind==='shift'&&item.code==='fixed'&&item.id==='train'));assert.ok(result.alternatives.every(alternative=>alternative.operations.every(operation=>operation.id!=='train')));
});
test('Known travel is preserved and idle slack absorbs a delay',()=>{
 const {data,metadata}=setup([['selected','14:00',30],['next','15:00',30]],[{placement:'before',sourceOrder:2,suggestedStart:'14:45'}]);
 const result=adjustments.propose(data,metadata,'selected',draft('14:15',30));assert.ok(result.direct);assert.equal(result.alternatives.length,0);assert.deepEqual(result.direct.operations.map(operation=>operation.id),['selected']);
});
test('Ripple stops before an unaffected fixed stop once slack absorbs it',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['next','15:00',30],['following','15:30',30],['fixed','17:00',30,{kind:'fixed'}]],[{placement:'before',sourceOrder:4,suggestedStart:'16:45'}]);
 const shift=option(adjustments.propose(data,metadata,'selected',draft()),'shift');assert.ok(shift);assert.deepEqual(shift.operations.map(operation=>operation.id),['selected','next','following']);assert.equal(shift.operations.at(-1).start,'16:00');
});
test('Known connecting travel remains between every shifted pair',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['next','15:15',30],['following','16:00',30]],[{placement:'before',sourceOrder:2,suggestedStart:'15:00'},{placement:'before',sourceOrder:3,suggestedStart:'15:45'}]),result=adjustments.propose(data,metadata,'selected',draft());
 assert.deepEqual(option(result,'shift').operations.map(operation=>[operation.id,operation.start]),[['selected','14:30'],['next','15:45'],['following','16:30']]);assert.equal(option(result,'shorten').operations[0].minutes,30);
});
test('Unknown travel warns without turning idle time into an invented buffer',()=>{
 const {data,metadata}=setup([['selected','14:00',30],['next','15:00',30],['following','15:30',30]]),result=adjustments.propose(data,metadata,'selected',draft('14:45',30)),shift=option(result,'shift');
 assert.ok(shift);assert.deepEqual(shift.operations.map(operation=>[operation.id,operation.start]),[['selected','14:45'],['next','15:15'],['following','15:45']]);assert.ok(shift.uncertainties.some(item=>item.to==='next'&&item.minutes===null));
});
test('An ordinary 09:00 garden edit to 10:15 uses the free gap before lunch at noon',()=>{
 const {data,metadata}=setup([['selected','09:00',60],['lunch','12:00',90,{kind:'lunch'}]]),result=adjustments.propose(data,metadata,'selected',draft('10:15',45));
 assert.ok(result.direct);assert.deepEqual(result.direct.operations,[{id:'selected',kind:'time',date:dates[0],start:'10:15',minutes:45}]);assert.deepEqual(result.alternatives,[]);assert.equal(result.direct.planning,true);assert.ok(result.direct.uncertainties.some(item=>item.to==='lunch'&&item.minutes===null));assert.ok(result.direct.uncertainties.every(item=>item.minutes===null));
});
test('A free idle gap stops a ripple before any unnecessary neighbor moves',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['next','15:00',30],['following','16:30',30]]),shift=option(adjustments.propose(data,metadata,'selected',draft()),'shift');
 assert.ok(shift);assert.deepEqual(shift.operations.map(operation=>[operation.id,operation.start]),[['selected','14:30'],['next','15:30']]);assert.ok(shift.uncertainties.every(item=>item.minutes===null));
});
test('A cross-day visit retains its prepared inbound allowance after a new predecessor',()=>{
 const {data,metadata}=setup([['selected','14:00',45,{windows:dates.map(date=>({date,start:'08:00',end:'23:59'}))}],['day2-lunch','14:00',60,{kind:'lunch',day:1}]],[{placement:'before',sourceOrder:1,suggestedStart:'13:15'}]);
 const early=adjustments.propose(data,metadata,'selected',draft('15:00',45,dates[1]));assert.equal(early.direct,null);assert.equal(early.alternatives.length,0,'A changed day does not erase the prepared45m approach');
 const safe=adjustments.propose(data,metadata,'selected',draft('15:45',45,dates[1]));assert.ok(safe.direct);assert.equal(safe.direct.operations[0].start,'15:45');
});
test('A new morning visit offers explicit shortening with unknown onward travel and no prerequisite skip',()=>{
 const {data,metadata}=setup([
  ['selected','14:00',60,{windows:[{date:dates[0],start:'08:00',end:'23:59'},{date:dates[1],start:'08:45',end:'10:15'}]}],
  ['breakfast','08:00',45,{kind:'fixed',day:1}],['hill','09:30',45,{day:1}],['train','10:15',165,{kind:'transfer',day:1}]
 ]);
 data.sections.route[dates[1]].journey.push({placement:'before',sourceOrder:2,suggestedStart:'08:45'});
 const before=JSON.stringify(data),result=adjustments.propose(data,metadata,'selected',draft('08:45',60,dates[1])),short=option(result,'shorten');
 assert.equal(result.direct,null,'The original60m duration cannot overlap the retained hill');assert.ok(short);
 assert.deepEqual(short.operations,[{id:'selected',kind:'time',date:dates[1],start:'08:45',minutes:45}]);
 assert.ok(short.uncertainties.some(item=>item.code==='unknown_travel'&&item.from==='selected'&&item.to==='hill'&&item.minutes===null),'A different directed leg is explicitly unknown, never verified zero');
 assert.equal(option(result,'shift'),undefined,'The fixed departure prevents shifting the hill later');
 assert.equal(JSON.stringify(data),before,'Preview does not skip the hill, move departure, or silently shorten the selected visit');
});
test('The selected visit retains a known20m inbound allowance after changing day',()=>{
 const {data,metadata}=setup([
  ['selected','14:00',60,{windows:dates.map(date=>({date,start:'08:00',end:'23:59'}))}],
  ['breakfast','08:00',45,{kind:'fixed',day:1}],['train','10:15',165,{kind:'transfer',day:1}]
 ],[{placement:'before',sourceOrder:1,suggestedStart:'13:40'}]);
 assert.equal(adjustments.propose(data,metadata,'selected',draft('08:45',60,dates[1])).direct,null);
 const safe=adjustments.propose(data,metadata,'selected',draft('09:05',60,dates[1]));assert.ok(safe.direct);
 assert.deepEqual(safe.direct.operations,[{id:'selected',kind:'time',date:dates[1],start:'09:05',minutes:60}]);
 assert.ok(!safe.direct.uncertainties.some(item=>item.to==='selected'),'The prepared20m approach remains known');
});
test('A required meal may shift only with its full duration on its own day',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['lunch','15:00',90,{kind:'lunch'}],['next','16:30',30]]),shift=option(adjustments.propose(data,metadata,'selected',draft()),'shift');
 assert.ok(shift);const meal=shift.operations.find(operation=>operation.id==='lunch');assert.deepEqual(meal,{id:'lunch',kind:'time',date:dates[0],start:'15:30',minutes:90});
});
test('A meal service window blocks propagation rather than shortening the meal',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['dinner','15:00',90,{kind:'dinner',windows:[{date:dates[0],start:'15:00',end:'16:30'}]}]]),result=adjustments.propose(data,metadata,'selected',draft());
 assert.equal(option(result,'shift'),undefined);assert.ok(option(result,'shorten'));assert.ok(result.blocked.some(item=>item.kind==='shift'&&item.code==='window'&&item.id==='dinner'));
});
test('Prepared minimum duration can eliminate shortening while keeping a ripple',()=>{
 const {data,metadata}=setup([['selected','14:00',60,{minimum:45}],['next','15:00',30],['following','15:30',30]]),result=adjustments.propose(data,metadata,'selected',draft());
 assert.equal(option(result,'shorten'),undefined);assert.ok(option(result,'shift'));assert.ok(result.blocked.some(item=>item.kind==='shorten'&&item.code==='duration'));
});
test('A following city window cannot be crossed by an otherwise valid ripple',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['next','15:00',30,{windows:[{date:dates[0],start:'08:00',end:'15:45'}]}]]),result=adjustments.propose(data,metadata,'selected',draft());
 assert.equal(option(result,'shift'),undefined);assert.ok(result.blocked.some(item=>item.code==='window'&&item.id==='next'));assert.ok(option(result,'shorten'));
});
test('The selected visit may shorten to its own closing window without a following stop',()=>{
 const {data,metadata}=setup([['selected','14:00',60,{windows:[{date:dates[0],start:'08:00',end:'15:00'}]}]]),result=adjustments.propose(data,metadata,'selected',draft());
 assert.equal(result.direct,null);assert.deepEqual(option(result,'shorten').operations,[{id:'selected',kind:'time',date:dates[0],start:'14:30',minutes:30}]);assert.equal(option(result,'shift'),undefined);assert.ok(result.blocked.some(item=>item.kind==='shift'&&item.code==='window'));
});
test('A source fixed selected stop produces no alternatives',()=>{
 const {data,metadata}=setup([['selected','14:00',60,{kind:'fixed'}],['next','15:00',30]]),result=adjustments.propose(data,metadata,'selected',draft());assert.equal(result.direct,null);assert.deepEqual(result.alternatives,[]);assert.ok(result.blocked.some(item=>item.code==='fixed'));
});
test('Only actual changes enter the narrow operation list',()=>{
 const {data,metadata}=setup(),result=adjustments.propose(data,metadata,'selected',draft('14:00',60));assert.ok(result.direct);assert.deepEqual(result.direct.operations,[]);assert.deepEqual(result.direct.changes,[]);
});
test('Skipped neighbors create free room and are never brought back by a ripple',()=>{
 const {data,metadata}=setup([['selected','14:00',60],['skipped','15:00',30,{skipped:true}],['next','16:00',30]],[{placement:'before',sourceOrder:3,suggestedStart:'15:30'}]),result=adjustments.propose(data,metadata,'selected',draft());assert.ok(result.direct);assert.ok(result.direct.operations.every(operation=>operation.id!=='skipped'));
});
test('Only the affected parallel lane moves, while a shared branch fork stays protected',()=>{
 const lane=setup([['selected','14:00',60,{parallelGroup:'a'}],['next-a','15:00',30,{parallelGroup:'a'}],['next-b','15:00',30,{parallelGroup:'b'}],['following-a','15:30',30,{parallelGroup:'a'}]]),shift=option(adjustments.propose(lane.data,lane.metadata,'selected',draft()),'shift');
 assert.ok(shift);assert.deepEqual(shift.operations.map(operation=>operation.id),['selected','next-a','following-a']);
 const shared=setup([['selected','14:00',60],['next-a','15:00',30,{parallelGroup:'a'}],['next-b','15:00',30,{parallelGroup:'b'}]]),result=adjustments.propose(shared.data,shared.metadata,'selected',draft());assert.equal(option(result,'shift'),undefined);assert.ok(result.blocked.some(item=>item.kind==='shift'&&item.code==='parallel'));assert.ok(option(result,'shorten'));
});
test('Restoring a selected skipped visit remains an explicit operation even at its reference time',()=>{
 const {data,metadata}=setup([['selected','14:00',60,{skipped:true}],['next','15:00',30]]),result=adjustments.propose(data,metadata,'selected',draft('14:00',60));assert.ok(result.direct);assert.deepEqual(result.direct.operations,[{id:'selected',kind:'time',date:dates[0],start:'14:00',minutes:60}]);assert.equal(data.sections.route[dates[0]].stops[0].scheduleState.skipped,true);
});
test('Ripple cannot cross midnight or move a neighbor to the following day',()=>{
 const {data,metadata}=setup([['selected','22:00',60],['next','23:00',45]]),result=adjustments.propose(data,metadata,'selected',draft('22:30',60));assert.equal(option(result,'shift'),undefined);assert.ok(result.blocked.some(item=>item.kind==='shift'&&item.code==='midnight'));assert.ok(result.alternatives.every(alternative=>alternative.operations.every(operation=>operation.date===dates[0])));
});
test('Explicit cross-day selection can ripple destination stops without moving origin neighbors',()=>{
 const {data,metadata}=setup([['selected','14:00',60,{windows:dates.map(date=>({date,start:'08:00',end:'23:59'}))}],['origin-neighbor','15:00',30],['destination','15:00',30,{day:1}],['destination-next','15:30',30,{day:1}]]),shift=option(adjustments.propose(data,metadata,'selected',draft('14:30',60,dates[1])),'shift');
 assert.ok(shift);assert.deepEqual(shift.operations.map(operation=>[operation.id,operation.date,operation.start]),[['selected',dates[1],'14:30'],['destination',dates[1],'15:30'],['destination-next',dates[1],'16:00']]);
});
test('Meals cannot use an explicit day move even if malformed source windows include it',()=>{
 const {data,metadata}=setup([['selected','14:00',60,{kind:'lunch',windows:dates.map(date=>({date,start:'08:00',end:'23:59'}))}],['next','15:00',30]]),result=adjustments.propose(data,metadata,'selected',draft('14:30',60,dates[1]));assert.equal(result.direct,null);assert.deepEqual(result.alternatives,[]);assert.ok(result.blocked.some(item=>item.code==='day'));
});
test('Malformed or unavailable input is rejected without mutation',()=>{
 const {data,metadata}=setup();for(const changed of [{...draft(),start:'25:00'},{...draft(),minutes:0},{...draft(),minutes:1.5},{...draft(),date:'missing'}]){const result=adjustments.propose(data,metadata,'selected',changed);assert.equal(result.direct,null);assert.deepEqual(result.alternatives,[]);}
 assert.ok(adjustments.propose(data,metadata,'unknown',draft()).blocked.some(item=>item.code==='unavailable'));for(const bad of [{...metadata,stops:{}},{...metadata,stops:[]},{...metadata,unexpected:true}]){const result=adjustments.propose(data,bad,'selected',draft());assert.equal(result.direct,null);assert.deepEqual(result.alternatives,[]);}
});
test('The browser module returns the same pure preview and never contacts a service',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),context={fetch:()=>{throw Error('No service call is allowed during preview');}};vm.createContext(context);
 vm.runInContext(fs.readFileSync(require.resolve('../src/schedule-options.js'),'utf8'),context);vm.runInContext(fs.readFileSync(require.resolve('../src/schedule-adjustments.js'),'utf8'),context);
 const {data,metadata}=setup();context.data=data;context.metadata=metadata;context.draft=draft();const preview=vm.runInContext('scheduleAdjustments.propose(data,metadata,"selected",draft)',context);assert.deepEqual(copy(preview),adjustments.propose(data,metadata,'selected',draft()));
});
console.log('Local schedule adjustments passed: '+count+' synthetic journeys covering shorten/ripple previews, fixed and city/meal barriers, known/unknown travel, idle slack, actual changes, local skips and explicit day moves.');
