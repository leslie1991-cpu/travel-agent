const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const engine=require('../src/schedule-options.js'),intents=require('../src/schedule-intents.js');
const dates=['2099-01-01','2099-01-02'],clone=v=>JSON.parse(JSON.stringify(v));
let count=0;const test=(name,run)=>{run();count++;};
function setup(entries,journey=[]){
 const data={days:dates.map(date=>({date,stops:[]})),sections:{route:Object.fromEntries(dates.map(date=>[date,{stops:[],journey:[]}]))}},stops=[];
 for(const [id,start,minutes,settings={}]of entries){const date=dates[settings.day??0],route=data.sections.route[date];data.days.find(d=>d.date===date).stops.push({id,title:id,type:'Attraction'});route.stops.push({sourceId:id,sourceOrder:route.stops.length+1,timing:{start,minutes},...(settings.skipped?{scheduleState:{skipped:true}}:{}),...(settings.parallelGroup?{parallelGroup:settings.parallelGroup}:{})});stops.push({id,kind:settings.kind??'flexible',canEdit:!['fixed','transfer'].includes(settings.kind),minimumMinutes:1,windows:[{date,start:'00:00',end:'23:59'}]});}
 data.sections.route[dates[0]].journey=clone(journey);
 return {data,metadata:{v:1,trip:'test',publicRevision:'a'.repeat(64),identityDigest:'b'.repeat(64),evidenceMode:'planning',stops}};
}
const relative=minutes=>({kind:'relative',minutes}),order=(kind,targetId)=>({kind,targetId}),shift=r=>r.alternatives.find(p=>p.kind==='shift');
const plan=(state,id,intent)=>intents.propose(state.data,state.metadata,id,intent);
function freeze(v){if(v&&typeof v==='object'){Object.freeze(v);Object.values(v).forEach(freeze);}return v;}
test('Relative delay consumes idle slack, preserves duration and fixed departure',()=>{
 const s=setup([['visit','10:00',60],['lunch','11:30',90,{kind:'lunch'}],['train','14:00',60,{kind:'transfer'}]],[{placement:'before',sourceOrder:2,suggestedStart:'11:15'}]);const p=plan(s,'visit',relative(15)).direct;assert.ok(p);assert.deepEqual(p.operations,[{id:'visit',kind:'time',date:dates[0],start:'10:15',minutes:60}]);assert.ok(p.uncertainties.some(w=>w.from==='visit'&&w.to==='lunch'&&w.minutes===null),'changed time context invalidates travel certification');
});
test('Delay ripples full meal duration and stops when slack absorbs it',()=>{
 const s=setup([['visit','10:00',60],['lunch','11:00',90,{kind:'lunch'}],['market','13:00',60],['train','15:00',30,{kind:'transfer'}]]),p=shift(plan(s,'visit',relative(15)));assert.ok(p);assert.deepEqual(p.operations.map(op=>[op.id,op.start,op.minutes]),[['visit','10:15',60],['lunch','11:15',90]]);
});
test('Fixed boundary blocks a delay with no shortening alternative',()=>{
 const s=setup([['visit','10:00',60],['train','11:00',60,{kind:'transfer'}]]),r=plan(s,'visit',relative(15));assert.equal(r.direct,null);assert.deepEqual(r.alternatives,[]);assert.ok(r.blocked.some(b=>b.code==='fixed'&&b.id==='train'));assert.ok(r.blocked.every(b=>b.kind!=='shorten'));
});
test('Earlier leaves the following gap held and keeps skipped records skipped',()=>{
 const s=setup([['visit','10:00',60],['skip','11:00',30,{skipped:true}],['lunch','12:00',90,{kind:'lunch'}]]),snapshot=JSON.stringify(s),p=plan(s,'visit',relative(-15)).direct;assert.deepEqual(p.operations.map(op=>[op.id,op.start]),[['visit','09:45']]);assert.equal(JSON.stringify(s),snapshot);assert.ok(p.edgeChanges.added.every(e=>e.from!=='skip'&&e.to!=='skip'));
});
test('Before moves only selected into adjacent gap and invalidates both locations',()=>{
 const s=setup([['first','08:00',30],['target','10:00',30],['middle','11:00',30],['selected','12:00',30],['last','13:00',30]]),p=plan(s,'selected',order('before','target')).direct;assert.ok(p);assert.deepEqual(p.operations.map(op=>[op.id,op.start]),[['selected','09:30']]);
 for(const [from,to]of [['middle','selected'],['selected','last'],['first','target']])assert.ok(p.edgeChanges.removed.some(e=>e.from===from&&e.to===to));
 for(const [from,to]of [['middle','last'],['first','selected'],['selected','target']]){assert.ok(p.edgeChanges.added.some(e=>e.from===from&&e.to===to));assert.ok(p.uncertainties.some(e=>e.from===from&&e.to===to&&e.minutes===null));}
});
test('After chooses adjacent gap without shifting any destination neighbor',()=>{
 const s=setup([['selected','08:00',30],['target','10:00',30],['next','12:00',30]]),p=plan(s,'selected',order('after','target')).direct;assert.deepEqual(p.operations.map(op=>[op.id,op.start]),[['selected','10:30']]);
});
test('Ordering refuses displacement instead of silently shortening or rippling',()=>{
 const s=setup([['selected','08:00',60],['target','10:00',30],['next','10:30',60]]),r=plan(s,'selected',order('after','target'));assert.equal(r.direct,null);assert.deepEqual(r.alternatives,[]);assert.equal(r.blocked[0].code,'ordering_gap');
});
test('Fixed targets remain unchanged for both before and after gap placement',()=>{
 for(const kind of ['before','after']){const s=setup([['selected','08:00',30],['anchor','10:00',60,{kind:'fixed'}],['later','13:00',30]]),p=plan(s,'selected',order(kind,'anchor')).direct;assert.ok(p);assert.deepEqual(p.operations.map(op=>op.id),['selected']);assert.equal(p.operations[0].start,kind==='before'?'09:30':'11:00');}
});
test('Cannot cross an intermediate hotel/fixed endpoint or move a fixed selected stop',()=>{
 const s=setup([['selected','08:00',30],['hotel','10:00',30,{kind:'fixed'}],['target','12:00',30]]);assert.equal(plan(s,'selected',order('after','target')).blocked[0].code,'fixed');assert.equal(plan(s,'hotel',relative(15)).blocked[0].code,'fixed');
});
test('Crossday ordering and independent branches remain unsupported',()=>{
 const s=setup([['selected','08:00',30],['target','10:00',30,{day:1}]]);assert.equal(plan(s,'selected',order('before','target')).blocked[0].code,'day');
 const branches=setup([['selected','08:00',30],['a','10:00',30,{parallelGroup:'a'}],['b','10:00',30,{parallelGroup:'b'}]]);assert.equal(plan(branches,'selected',relative(15)).blocked[0].code,'parallel');
});
test('No implicit restore, skip, crossday, arbitrary relative amount or extra keys',()=>{
 const s=setup([['selected','08:00',30,{skipped:true}],['target','10:00',30]]);assert.equal(plan(s,'selected',relative(15)).blocked[0].code,'unavailable');
 for(const intent of [relative(30),{kind:'skip'},{kind:'before',targetId:'target',date:dates[1]},null])assert.equal(plan(s,'selected',intent).blocked[0].code,'invalid');
});
test('Midnight limits and malformed metadata fail closed',()=>{
 const s=setup([['selected','00:05',30]]);assert.equal(plan(s,'selected',relative(-15)).blocked[0].code,'midnight');s.metadata.stops={};assert.equal(plan(s,'selected',relative(15)).blocked[0].code,'unavailable');
});
test('Deeply frozen inputs and browser module are deterministic with no network',()=>{
 const s=freeze(setup([['selected','08:00',30],['target','10:00',30]])),before=JSON.stringify(s),expected=plan(s,'selected',order('after','target'));assert.equal(JSON.stringify(s),before);
 const context=vm.createContext({fetch:()=>{throw Error('network forbidden');},data:s.data,metadata:s.metadata});for(const module of ['schedule-options','schedule-adjustments','schedule-intents'])vm.runInContext(fs.readFileSync(require.resolve('../src/'+module+'.js'),'utf8'),context);
 assert.deepEqual(clone(vm.runInContext('scheduleIntents.propose(data,metadata,"selected",{kind:"after",targetId:"target"})',context)),expected);
});
console.log('Schedule intents passed: '+count+' deterministic synthetic journeys.');
