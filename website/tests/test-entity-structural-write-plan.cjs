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
const body={v:2,kind:'structural-schedule',id:'synthetic-structural-00001',trip:'example',actor:'a'.repeat(64),requestHash:digest({request,actor:'a'.repeat(64)}),createdAt:new Date(now).toISOString(),transition:revision.transition};
const record={...body,state:'prepared',proof:digest(body)},history={sheetId:100,row:1,record,current:[record.id,record.trip,record.requestHash,record.createdAt,'prepared',JSON.stringify(record)]};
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
