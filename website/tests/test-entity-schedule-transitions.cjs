const assert=require('node:assert/strict'),reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),planner=require('../scripts/entity-structural-schedule.cjs'),tx=require('../scripts/entity-structural-transactions.cjs'),transitions=require('../scripts/entity-schedule-transitions.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs'),clone=value=>JSON.parse(JSON.stringify(value));
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies(),stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical},original={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables},options={now,publicFlightDetails:true},actor='a'.repeat(64),baseline=feed.state(feed.read(original,options)),id=planner.describe(original,options).plan[0].id;
let current=original;const history=[],originalPlan=planner.describe(original,options).plan,otherDate=originalPlan.find(stop=>stop.date!==originalPlan[0].date).date;
let skippedStop,restoredStop;
for(const [index,operation]of [{id,kind:'skip'},{id,kind:'restore',date:otherDate,start:'15:00',minutes:60}].entries()){
 const request={v:1,trip:'example',attempt:'synthetic-replay-'+String(index).padStart(6,'0'),before:feed.read(current,options).sourceRevision,action:{kind:'apply',operations:[operation]}},proposed=tx.prepare(current,request,actor,history,options);
 history.push({...proposed.record,state:'committed'});current=proposed.candidate;
 const stop=planner.describe(current,options).plan.find(stop=>stop.id===id);
 if(index===0)skippedStop=stop;else restoredStop=stop;
}
assert.deepEqual(history[1].inverse,[{id,kind:'skip',date:skippedStop.date,start:skippedStop.start,minutes:skippedStop.minutes}],'Cross-day add-back retains its exact server-only skip inverse');
for(let index=0;index<2;index++){
 const request={v:1,trip:'example',attempt:'synthetic-replay-undo-'+String(index).padStart(6,'0'),before:feed.read(current,options).sourceRevision,action:{kind:'undo',transaction:history.at(-1).id}},proposed=tx.prepare(current,request,actor,history,options);
 history.push({...proposed.record,state:'committed'});current=proposed.candidate;
 assert.deepEqual(planner.describe(current,options).plan.find(stop=>stop.id===id),index===0?skippedStop:restoredStop,'Undo and Undo-of-Undo preserve the complete retained stop state');
}
const first={...current,retrievedAt:new Date(now-1000).toISOString()},second={...current,retrievedAt:new Date(now).toISOString()};
assert.equal(transitions.pin(original.manifestDigest,history,'example',[actor]),current.manifestDigest);
const accepted=transitions.accept(first,second,baseline,history,[actor],options);assert.equal(accepted.sourceRevision,feed.read(second,options).sourceRevision);
assert.deepEqual(transitions.envelope(baseline,now).tabs,original.tabs);
assert.throws(()=>transitions.accept(first,second,baseline,history,['b'.repeat(64)],options),/not authorized/);
assert.throws(()=>transitions.accept(first,second,baseline,history.slice(1),[actor],options),/No unique/);
assert.throws(()=>transitions.accept(first,first,baseline,history,[actor],options),/paired reads/);
const unrelated=clone(second);unrelated.registryTrips[1][1]='An unrelated new trip name';
assert.throws(()=>transitions.accept({...unrelated,retrievedAt:first.retrievedAt},unrelated,baseline,history,[actor],options),/No unique/,'An honest journal cannot authorize an unrelated source change');
const tampered=clone(history);tampered[0].inverse[0].kind='skip';assert.throws(()=>transitions.accept(first,second,baseline,tampered,[actor],options),/integrity/);
const rebound=clone(history);rebound[0].inverse[0].kind='skip';const body={...rebound[0]};delete body.state;delete body.proof;rebound[0].proof=digest(body);
assert.throws(()=>transitions.accept(first,second,baseline,rebound,[actor],options),/Independent scheduling replay/,'A recomputed checksum is insufficient without independent operation replay');
const legacy=clone(baseline);delete legacy.source.manifestTable;legacy.sourceRevision=digest(legacy.source);assert.throws(()=>transitions.envelope(legacy,now),/Refresh the unchanged source/,'Do not invent the historical layout');
assert.equal(transitions.pin('0'.repeat(64),history,'example',[actor]),'0'.repeat(64),'Old history cannot replace a separately reviewed root');
assert.equal(transitions.pin(current.manifestDigest,history,'example',[actor]),current.manifestDigest,'A later reviewed root retains older history without replaying its prefix');
assert.deepEqual(feed.read(original,options).data,baseline.data,'Private trusted layout metadata does not enter public data');
// Actual transaction preparation produces A -> B -> Undo B -> Undo A. The
// trusted feed accepted A before B happened, so B and Undo A share the same
// before revision; they must be replayed in journal order rather than matched
// as an ambiguous graph. Repeated revisions must not skip intermediate proofs.
let cycleSource=original;const cycleHistory=[],initialStop=originalPlan.find(stop=>stop.id===id);
function cycle(action){const request={v:1,trip:'example',attempt:'synthetic-cycle-'+String(cycleHistory.length).padStart(6,'0'),before:feed.read(cycleSource,options).sourceRevision,action},p=tx.prepare(cycleSource,request,actor,cycleHistory,options);cycleHistory.push({...p.record,state:'committed'});cycleSource=p.candidate;return p;}
const changeA=cycle({kind:'apply',operations:[{id,kind:'time',date:initialStop.date,start:'09:15',minutes:initialStop.minutes}]}),trustedA=feed.state(feed.read(cycleSource,options));
const changeB=cycle({kind:'apply',operations:[{id,kind:'time',date:initialStop.date,start:'09:30',minutes:initialStop.minutes}]});
cycle({kind:'undo',transaction:changeB.record.id});assert.equal(feed.read(cycleSource,options).sourceRevision,trustedA.sourceRevision,'Undo B returns to the exact already trusted A revision');
const roundTrip={...cycleSource,retrievedAt:second.retrievedAt};assert.equal(transitions.accept({...roundTrip,retrievedAt:first.retrievedAt},roundTrip,trustedA,cycleHistory,[actor],options).sourceRevision,trustedA.sourceRevision,'A complete round trip still independently replays its entire suffix');
cycle({kind:'undo',transaction:changeA.record.id});
const cycleFirst={...cycleSource,retrievedAt:first.retrievedAt},cycleSecond={...cycleSource,retrievedAt:second.retrievedAt};
assert.equal(transitions.accept(cycleFirst,cycleSecond,trustedA,cycleHistory,[actor],options).sourceRevision,feed.read(cycleSource,options).sourceRevision,'Intermediate trusted A accepts B, Undo B and Undo A in chronological order');
assert.throws(()=>transitions.accept(cycleFirst,cycleSecond,trustedA,[cycleHistory[0],cycleHistory[1],cycleHistory[3]],[actor],options),/Disconnected/,'Missing intermediate Undo cannot be skipped');
const forgedCycle=clone(cycleHistory);forgedCycle[1].inverse[0].minutes--;const forgedBody={...forgedCycle[1]};delete forgedBody.state;delete forgedBody.proof;forgedCycle[1].proof=digest(forgedBody);
assert.throws(()=>transitions.accept(cycleFirst,cycleSecond,trustedA,forgedCycle,[actor],options),/Independent scheduling replay/,'An equal later checkpoint must not hide a forged round-trip record');
cycle({kind:'apply',operations:[{id,kind:'time',date:initialStop.date,start:'09:30',minutes:initialStop.minutes}]});
assert.throws(()=>transitions.accept(cycleFirst,cycleSecond,trustedA,cycleHistory,[actor],options),/No unique/,'Replay cannot stop at a matching target while a later committed transition remains');
console.log('Compact scheduling transition acceptance passed: trusted stored layout, paired live reads, authorized actor chain, independent constrained operation replay, immutable-source checks, forged proof rejection and explicit legacy baseline backfill requirement.');
