// Read-only publisher handover gate. Validates evidence records; it never
// manufactures them, approves content changes, merges or deploys anything.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {digest}=require('./itinerary-diff.cjs');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const checks=['dependencies','regression','ci','historicalCompatibility','sourceSchema','privacy','preservation'];
const requiredFeatures=['quiz-saves','dinner-preferences','lunch-preferences','automatic-trip-refresh','authenticated-editor-access','same-day-rescheduling','group-skip-restore','cross-day-stop-moves','six-quiz-themes'];
const allowedRemaining=new Set(['google_activation','candidate_browser_qa','merge','post_merge_checks','publication','live_verification']);
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const commit=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const opaque=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{2,79}$/.test(value)&&!/(?:placeholder|example|todo|tbc)/.test(value);
const utc=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)&&Number.isFinite(Date.parse(value));
function validate(packet,{head,lockDigest,readEvidence,evidenceIndexDigest,now=Date.now(),maxAgeMinutes=30}={}){
 const errors=[];
 const fail=(where,code)=>errors.push({path:where,code});
 const exact=(value,keys,where)=>{
  if(!value||typeof value!=='object'||Array.isArray(value)){fail(where,'expected_object');return false;}
  for(const key of keys)if(!Object.hasOwn(value,key))fail(where+'.'+key,'missing_field');
  // Do not print unknown property names: they may themselves contain private data.
  if(Object.keys(value).some(key=>!keys.includes(key)))fail(where,'unexpected_fields');
  return true;
 };
 if(!exact(packet,['v','id','repo','pr','codeSha','nodeVersion','lockDigest','implementation','checks','source','privateEvidence','publication','remaining','blockers'],'packet'))return {ready:false,errors};
 if(packet.v!==2)fail('packet.v','unsupported_version');
 if(!opaque(packet.id))fail('packet.id','invalid_packet_id');
 if(packet.repo!=='leslie1991-cpu/travel-agent')fail('packet.repo','wrong_repository');
 if(!Number.isSafeInteger(packet.pr)||packet.pr<=0)fail('packet.pr','invalid_pr');
 if(!commit(packet.codeSha)||!commit(head)||packet.codeSha!==head)fail('packet.codeSha','candidate_head_mismatch');
 if(typeof packet.nodeVersion!=='string'||!/^24\.\d+\.\d+$/.test(packet.nodeVersion))fail('packet.nodeVersion','node_24_required');
 if(!hash(packet.lockDigest)||!hash(lockDigest)||packet.lockDigest!==lockDigest)fail('packet.lockDigest','dependency_lock_mismatch');
 if(!Array.isArray(packet.implementation)||!packet.implementation.length)fail('packet.implementation','missing_feature_scope');
 else{
  const ids=new Set();
  for(const [i,feature]of packet.implementation.entries()){
   const at='packet.implementation['+i+']';if(!exact(feature,['id','complete','sourceReady','evidenceId'],at))continue;
   if(!opaque(feature.id)||!requiredFeatures.includes(feature.id)||ids.has(feature.id))fail(at+'.id','invalid_or_duplicate_feature');ids.add(feature.id);
   if(feature.complete!==true)fail(at+'.complete','unfinished_implementation');
   if(feature.sourceReady!==true)fail(at+'.sourceReady','source_not_prepared');
  }
  if(requiredFeatures.some(id=>!ids.has(id)))fail('packet.implementation','requested_scope_is_incomplete');
 }
 const source=packet.source;
 if(exact(source,['candidateDigest','baselineDigest','candidateFileId','baselineFileId','readDigests','readAt','provenanceId','approvalIds'],'packet.source')){
  for(const field of ['candidateDigest','baselineDigest'])if(!hash(source[field]))fail('packet.source.'+field,'invalid_digest');
  if(!Array.isArray(source.readDigests)||source.readDigests.length!==2||!source.readDigests.every(value=>hash(value)&&value===source.candidateDigest))fail('packet.source.readDigests','fresh_reads_do_not_match');
  if(!Array.isArray(source.readAt)||source.readAt.length!==2||!source.readAt.every(value=>utc(value)&&Date.parse(value)<=now&&now-Date.parse(value)<=maxAgeMinutes*60000)||Date.parse(source.readAt?.[0])>=Date.parse(source.readAt?.[1]))fail('packet.source.readAt','fresh_independent_reads_required');
  if(!opaque(source.provenanceId))fail('packet.source.provenanceId','provenance_missing');
  if(!Array.isArray(source.approvalIds)||!source.approvalIds.every(opaque)||new Set(source.approvalIds).size!==source.approvalIds.length)fail('packet.source.approvalIds','invalid_approval_references');
 }
 const evidence=(id,type,where)=>{
  if(!opaque(id)||typeof readEvidence!=='function'){fail(where,'evidence_unavailable');return null;}
  let report;try{report=readEvidence(id);}catch(_){fail(where,'evidence_unreadable_or_digest_mismatch');return null;}
  if(!report||report.v!==1||report.type!==type||report.status!=='pass'||report.packetId!==packet.id||report.codeSha!==packet.codeSha){fail(where,'evidence_not_bound_to_candidate');return null;}
  return report;
 };
 for(const field of ['candidate','baseline']){
  const at='packet.source.'+field+'FileId',id=source?.[field+'FileId'];
  let data;try{if(!opaque(id)||typeof readEvidence!=='function')throw Error();data=readEvidence(id);}catch(_){fail(at,'full_source_evidence_unreadable');continue;}
  if(!data||!data.trips||typeof data.trips!=='object'||Array.isArray(data.trips)||!Object.keys(data.trips).length||digest(data)!==source?.[field+'Digest'])fail(at,'full_source_evidence_digest_mismatch');
 }
 for(const [i,feature]of (Array.isArray(packet.implementation)?packet.implementation:[]).entries()){
  const at='packet.implementation['+i+']',report=evidence(feature?.evidenceId,'featureReadiness',at+'.evidenceId');
  if(report&&(report.featureId!==feature.id||report.implementationVerified!==true||report.sourcePrepared!==true||report.candidateDigest!==source?.candidateDigest))fail(at,'feature_readiness_evidence_missing');
  if(report&&feature.id==='authenticated-editor-access'&&(
   !Number.isSafeInteger(report.configuredEditors)||report.configuredEditors<1||report.configuredEditors>2||
   report.authenticatedEditors!==report.configuredEditors||!hash(report.allowlistDigest)||
   report.unauthorizedDenied!==true||report.profileSelectionDoesNotGrantAccess!==true||report.twoEditorCapabilityVerified!==true
  ))fail(at,'configured_editor_access_unverified');
 }
 if(exact(packet.checks,checks,'packet.checks'))for(const name of checks){
  const item=packet.checks[name],at='packet.checks.'+name;
  if(!exact(item,['status','codeSha','evidenceId'],at))continue;
  if(item.status!=='pass')fail(at+'.status','required_check_not_passed');
  if(item.codeSha!==packet.codeSha)fail(at+'.codeSha','check_is_for_another_commit');
  const report=evidence(item.evidenceId,name,at+'.evidenceId');
  if(report&&name==='dependencies'&&(report.nodeVersion!==packet.nodeVersion||report.lockDigest!==packet.lockDigest||report.cleanInstall!==true))fail(at,'dependency_evidence_mismatch');
  if(report&&name==='regression'&&(report.nodeVersion!==packet.nodeVersion||report.failureCount!==0))fail(at,'regression_evidence_invalid');
  if(report&&name==='historicalCompatibility'&&(report.remainingFailures!==0||report.baselineDigest!==source?.baselineDigest))fail(at,'historical_compatibility_unresolved');
  if(report&&name==='sourceSchema'&&(report.evaluatedRead!==true||JSON.stringify(report.readDigests)!==JSON.stringify(source?.readDigests)||JSON.stringify(report.readAt)!==JSON.stringify(source?.readAt)))fail(at,'evaluated_fresh_source_evidence_required');
  if(report&&name==='ci'&&(!Number.isSafeInteger(report.runId)||report.runId<=0||report.conclusion!=='success'||report.repo!==packet.repo))fail(at,'ci_evidence_invalid');
  if(report&&['sourceSchema','privacy','preservation'].includes(name)&&report.candidateDigest!==source?.candidateDigest)fail(at,'check_source_digest_mismatch');
  if(report&&name==='preservation'&&(report.unapprovedDestructiveCount!==0||report.conflictsCount!==0||report.baselineDigest!==source?.baselineDigest||JSON.stringify(report.approvalIds)!==JSON.stringify(source?.approvalIds)))fail(at,'preservation_scope_mismatch');
 }
 const provenance=evidence(source?.provenanceId,'baselineProvenance','packet.source.provenanceId');
 if(provenance&&(provenance.baselineDigest!==source?.baselineDigest||provenance.fullSource!==true||provenance.publishedSourceVerified!==true))fail('packet.source.provenanceId','baseline_provenance_mismatch');
 for(const [i,id]of (Array.isArray(source?.approvalIds)?source.approvalIds:[]).entries()){
  const report=evidence(id,'changeApproval','packet.source.approvalIds['+i+']');
  if(report&&(report.baselineDigest!==source.baselineDigest||report.candidateDigest!==source.candidateDigest||!Array.isArray(report.changeIds)||!report.changeIds.length||!report.changeIds.every(hash)||!opaque(report.authorizationId)))fail('packet.source.approvalIds['+i+']','approval_not_scoped_to_changes');
 }
 if(exact(packet.privateEvidence,['indexDigest','publisherReceiptId'],'packet.privateEvidence')){
  if(!hash(packet.privateEvidence.indexDigest)||packet.privateEvidence.indexDigest!==evidenceIndexDigest)fail('packet.privateEvidence.indexDigest','invalid_digest');
  const receipt=evidence(packet.privateEvidence.publisherReceiptId,'publisherAccess','packet.privateEvidence.publisherReceiptId');
  if(receipt&&(receipt.baselineDigest!==source?.baselineDigest||receipt.candidateDigest!==source?.candidateDigest||receipt.publisherReadbackVerified!==true))fail('packet.privateEvidence.publisherReceiptId','publisher_access_unverified');
 }
 if(exact(packet.publication,['projectId','site','knownLiveVersion','knownLiveCommit','rollbackVersion','authorizationId','liveStateId'],'packet.publication')){
  const p=packet.publication;
  if(p.projectId!=='appgprj_6b0bcbe570c08191a5a73132f58478d5'||p.site!=='https://leslie-emily-travel.wildalto8.chatgpt.site/')fail('packet.publication','wrong_publication_target');
  if(typeof p.knownLiveVersion!=='string'||!/^v\d+$/.test(p.knownLiveVersion)||typeof p.rollbackVersion!=='string'||!/^v\d+$/.test(p.rollbackVersion)||!commit(p.knownLiveCommit))fail('packet.publication','live_state_or_rollback_unverified');
  const live=evidence(p.liveStateId,'liveState','packet.publication.liveStateId');
  if(live&&(live.projectId!==p.projectId||live.liveVersion!==p.knownLiveVersion||live.liveCommit!==p.knownLiveCommit||live.rollbackVersion!==p.rollbackVersion||!utc(live.verifiedAt)||Date.parse(live.verifiedAt)>now||now-Date.parse(live.verifiedAt)>maxAgeMinutes*60000))fail('packet.publication.liveStateId','live_state_evidence_mismatch_or_stale');
  const report=evidence(p.authorizationId,'publicationAuthorization','packet.publication.authorizationId');
  if(report&&(report.projectId!==p.projectId||report.mergeAuthorized!==true||report.publishAuthorized!==true))fail('packet.publication.authorizationId','publication_not_authorized');
 }
 if(!Array.isArray(packet.remaining)||new Set(packet.remaining).size!==packet.remaining.length||!packet.remaining.every(value=>allowedRemaining.has(value)))fail('packet.remaining','unfinished_developer_work_in_handover');
 if(!Array.isArray(packet.blockers)||packet.blockers.length)fail('packet.blockers','unresolved_blockers');
 return {ready:errors.length===0,errors};
}
function fileReader(indexPath,indexDigest){
 const bytes=fs.readFileSync(indexPath);if(sha(bytes)!==indexDigest)throw Error('Evidence index digest mismatch');
 const index=JSON.parse(bytes),root=fs.realpathSync(path.dirname(indexPath));
 if(!index||Object.keys(index).sort().join(',')!=='items,v'||index.v!==1||!Array.isArray(index.items)||!index.items.length||index.items.length>1000)throw Error('Invalid evidence index');
 const entries=new Map();
 for(const item of index.items){
  if(!item||Object.keys(item).sort().join(',')!=='file,id,sha256'||!opaque(item.id)||!hash(item.sha256)||typeof item.file!=='string'||!/^[-a-zA-Z0-9_.]+\.json$/.test(item.file)||entries.has(item.id))throw Error('Invalid evidence entry');
  entries.set(item.id,item);
 }
 return id=>{
  const item=entries.get(id);if(!item)throw Error('Missing evidence');
  const file=fs.realpathSync(path.join(root,item.file));if(path.dirname(file)!==root||fs.statSync(file).size>64*1024*1024)throw Error('Invalid evidence path or size');
  const data=fs.readFileSync(file);if(sha(data)!==item.sha256)throw Error('Evidence digest mismatch');return JSON.parse(data);
 };
}
function main(args){
 const {execFileSync}=require('node:child_process');
 if(args.length!==2)throw Error('Usage: node website/scripts/check-handover.cjs /private/packet.json /private/evidence/index.json');
 const packet=JSON.parse(fs.readFileSync(args[0],'utf8'));
 const head=execFileSync('git',['rev-parse','HEAD'],{cwd:path.resolve(__dirname,'../..'),encoding:'utf8'}).trim();
 const lockDigest=sha(fs.readFileSync(path.resolve(__dirname,'../itinerary-editor/package-lock.json')));
 let reader,evidenceIndexDigest,indexError=false;
 try{reader=fileReader(args[1],packet?.privateEvidence?.indexDigest);evidenceIndexDigest=sha(fs.readFileSync(args[1]));}
 catch(_){indexError=true;reader=()=>{throw Error('Evidence unavailable');};}
 const result=validate(packet,{head,lockDigest,readEvidence:reader,evidenceIndexDigest});
 if(indexError){result.ready=false;result.errors.push({path:'packet.privateEvidence',code:'evidence_index_unreadable_or_digest_mismatch'});}
 return result;
}
if(require.main===module){try{const result=main(process.argv.slice(2));console.log(JSON.stringify(result,null,2));if(!result.ready)process.exitCode=1;}catch(_){console.error('Handover blocked: invalid input or unavailable local evidence. No private values printed.');process.exitCode=1;}}
module.exports={validate,fileReader,sha,checks,requiredFeatures};
