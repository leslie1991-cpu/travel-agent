const assert=require('node:assert/strict'),planner=require('../scripts/entity-structural-schedule.cjs'),writer=require('../scripts/entity-structural-write-plan.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),{digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs');
const clone=value=>JSON.parse(JSON.stringify(value)),base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies();
const stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
const e={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:Object.fromEntries(Object.entries(prepared.tables).map(([name,table])=>[name,table.map(row=>row.map(String))]))},options={now,publicFlightDetails:true},model=planner.describe(e,options);
const request={v:1,before:feed.read(e,options).sourceRevision,operations:[{id:model.plan[0].id,kind:'time',date:model.plan[3].date,start:'15:00',minutes:60}]},revision=planner.plan(e,request,options),physical=compact.pack(e.tabs).sheets;
physical.Plan.splice(3,0,[],[]); // Marker-relative positions, never cached offsets.
physical.Plan.splice(physical.Plan.findIndex(row=>row[0]==='End section'&&row[1]==='Plan'),0,[],[],[]);
const metadata=Object.fromEntries([...Object.keys(physical),'Source layout'].map((name,i)=>[name,{id:i+1,rows:name==='Source layout'?e.manifestTable.length:physical[name].length,columns:64}])),changed=compact.groupsFor(manifest.physical,revision.changedTables);
const formulas=Object.fromEntries(changed.map(name=>[name,clone(physical[name])]));formulas['Source layout']=clone(e.manifestTable);
const command={v:1,trip:'example',attempt:'synthetic-structural-00001',before:request.before,action:{kind:'apply',operations:request.operations}};
const record=require('../scripts/entity-structural-transactions.cjs').prepare(e,command,'a'.repeat(64),[],options).record,history={sheetId:100,row:1,record,current:[record.id,record.trip,record.requestHash,record.createdAt,'prepared',JSON.stringify(record)]};
const context={physical,layout:e.manifestTable,formulas,metadata,history},frozen=clone(context),batch=writer.plan(e,request,revision.candidate,context,options);
assert.equal(batch.writesEnabled,false);assert.equal(batch.sourceRevision,revision.transition.afterSourceRevision);assert.ok(batch.requests.some(r=>r.insertDimension));assert.ok(batch.requests.some(r=>r.deleteDimension));
assert.equal(batch.requests.at(-1).updateCells.range.sheetId,100,'The journal commit marker is in the same batch after all source/layout changes');assert.deepEqual(context,frozen,'Planning never mutates the source');
const sheets=new Map(Object.entries(physical).map(([name,grid])=>[metadata[name].id,clone(grid)]));sheets.set(metadata['Source layout'].id,clone(e.manifestTable));sheets.set(100,[['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)'],clone(history.current)]);
function applyAtomic(input,requests,failAt=-1){const copy=new Map([...input].map(([id,grid])=>[id,clone(grid)]));for(const [i,request]of requests.entries()){
 if(i===failAt)throw Error('Synthetic batch validation failure');
 if(request.insertDimension){const r=request.insertDimension.range;copy.get(r.sheetId).splice(r.startIndex,0,...Array.from({length:r.endIndex-r.startIndex},()=>[]));}
 else if(request.deleteDimension){const r=request.deleteDimension.range;copy.get(r.sheetId).splice(r.startIndex,r.endIndex-r.startIndex);}
 else if(request.appendDimension){const r=request.appendDimension;copy.get(r.sheetId).push(...Array.from({length:r.length},()=>[]));}
 else {const {range:r,rows}=request.updateCells,grid=copy.get(r.sheetId);rows.forEach((row,i)=>{grid[r.startRowIndex+i]??=[];row.values.forEach((cell,j)=>{grid[r.startRowIndex+i][r.startColumnIndex+j]=Object.values(cell.userEnteredValue)[0];});});}
 }return copy;}
