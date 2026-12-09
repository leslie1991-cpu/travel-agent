// Explicit read-only visibility for blank drafts. No registration/result writes.
function tablePublicDrafts_(){
 const raw=PropertiesService.getScriptProperties().getProperty('TABLE_PUBLIC_DRAFTS');
 return TableFeed.draftAllowlist(raw==null?[]:JSON.parse(raw));
}
function tableDraftRegistry_(){
 const props=PropertiesService.getScriptProperties(),configs=JSON.parse(props.getProperty('TABLE_TRIPS')||'{}');
 const ids=[...new Set(Object.values(configs).map(config=>config?.registry))];
 const registry=props.getProperty('TABLE_REGISTRY_ID')||(ids.length===1?ids[0]:null);
 if(typeof registry!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(registry)||ids.some(id=>id!==registry))throw Error('not_configured');
 return registry;
}
function tableDraftRead_(trip,allowed){
 if(!allowed.includes(trip))throw Error('invalid_request');
 const mode=PropertiesService.getScriptProperties().getProperty('TABLE_REGISTRY_AUTHORITY');
 if(mode!==null&&mode!==undefined&&mode!=='sheets'&&mode!=='d1')throw Error('table_registry_config');
 if(mode==='d1'&&(typeof tableRegistryAuthorityDraft_!=='function'||typeof tableRegistryAuthorityDraftRows_!=='function'))throw Error('table_registry_config');
 const authority=mode==='d1'?tableRegistryAuthorityDraft_(trip):null;
 const registry=authority?null:tableDraftRegistry_(),shared=authority?Object.assign({Trips:tableRegistryAuthorityDraftRows_(authority.record)},authority.sharedProfiles):tableBatch_(registry,['Trips','Users','Profile media']);
 if(!authority){const entries=TableFeed.draftCatalog(shared.Trips,{allowed,now:Date.now()});if(!entries.some(entry=>entry.key===trip))throw Error('invalid_request');}
 const row=shared.Trips.slice(1).find(row=>row[9]===trip&&row[13]==='draft');
 if(!row||typeof row[7]!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(row[7]))throw Error('not_ready');
 const names=['Start','Trip','Days','Plan','Journeys','Flights','Passengers','Stays','Attractions','Reading','Food choices','Quiz','Bookings','Planning','Media'];
 const sheets=tableBatch_(row[7],names);
 const changedAt=new Date(Math.max(DriveApp.getFileById(row[7]).getLastUpdated().getTime(),authority?0:DriveApp.getFileById(registry).getLastUpdated().getTime())).toISOString();
 if(authority){const latest=tableRegistryAuthorityDraft_(trip,authority.revision);if(TableFeed.digest(latest)!==TableFeed.digest(authority))throw Error('table_registry_stale');}
 if((PropertiesService.getScriptProperties().getProperty('TABLE_REGISTRY_AUTHORITY')||'sheets')!==(mode||'sheets'))throw Error('table_registry_config');
 const retrievedAt=new Date().toISOString(),endpoint=ScriptApp.getService().getUrl();
 return TableFeed.draftCompile({trip,registry:shared.Trips,sharedProfiles:{Users:shared.Users,'Profile media':shared['Profile media']},sheets,retrievedAt},{allowed,endpoint,changedAt,...(authority?{registryAuthority:authority}:{})});
}
function tablePublicDraft_(event){
 const p=event?.parameter,all=event?.parameters;
 if(!p||p.v!=='1'||Object.keys(p).some(key=>!['v','trip','revision'].includes(key))||typeof p.trip!=='string'||p.revision!==undefined&&!/^[a-f0-9]{64}$/.test(p.revision)||all&&(Object.keys(all).sort().join()!==Object.keys(p).sort().join()||Object.keys(all).some(key=>!Array.isArray(all[key])||all[key].length!==1||all[key][0]!==p[key])))throw Error('invalid_request');
 const allowed=tablePublicDrafts_();if(!allowed.includes(p.trip))throw Error('invalid_request');
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('busy');
 try{
  const first=tableDraftRead_(p.trip,allowed),second=tableDraftRead_(p.trip,allowed);
  if(first.revision!==second.revision||JSON.stringify(first.entry)!==JSON.stringify(second.entry)||JSON.stringify(allowed)!==JSON.stringify(tablePublicDrafts_()))throw Error('source_changed');
  return ContentService.createTextOutput(JSON.stringify(TableFeed.draftResponse(second,p.revision))).setMimeType(ContentService.MimeType.JSON);
 }finally{lock.releaseLock();}
}
