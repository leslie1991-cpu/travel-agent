const assert=require('node:assert/strict'),reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),tx=require('../scripts/entity-structural-transactions.cjs'),authority=require('../scripts/entity-schedule-authority.cjs'),entity=require('../scripts/entity-sheet-source.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs'),clone=v=>JSON.parse(JSON.stringify(v));
async function main(){
 const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies(),stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical},before={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables},editors=['first@example.invalid','second@example.invalid'],actor=authority.actors('example',editors)[0];
 const request={v:1,trip:'example',attempt:'synthetic-import-schedule-001',before:feed.read(before,{publicFlightDetails:true}).sourceRevision,action:{kind:'apply',operations:[{id:'stop-0-0',kind:'skip'}]}},planned=tx.prepare(before,request,actor,[],{now,publicFlightDetails:true}),record={...planned.record,state:'committed'},after=planned.candidate,next=reader.readManifest(after.manifestTable),physical=compact.pack(after.tabs).sheets;
 const history=[['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)'],[record.id,record.trip,record.requestHash,record.createdAt,record.state,JSON.stringify(record)]],route={sourceFormat:feed.format,workbook:before.workbook,registry:'10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M',manifestSheet:'Source layout',tablePrefix:'',manifestDigest:before.manifestDigest,finance:{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell}};
 const names=[...Object.keys(next.physical.groups),'Source layout','Schedule History'],metadata={sheets:names.map((name,id)=>({properties:{title:name,sheetId:id},protectedRanges:[{description:'Emilie Travel coordinated scheduling',range:{sheetId:id},editors:{users:editors}}]}))};
 let race=false,reads=0;const name=range=>range.match(/^'((?:[^']|'')+)'/)[1].replace(/''/g,"'");
 const getRows=async(_book,range)=>{
  if(name(range)==='Source layout')return clone(after.manifestTable);
  if(name(range)==='Schedule History'){reads++;return clone(race&&reads>1?history.slice(0,1):history);}
  if(name(range)===route.finance.sheet)return [[JSON.stringify(after.linkedFinance)]];throw Error('Unexpected source read');
 },getRanges=async(book,ranges)=>ranges.map(range=>book===route.registry?clone(after.sharedProfiles[name(range)]):clone(physical[name(range)])),getMetadata=async()=>clone(metadata);
 const packet=await entity.load(route,{getRows,getRanges,getMetadata,trip:'example',schedulingEditors:editors});
 const familyPacket=await entity.load(route,{getRows,getRanges,getMetadata,trip:'example',schedulingEditors:editors,familyEditorHistoryTrips:['example']});
 assert.deepEqual(familyPacket.scheduling.actors,authority.actors('example',editors,['example']),'Native importer supports explicit shared-link historical authority');
 assert.deepEqual(entity.compile(familyPacket).public,entity.compile(packet).public,'Historical actor scope does not alter public trip content');
 assert.equal(packet.scheduling.rootManifest,before.manifestDigest);assert.deepEqual(packet.scheduling.actors,authority.actors('example',editors));assert.ok(!JSON.stringify(packet.scheduling).includes('@example.invalid'),'Private Google editor emails are not copied into snapshots');
 const compiled=entity.compile(packet);assert.equal(compiled.source.sections.route[compiled.source.days[0].date].stops[0].scheduleState.skipped,true);
 const registry=require('../scripts/registry-trips.cjs'),legacy=registry.legacyRows(registry.read(registry.canonicalRows(after.registryTrips))),headers=require('../scripts/registry-service-routes.cjs').headers;
 const snapshot={...legacy,example:packet,sourceRouting:{v:1,registryId:route.registry,tripRows:after.registryTrips,rows:[headers,['example',route.sourceFormat,route.manifestSheet,'',route.manifestDigest,route.finance.sheet,route.finance.cell,'Enabled','Enabled','Enabled','Reviewed']]}};
 assert.match(require('../scripts/import-website-data.cjs').sourceDigest(snapshot),/^[a-f0-9]{64}$/,'Release snapshot accepts the exact authenticated schedule pin');
 const forged=clone(snapshot);forged.example.scheduling.rootManifest='0'.repeat(64);assert.throws(()=>require('../scripts/import-website-data.cjs').sourceDigest(forged),/different reviewed root/);
 await assert.rejects(()=>entity.load(route,{getRows,getRanges,trip:'example'}),/authority is not configured/);
 const noProtection=async()=>({sheets:metadata.sheets.map(s=>({properties:s.properties}))});await assert.rejects(()=>entity.load(route,{getRows,getRanges,getMetadata:noProtection,trip:'example',schedulingEditors:editors}),/protection unavailable/);
 race=true;reads=0;await assert.rejects(()=>entity.load(route,{getRows,getRanges,getMetadata,trip:'example',schedulingEditors:editors}),/Scheduling changed/);
 const domain=clone(metadata);domain.sheets[0].protectedRanges[0].editors.domainUsersCanEdit=true;assert.throws(()=>authority.protection(domain,names,editors),/protection unavailable/);
 const strangers=clone(metadata);strangers.sheets[0].protectedRanges[0].editors.users.push('other@example.invalid');assert.throws(()=>authority.protection(strangers,names,editors),/protection unavailable/);
 const removed=clone(packet);removed.scheduling.extra=true;assert.throws(()=>entity.compile(removed),/Invalid scheduling source evidence/);
 race=false;reads=0;
 const familyChange=tx.prepare(before,request,authority.familyActor('example'),[],{now,publicFlightDetails:true}),familyRecord={...familyChange.record,state:'committed'},ownerHistoryRow=history[1];
 history[1]=[familyRecord.id,familyRecord.trip,familyRecord.requestHash,familyRecord.createdAt,familyRecord.state,JSON.stringify(familyRecord)];
 await assert.rejects(()=>entity.load(route,{getRows,getRanges,getMetadata,trip:'example',schedulingEditors:editors}),/not authorized/,'A shared-link record cannot authorize itself');
 const familyHistoryPacket=await entity.load(route,{getRows,getRanges,getMetadata,trip:'example',schedulingEditors:editors,familyEditorHistoryTrips:['example']});
 assert.deepEqual(entity.compile(familyHistoryPacket).public,compiled.public,'Reviewed family history compiles the same constrained edit without changing native protection editors');
 history[1]=ownerHistoryRow;
 console.log('Scheduled compact importer passed: protected Google metadata, private authority, retained root pin, journal-bound layout acceptance, complete compilation, source-digest integration, missing-authority/protection guards and in-flight history races.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