const untouched=JSON.stringify([...sheets]);assert.throws(()=>applyAtomic(sheets,batch.requests,2),/Synthetic/);assert.equal(JSON.stringify([...sheets]),untouched,'A failed atomic batch applies no partial source or committed marker');
const after=applyAtomic(sheets,batch.requests),trim=grid=>{const out=clone(grid);while(out.length&&out.at(-1).every(cell=>cell===''))out.pop();return out;},actualLayout=trim(after.get(metadata['Source layout'].id)),actualPhysical=Object.fromEntries(Object.keys(physical).map(name=>[name,after.get(metadata[name].id)]));
assert.equal(digest(reader.readManifest(actualLayout)),revision.transition.afterManifest);
const actualTabs=compact.split(reader.readManifest(actualLayout),actualPhysical);assert.deepEqual(actualTabs,revision.candidate.tabs);assert.equal(feed.read({...revision.candidate,tabs:actualTabs,manifestTable:actualLayout},options).sourceRevision,batch.sourceRevision);
assert.equal(after.get(100)[1][4],'committed');assert.deepEqual(JSON.parse(after.get(100)[1][5]),batch.committed);assert.deepEqual(after.get(100)[1].slice(0,4),history.current.slice(0,4));
const changedRow=physical.Plan.findIndex(row=>row[0]===e.tabs.Plan[1][0]);
for(const mutate of [c=>{c.formulas.Plan[changedRow][2]='=1';},c=>{c.formulas.Plan[changedRow][2]='Changed after read';},c=>{delete c.formulas.Plan;},c=>{c.history.current[4]='committed';},c=>{c.history.sheetId=c.metadata.Plan.id;},c=>{c.history.record.proof='0'.repeat(64);}]){const invalid=clone(context);mutate(invalid);assert.throws(()=>writer.plan(e,request,revision.candidate,invalid,options));}
console.log('Compact structural batch planning passed: marker-relative section resizing, complete typed/layout reconstruction, formula and stale-read guards, one atomic source/history request, exact read-back revision, unchanged inputs and fail-closed prepared-history checks. Authentication, actual Google commit/Undo and pin adoption remain separate.');

// Optional Card State columns must grow AND shrink in the physical batch. A
// matching manifest alone is insufficient: the normal feed reads real headers.
function headerStep(before,operation,attempt){
 const beforeRevision=feed.read(before,options).sourceRevision,request={v:1,before:beforeRevision,operations:[operation]},revision=planner.plan(before,request,options),physical=compact.pack(before.tabs,reader.readManifest(before.manifestTable).physical.groups).sheets;
 const metadata=Object.fromEntries([...Object.keys(physical),'Source layout'].map((name,i)=>[name,{id:i+1,rows:name==='Source layout'?before.manifestTable.length:physical[name].length,columns:64}]));
 const touched=compact.groupsFor(reader.readManifest(before.manifestTable).physical,revision.changedTables),formulas=Object.fromEntries(touched.map(name=>[name,clone(physical[name])]));formulas['Source layout']=clone(before.manifestTable);
 const command={v:1,trip:'example',attempt,before:beforeRevision,action:{kind:'apply',operations:[operation]}},record=require('../scripts/entity-structural-transactions.cjs').prepare(before,command,'a'.repeat(64),[],options).record;
 const history={sheetId:100,row:1,record,current:[record.id,record.trip,record.requestHash,record.createdAt,'prepared',JSON.stringify(record)]},context={physical,layout:before.manifestTable,formulas,metadata,history},batch=writer.plan(before,request,revision.candidate,context,options);
 const initial=new Map(Object.entries(physical).map(([name,grid])=>[metadata[name].id,clone(grid)]));initial.set(metadata['Source layout'].id,clone(before.manifestTable));initial.set(100,[[],clone(history.current)]);
 const after=applyAtomic(initial,batch.requests),actualLayout=trim(after.get(metadata['Source layout'].id)),actualPhysical=Object.fromEntries(Object.keys(physical).map(name=>[name,after.get(metadata[name].id)])),actualTabs=compact.split(reader.readManifest(actualLayout),actualPhysical);
 assert.deepEqual(actualTabs,revision.candidate.tabs,'Physical headers and data must reproduce the entire validated candidate');assert.equal(feed.read({...revision.candidate,tabs:actualTabs,manifestTable:actualLayout},options).sourceRevision,batch.sourceRevision);
 assert.equal(after.get(100)[1][4],'committed');assert.deepEqual(JSON.parse(after.get(100)[1][5]),batch.committed);
 const headerIndex=physical.Plan.findIndex(row=>row[0]==='Section'&&row[1]==='Card State')+1;
 const invalid=clone(context);invalid.formulas.Plan[headerIndex][0]='=1';assert.throws(()=>writer.plan(before,request,revision.candidate,invalid,options),/formula/,'Changed headers receive the same formula guards as their data');
 return {envelope:{...revision.candidate,tabs:actualTabs,manifestTable:actualLayout},physical:actualPhysical};
}
const original=model.plan[0],untimed=headerStep(e,{id:original.id,kind:'unschedule'},'synthetic-header-grow-0001');
assert.deepEqual(untimed.envelope.tabs['Card State'][0],['Card ID','Original date','Skipped','Unscheduled']);
const restored=headerStep(untimed.envelope,{id:original.id,kind:'time',date:original.date,start:original.start,minutes:original.minutes},'synthetic-header-shrink-0001');
assert.deepEqual(restored.envelope.tabs['Card State'][0],e.tabs['Card State'][0]);
const stateHeader=restored.physical.Plan.findIndex(row=>row[0]==='Section'&&row[1]==='Card State')+1;
assert.equal(restored.physical.Plan[stateHeader][3],'','Removed header columns are explicitly cleared, rather than left as stale values');
console.log('Physical Card State header growth/shrink passed: unschedule and timed restore reconstruct the exact candidate, clear removed columns, guard formulas and commit history atomically.');
