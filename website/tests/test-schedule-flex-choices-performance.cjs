const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),{performance}=require('node:perf_hooks');
const flexible=require('../scripts/schedule-flex.cjs'),kernel=require('../scripts/schedule-constraints.cjs'),{fixture,apply}=require('./test-schedule-flex.cjs');
const filename=require.resolve('../scripts/schedule-flex-choices.cjs'),source=fs.readFileSync(filename,'utf8');
// Preserve the original exhaustive minute enumeration as the parity oracle.
// Every downstream validator, route and endpoint check remains identical.
const optimizedLoop='for(const start of candidateStarts(state,rule,day,windows,minutes,id)){',exhaustiveLoop='for(let start=0;start+minutes<1440;start++){if(!windows.some(window=>minute(window.start)<=start&&start+minutes<=minute(window.end)))continue;';
assert.equal(source.split(optimizedLoop).length,2,'Expected one candidate enumeration boundary');
const reference=new Module(filename,module);reference.filename=filename;reference.paths=Module._nodeModulePaths(path.dirname(filename));reference._compile(source.replace(optimizedLoop,exhaustiveLoop),filename);
const optimized=require(filename).choices,exhaustive=reference.exports.choices,now=Date.parse('2026-12-02T00:00:00Z'),options={now,publicFlightDetails:true};
function measure(fn,rows,id,minutes){
 const original=kernel.validator;let validations=0;
 kernel.validator=(...args)=>{const validate=original(...args);return plan=>{validations++;return validate(plan);};};
 const started=performance.now();try{return {result:fn(rows,'example',id,minutes,options),validations,elapsed:performance.now()-started};}finally{kernel.validator=original;}
}
function parity(name,rows,id='stop-0-0',minutes=60){
 const before=JSON.stringify(rows),expected=measure(exhaustive,rows,id,minutes),actual=measure(optimized,rows,id,minutes);
 assert.deepEqual(actual.result,expected.result,name+' preserves every choice, warning, blocked reason and source revision');
 assert.equal(JSON.stringify(rows),before,name+' leaves the source untouched');
 assert.ok(actual.validations<=expected.validations,name+' cannot add whole-plan validations');
 return {expected,actual};
}
const rows=fixture(),normal=parity('Verified two-day source',rows);
assert.ok(normal.actual.validations<normal.expected.validations*0.85,'Occupied intervals must eliminate meaningful whole-plan validation work');
const revised=structuredClone(rows),revisedRow=revised.find(row=>row[11]==='itineraryRules'),revisedConfig=JSON.parse(revisedRow[12]);
revisedConfig.scheduling.stops[0].windows=[{date:'2099-01-01',start:'08:00',end:'16:00'}];revisedRow[12]=JSON.stringify(revisedConfig);
const fresh=parity('Fresh source with narrower availability and no other-city window',revised);
assert.notEqual(fresh.actual.result.sourceRevision,normal.actual.result.sourceRevision,'A new source revision is read rather than cached');
assert.ok(fresh.actual.result.dates[0].times.length<normal.actual.result.dates[0].times.length);assert.equal(fresh.actual.result.dates[1].blocked,'city');
parity('Different duration',rows,'stop-0-0',120);parity('Below minimum duration',rows,'stop-0-0',30);parity('Editing a meal',rows,'stop-0-1',90);
const skipped=apply(rows,[{id:'stop-0-0',kind:'skip'}]);parity('Skipped retained attraction',skipped);
const untimed=apply(skipped,[{id:'stop-0-0',kind:'unschedule'}]);parity('Untimed restored attraction',untimed);
parity('Shared attraction among parallel fixed appointments',require('./fixtures/fixed-parallel-schedule.cjs').fixture(),'stop-1-0');
parity('Shared attraction among fixed split appointments',require('./fixtures/fixed-split-schedule.cjs').fixture(),'stop-1-0');
const planned=fixture(),configRow=planned.find(row=>row[11]==='itineraryRules'),config=JSON.parse(configRow[12]),rules=config.scheduling;
const plan=flexible.factory('example',true,now).describe(planned).plan;
// Preserve the fixture's authored baseline return times before making travel
// unknown; changed paths must still lose these source-bound estimates.
for(const template of config.schedulingRoutes){
 const route=JSON.parse(planned.find(row=>row[11]==='route '+template.date)[12]),group=route.journey.find(group=>group.id===template.journey.id&&group.placement==='end');
 if(group)template.sourceTiming={suggestedStart:group.suggestedStart,suggestedArrival:group.suggestedArrival,plan:[template.from,...(template.through??[]),template.to].map(id=>plan.find(stop=>stop.id===id)).filter(Boolean).map(({id,start,minutes})=>({id,start,minutes}))};
}
rules.v=2;rules.mode='planning';rules.preparedAt=rules.verifiedAt;delete rules.verifiedAt;
for(const rule of rules.stops){rule.availability='unknown';if(rule.id==='stop-0-0')rule.windows=rules.days.flatMap(day=>[
 {date:day.date,start:'00:00',end:'10:00'},{date:day.date,start:'10:00',end:'11:00'},
 {date:day.date,start:'14:00',end:'17:30'},{date:day.date,start:'15:00',end:'17:30'},
 {date:day.date,start:'21:30',end:'23:59'}]);}
for(const link of rules.links){link.certainty='unknown';link.minutes=null;}configRow[12]=JSON.stringify(config);
const groups=flexible.journeys(plan,rules,config.schedulingRoutes);
for(const row of planned.filter(row=>String(row[11]).startsWith('route '))){const route=JSON.parse(row[12]);route.journey=groups.get(row[11].slice(6));row[12]=JSON.stringify(route);}
const planning=parity('Unknown travel, adjacent/overlapping windows and day bounds',planned);
assert.ok(!planning.actual.result.dates[0].times.includes('09:10'),'Adjacent source windows cannot be joined to fit a visit across their boundary');
const samples=[normal,...Array.from({length:2},()=>parity('Repeated fresh-source benchmark',rows))],median=values=>values.slice().sort((a,b)=>a-b)[1];
console.log('Flexible choices exact parity passed: verified/planning, durations/meals, skipped/untimed, fixed parallel/split, adjacent/overlapping windows, warnings and immutable source.');
console.log(JSON.stringify({fixture:'two dates, six retained stops',wholePlanValidations:{exhaustive:normal.expected.validations,optimized:normal.actual.validations},medianMs:{exhaustive:Math.round(median(samples.map(sample=>sample.expected.elapsed))),optimized:Math.round(median(samples.map(sample=>sample.actual.elapsed)))}}));
