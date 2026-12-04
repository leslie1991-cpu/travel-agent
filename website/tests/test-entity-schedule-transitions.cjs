const assert=require('node:assert/strict'),reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),planner=require('../scripts/entity-structural-schedule.cjs'),tx=require('../scripts/entity-structural-transactions.cjs'),transitions=require('../scripts/entity-schedule-transitions.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs'),clone=value=>JSON.parse(JSON.stringify(value));
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies(),stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical},original={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables},options={now,publicFlightDetails:true},actor='a'.repeat(64),baseline=feed.state(feed.read(original,options)),id=planner.describe(original,options).plan[0].id;
let current=original;const history=[];
for(const [index,operation]of [{id,kind:'skip'},{id,kind:'restore'}].entries()){
 const request={v:1,trip:'example',attempt:'synthetic-replay-'+String(index).padStart(6,'0'),before:feed.read(current,options).sourceRevision,action:{kind:'apply',operations:[operation]}},proposed=tx.prepare(current,request,actor,history,options);
 history.push({...proposed.record,state:'committed'});current=proposed.candidate;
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
console.log('Compact scheduling transition acceptance passed: trusted stored layout, paired live reads, authorized actor chain, independent constrained operation replay, immutable-source checks, forged proof rejection and explicit legacy baseline backfill requirement.');
