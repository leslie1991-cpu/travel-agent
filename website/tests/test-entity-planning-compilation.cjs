'use strict';
const assert=require('node:assert/strict');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs');
const feed=require('../scripts/entity-table-feed.cjs'),planner=require('../scripts/entity-structural-schedule.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs');
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies();
const stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')]));
const prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
const envelope={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables},options={now,publicFlightDetails:true};
const frozen=structuredClone(envelope),ordinary=feed.read(envelope,options),compiled=feed.readCompiled(envelope,options);
assert.deepEqual(compiled.current,ordinary,'Ordinary feed output stays exact');
assert.deepEqual(compiled.compilation,reader.compile(manifest,envelope.tabs,{sharedProfiles:envelope.sharedProfiles,linkedFinance:envelope.linkedFinance}));
assert.deepEqual(envelope,frozen,'Reusing the compilation cannot modify its input');

const compile=reader.compile;let calls=0;
reader.compile=(...args)=>{calls++;return compile(...args);};
let description;
try{description=planner.describe(envelope,options);assert.equal(calls,1,'One structural load compiles its exact physical input once');}
finally{reader.compile=compile;}
assert.equal(description.sourceRevision,ordinary.sourceRevision);
assert.equal(description.publicRevision,ordinary.revision);

// A plan still independently compiles its NEW candidate: only the duplicate
// physical decode of that exact validated candidate is removed.
const skip={v:1,before:ordinary.sourceRevision,operations:[{id:description.plan[0].id,kind:'skip'}]},readCompiled=feed.readCompiled;
const seen=[];calls=0;let planned;
reader.compile=(...args)=>{calls++;return compile(...args);};
feed.readCompiled=(input,config)=>{seen.push(input);return readCompiled(input,config);};
try{planned=planner.plan(envelope,skip,options);assert.equal(calls,2,'One independent prior compile plus one independent new-candidate compile');}
finally{reader.compile=compile;feed.readCompiled=readCompiled;}
assert.equal(seen.length,2);assert.equal(seen[0],envelope);assert.equal(seen[1],planned.candidate);assert.notEqual(seen[0],seen[1]);
assert.notEqual(planned.transition.afterSourceRevision,ordinary.sourceRevision);
assert.equal(feed.read(planned.candidate,options).sourceRevision,planned.transition.afterSourceRevision);
assert.deepEqual(envelope,frozen);
const retainedTransition=structuredClone(planned.transition);planned.candidate.tabs.Plan[1][0]='Untrusted returned candidate';
assert.deepEqual(envelope,frozen,'Returned candidate has no alias into prior source');
assert.deepEqual(planner.plan(envelope,skip,{...options,compilation:compiled.compilation}).transition,retainedTransition,'A later plan freshly validates rather than reusing a mutated proposal or forged option');
let reads=0;
feed.readCompiled=(input,config)=>{
 reads++;if(reads===2){const malformed=structuredClone(input);malformed.tabs.Plan[0][0]='Wrong candidate header';return readCompiled(malformed,config);}
 return readCompiled(input,config);
};
try{assert.throws(()=>planner.plan(envelope,skip,options),'A malformed rebuilt candidate must still fail its own independent validation');assert.equal(reads,2);}
finally{feed.readCompiled=readCompiled;}
assert.deepEqual(envelope,frozen,'Rejected candidate does not change original input');

// Returned descriptions are owned results, never a cache that can bless a
// later read. Forged options cannot provide a compilation or bypass validation.
compiled.compilation.rows[1][7]='Untrusted returned title';
compiled.current.data.days[0].title='Untrusted returned day';
assert.deepEqual(feed.read(envelope,options),ordinary,'A later read freshly validates the unchanged source');
assert.deepEqual(feed.readCompiled(envelope,{...options,compilation:{source:'forged'}}).current,ordinary);
const bad=structuredClone(envelope),table=Object.keys(bad.tabs).find(name=>name!=='Media'&&name!=='Participants');bad.tabs[table][0][0]='Wrong header';
assert.throws(()=>feed.readCompiled(bad,{...options,compilation:compiled.compilation}),'A caller-supplied old result never bypasses current table validation');
assert.throws(()=>feed.readCompiled({...envelope,v:1},options),/unprojected entity/);
for(const key of ['registryAuthority','bookingAuthority']){
 assert.throws(()=>feed.readCompiled({...envelope,[key]:{}},options),/unprojected entity/,'Projected authorities cannot reuse effective rows as physical source');
 const originalReadCompiled=feed.readCompiled;let reused=false;
 feed.readCompiled=()=>{reused=true;throw Error('Wrong physical reuse');};
 try{assert.throws(()=>planner.describe({...envelope,[key]:{}},options));assert.equal(reused,false,'Projected authorities keep their existing independent physical read path');}
 finally{feed.readCompiled=originalReadCompiled;}
}
console.log('Planning compilation reuse passed: exact feed output, one physical compile per load/candidate, independent malformed-candidate rejection, fresh validation, owned results and projected-authority fallback.');
