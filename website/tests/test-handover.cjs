const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {digest}=require('../scripts/itinerary-diff.cjs');
const {validate,fileReader,sha,checks,requiredFeatures}=require('../scripts/check-handover.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const now=Date.parse('2026-12-02T01:00:00Z'),head='1'.repeat(40),lockDigest='2'.repeat(64),records={};
 const packet={v:2,id:'synthetic-release-packet',repo:'leslie1991-cpu/travel-agent',pr:999,codeSha:head,nodeVersion:'24.22.3',lockDigest,
 implementation:requiredFeatures.map(id=>({id,complete:true,sourceReady:true,evidenceId:'synthetic-feature-'+id})),checks:{},
 source:{candidateDigest:'3'.repeat(64),baselineDigest:'4'.repeat(64),candidateFileId:'synthetic-candidate',baselineFileId:'synthetic-baseline',readDigests:['3'.repeat(64),'3'.repeat(64)],readAt:['2026-12-02T00:58:00Z','2026-12-02T00:59:00Z'],provenanceId:'synthetic-provenance',approvalIds:['synthetic-approval']},
 privateEvidence:{indexDigest:'5'.repeat(64),publisherReceiptId:'synthetic-publisher-access'},
 publication:{projectId:'appgprj_6b0bcbe570c08191a5a73132f58478d5',site:'https://leslie-emily-travel.wildalto8.chatgpt.site/',knownLiveVersion:'v999',knownLiveCommit:'6'.repeat(40),rollbackVersion:'v998',authorizationId:'synthetic-authorization',liveStateId:'synthetic-live-state'},
 remaining:['google_activation','candidate_browser_qa','merge','post_merge_checks','publication','live_verification'],blockers:[]};
 records[packet.source.baselineFileId]={trips:{synthetic:{days:[],sections:{},images:{}}}};
 records[packet.source.candidateFileId]={trips:{synthetic:{days:[],sections:{overview:{}},images:{}}}};
 packet.source.baselineDigest=digest(records[packet.source.baselineFileId]);packet.source.candidateDigest=digest(records[packet.source.candidateFileId]);packet.source.readDigests=[packet.source.candidateDigest,packet.source.candidateDigest];
 const report=(type,extra)=>({v:1,type,status:'pass',packetId:packet.id,codeSha:head,...extra});
 for(const feature of packet.implementation)records[feature.evidenceId]=report('featureReadiness',{featureId:feature.id,implementationVerified:true,sourcePrepared:true,candidateDigest:packet.source.candidateDigest});
 Object.assign(records['synthetic-feature-authenticated-editor-access'],{configuredEditors:1,authenticatedEditors:1,allowlistDigest:'8'.repeat(64),unauthorizedDenied:true,profileSelectionDoesNotGrantAccess:true,twoEditorCapabilityVerified:true});
 for(const name of checks){const id='synthetic-'+name.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());packet.checks[name]={status:'pass',codeSha:head,evidenceId:id};records[id]=report(name);}
 Object.assign(records[packet.checks.dependencies.evidenceId],{nodeVersion:packet.nodeVersion,lockDigest,cleanInstall:true});
 Object.assign(records[packet.checks.regression.evidenceId],{nodeVersion:packet.nodeVersion,failureCount:0});
 Object.assign(records[packet.checks.ci.evidenceId],{repo:packet.repo,runId:999,conclusion:'success'});
 Object.assign(records[packet.checks.historicalCompatibility.evidenceId],{remainingFailures:0,baselineDigest:packet.source.baselineDigest});
 for(const name of ['sourceSchema','privacy','preservation'])records[packet.checks[name].evidenceId].candidateDigest=packet.source.candidateDigest;
 Object.assign(records[packet.checks.sourceSchema.evidenceId],{evaluatedRead:true,readAt:copy(packet.source.readAt),readDigests:copy(packet.source.readDigests)});
 Object.assign(records[packet.checks.preservation.evidenceId],{baselineDigest:packet.source.baselineDigest,approvalIds:copy(packet.source.approvalIds),unapprovedDestructiveCount:0,conflictsCount:0});
 records[packet.source.provenanceId]=report('baselineProvenance',{baselineDigest:packet.source.baselineDigest,fullSource:true,publishedSourceVerified:true});
 records[packet.source.approvalIds[0]]=report('changeApproval',{baselineDigest:packet.source.baselineDigest,candidateDigest:packet.source.candidateDigest,changeIds:['7'.repeat(64)],authorizationId:'synthetic-user-approval'});
 records[packet.privateEvidence.publisherReceiptId]=report('publisherAccess',{baselineDigest:packet.source.baselineDigest,candidateDigest:packet.source.candidateDigest,publisherReadbackVerified:true});
 records[packet.publication.authorizationId]=report('publicationAuthorization',{projectId:packet.publication.projectId,mergeAuthorized:true,publishAuthorized:true});
 records[packet.publication.liveStateId]=report('liveState',{projectId:packet.publication.projectId,liveVersion:packet.publication.knownLiveVersion,liveCommit:packet.publication.knownLiveCommit,rollbackVersion:packet.publication.rollbackVersion,verifiedAt:'2026-12-02T00:59:00Z'});
 return {packet,records,context:{now,head,lockDigest,evidenceIndexDigest:packet.privateEvidence.indexDigest,readEvidence:id=>{assert.ok(records[id]);return copy(records[id]);}}};
}
const ready=fixture();assert.deepEqual(validate(ready.packet,ready.context),{ready:true,errors:[]});
{
 const f=fixture(),access=f.records['synthetic-feature-authenticated-editor-access'];
 access.configuredEditors=2;access.authenticatedEditors=2;
 assert.equal(validate(f.packet,f.context).ready,true,'Every configured editor must be verified, including two when enabled');
 for(const patch of [{configuredEditors:0},{configuredEditors:3},{configuredEditors:1.5},{authenticatedEditors:1},{allowlistDigest:''},{unauthorizedDenied:false},{profileSelectionDoesNotGrantAccess:false},{twoEditorCapabilityVerified:false}]){
  const bad=fixture();Object.assign(bad.records['synthetic-feature-authenticated-editor-access'],{configuredEditors:2,authenticatedEditors:2},patch);
  assert.ok(validate(bad.packet,bad.context).errors.some(error=>error.code==='configured_editor_access_unverified'));
 }
 const legacy=fixture();legacy.packet.implementation.find(feature=>feature.id==='authenticated-editor-access').id='two-editor-access';
 assert.equal(validate(legacy.packet,legacy.context).ready,false,'A legacy feature assertion cannot replace scoped authentication evidence');
}
{
 const f=fixture();f.packet.implementation=f.packet.implementation.filter(feature=>feature.id!=='lunch-preferences');
 assert.ok(validate(f.packet,f.context).errors.some(error=>error.code==='requested_scope_is_incomplete'),'Dinner evidence alone cannot certify lunch preference integration');
}
for(const mutate of [
 f=>delete f.records[f.packet.source.baselineFileId],
 f=>f.records[f.packet.source.candidateFileId].trips.synthetic.days.push({modified:true}),
 f=>f.records[f.packet.implementation[0].evidenceId].implementationVerified=false,
 f=>f.records[f.packet.implementation[0].evidenceId].sourcePrepared=false,
 f=>f.packet.implementation.pop(),
 f=>f.packet.privateEvidence.indexDigest='9'.repeat(64),
 f=>f.packet.implementation[0].complete=false,
 f=>f.packet.implementation[0].sourceReady=false,
 f=>f.packet.implementation.push(copy(f.packet.implementation[0])),
 f=>f.packet.remaining.push('implement_skip_and_move'),
 f=>f.packet.blockers.push('missing_source_constraints'),
 f=>f.packet.codeSha='9'.repeat(40),
 f=>f.packet.nodeVersion='26.0.0',
 f=>f.packet.lockDigest='9'.repeat(64),
 f=>f.packet.source.readDigests[1]='9'.repeat(64),
 f=>f.packet.source.readAt[0]='2026-12-01T00:00:00Z',
 f=>f.packet.source.readAt[1]=f.packet.source.readAt[0],
 f=>f.packet.source.readAt[1]='2026-12-03T00:00:00Z',
 f=>f.packet.publication.site='https://another.invalid/',
 f=>f.packet.publication.knownLiveCommit='unverified',
 f=>f.records[f.packet.privateEvidence.publisherReceiptId].publisherReadbackVerified=false,
 f=>f.records[f.packet.publication.authorizationId].publishAuthorized=false,
 f=>f.records[f.packet.publication.liveStateId].liveVersion='v997',
 f=>f.records[f.packet.publication.liveStateId].verifiedAt='2026-12-01T00:00:00Z',
 f=>f.records[f.packet.source.provenanceId].fullSource=false,
 f=>f.records[f.packet.source.approvalIds[0]].candidateDigest='9'.repeat(64),
 f=>f.records[f.packet.source.approvalIds[0]].changeIds=[],
 f=>f.records[f.packet.checks.historicalCompatibility.evidenceId].remainingFailures=23,
 f=>f.records[f.packet.checks.sourceSchema.evidenceId].evaluatedRead=false,
 f=>f.records[f.packet.checks.sourceSchema.evidenceId].readAt[0]='2026-12-01T00:00:00Z',
 f=>f.records[f.packet.checks.preservation.evidenceId].unapprovedDestructiveCount=32,
 f=>f.records[f.packet.checks.preservation.evidenceId].conflictsCount=1,
 f=>f.records[f.packet.checks.dependencies.evidenceId].cleanInstall=false,
 f=>f.records[f.packet.checks.regression.evidenceId].failureCount=1,
 f=>f.records[f.packet.checks.ci.evidenceId].conclusion='failure',
 f=>f.context.readEvidence=()=>{throw Error('PRIVATE VALUE MUST NOT APPEAR');}
]){const f=fixture();mutate(f);const result=validate(f.packet,f.context);assert.equal(result.ready,false);assert.ok(result.errors.length);assert.ok(!JSON.stringify(result).includes('PRIVATE VALUE'));}
for(const name of checks){const f=fixture();f.packet.checks[name].status='not_run';assert.equal(validate(f.packet,f.context).ready,false);f.packet.checks[name].status='pass';f.packet.checks[name].codeSha='9'.repeat(40);assert.equal(validate(f.packet,f.context).ready,false);}
{
 const f=fixture();f.packet.implementation[0].complete=false;f.packet.source.readDigests[1]='9'.repeat(64);f.packet.checks.privacy.status='fail';f.packet.remaining.push('more_code');f.packet['PRIVATE PROPERTY NAME']='PRIVATE VALUE';
 const result=validate(f.packet,f.context);assert.ok(result.errors.length>=5,'Consolidate independent failures in one result');assert.doesNotMatch(JSON.stringify(result),/PRIVATE PROPERTY NAME|PRIVATE VALUE/);
}
{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-handover-'));
 try{
  const f=fixture(),items=[];for(const [id,report]of Object.entries(f.records)){const bytes=JSON.stringify(report);fs.writeFileSync(path.join(dir,id+'.json'),bytes);items.push({id,file:id+'.json',sha256:sha(bytes)});}
  const bytes=JSON.stringify({v:1,items}),file=path.join(dir,'index.json');fs.writeFileSync(file,bytes);
  const reader=fileReader(file,sha(bytes));f.packet.privateEvidence.indexDigest=sha(bytes);f.context.evidenceIndexDigest=sha(bytes);assert.equal(validate(f.packet,{...f.context,readEvidence:reader}).ready,true);
  fs.appendFileSync(path.join(dir,items[0].file),' ');assert.equal(validate(f.packet,{...f.context,readEvidence:reader}).ready,false,'Modified evidence blocks handover even if parsed JSON is identical');
  assert.throws(()=>fileReader(file,'9'.repeat(64)));
  const bad=copy(items);bad[0].file='../outside.json';fs.writeFileSync(file,JSON.stringify({v:1,items:bad}));assert.throws(()=>fileReader(file,sha(fs.readFileSync(file))));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}

{
 const {spawnSync}=require('node:child_process'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-handover-cli-'));
 try{
  const file=path.join(dir,'packet.json');fs.writeFileSync(file,JSON.stringify({v:2,'PRIVATE PROPERTY':'PRIVATE VALUE'}));
  const result=spawnSync(process.execPath,[path.join(__dirname,'../scripts/check-handover.cjs'),file,path.join(dir,'PRIVATE-MISSING-INDEX.json')],{encoding:'utf8'});
  assert.equal(result.status,1);assert.doesNotMatch(result.stdout+result.stderr,/PRIVATE PROPERTY|PRIVATE VALUE|PRIVATE-MISSING-INDEX/);assert.ok(JSON.parse(result.stdout).errors.length>5,'Missing index does not hide other handover failures');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
console.log('Handover gate passed synthetic regressions: unfinished work, stale/mismatched commits/dependencies/reads, historical failures, preservation losses, inaccessible private evidence, approvals, publication authority and live/rollback evidence all block; failures consolidate without private values. No actual candidate is certified by these tests.');
module.exports={fixture};
