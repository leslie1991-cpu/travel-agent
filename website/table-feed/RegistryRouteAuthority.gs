// Feed-project manual owner operation only. Never include in family/results.
var RegistryRouteAuthority_=(function(){
 const endpoint='https://go.emilie-travel.workers.dev/api/internal/registry/owner/reviewed-route';
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
 const check=(ok,code='migration_authority_invalid')=>{if(!ok)throw Error(code);};
 const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
 function owner(file){
  const props=PropertiesService.getScriptProperties();check(props.getProperty('TABLE_REGISTRY_AUTHORITY')==='d1','migration_authority_config');
  const administrator=props.getProperty('REGISTRY_OWNER_ADMINISTRATOR'),registry=props.getProperty('TABLE_REGISTRY_ID');
  check(typeof administrator==='string'&&administrator===administrator.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(administrator)&&typeof registry==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(registry),'migration_authority_config');
  const active=(Session.getActiveUser().getEmail()||'').trim().toLowerCase(),effective=(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
  check(active===administrator&&effective===administrator,'migration_administrator_required');
  check(tableReviewAuthority_(file,administrator)===administrator,'migration_administrator_required');return {props,binding:{administrator,registry}};
 }
 function commit(file,intent,expectedRevision){
  const initial=owner(file),token=initial.props.getProperty('REGISTRY_ROUTE_TOKEN');
  check(hex(token)&&token!==initial.props.getProperty('REGISTRY_SOURCE_READ_TOKEN')&&token!==initial.props.getProperty('REGISTRY_OWNER_TOKEN'),'migration_authority_config');
  function unchanged(){const after=owner(file);check(JSON.stringify(after.binding)===JSON.stringify(initial.binding)&&after.props.getProperty('REGISTRY_ROUTE_TOKEN')===token&&token!==after.props.getProperty('REGISTRY_SOURCE_READ_TOKEN')&&token!==after.props.getProperty('REGISTRY_OWNER_TOKEN'),'migration_authority_changed');}
  check(JSON.stringify(initial.binding)===JSON.stringify(intent.binding)&&revision(expectedRevision));
  const payload=JSON.stringify({v:1,expectedRevision,intent});check(Utilities.newBlob(payload).getBytes().length<=131072,'migration_authority_limit');
  let response;try{response=UrlFetchApp.fetch(endpoint,{method:'post',followRedirects:false,muteHttpExceptions:true,validateHttpsCertificates:true,contentType:'application/json',payload,headers:{Accept:'application/json',Authorization:'Bearer '+token,'Cache-Control':'no-store',Pragma:'no-cache'}});}catch{throw Error('migration_authority_unavailable');}
  unchanged();
  const raw=response.getContentText();check(typeof raw==='string'&&raw.length<=1048576&&Utilities.newBlob(raw).getBytes().length<=1048576,'migration_authority_limit');
  let value;try{value=JSON.parse(raw);}catch{throw Error('migration_authority_invalid');}
  if(response.getResponseCode()!==200)throw Error('migration_authority_unavailable');
  const headers={};for(const [key,item]of Object.entries(response.getAllHeaders())){check(typeof item==='string'&&!Object.prototype.hasOwnProperty.call(headers,key.toLowerCase()));headers[key.toLowerCase()]=item;}
  const cache=(headers['cache-control']||'').toLowerCase().split(',').map(v=>v.trim()),vary=(headers.vary||'').toLowerCase().split(',').map(v=>v.trim());
  check(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(headers['content-type']||'')&&cache.includes('private')&&cache.includes('no-store')&&!cache.includes('public')&&vary.includes('authorization')&&(headers['x-content-type-options']||'').toLowerCase()==='nosniff'&&!Object.prototype.hasOwnProperty.call(headers,'access-control-allow-origin'));
  check(exact(value,['v','ok','mode','revision','sourceDigest','receipt','replayed','route'])&&value.v===1&&value.ok===true&&value.mode==='active'&&revision(value.revision)&&hex(value.sourceDigest)&&typeof value.replayed==='boolean');
  const r=value.receipt;check(exact(r,['v','kind','attempt','requestDigest','trip','workbook','beforeManifest','afterManifest','reviewDigest','operationDigest','index'])&&r.v===1&&r.kind==='reviewed-route'&&r.attempt===intent.attempt&&r.requestDigest===intent.requestDigest&&r.trip===intent.trip&&r.workbook===intent.workbook&&r.beforeManifest===intent.beforeRoute.manifestDigest&&r.afterManifest===intent.afterRoute.manifestDigest&&r.reviewDigest===intent.evidence.reviewDigest&&hex(r.operationDigest)&&revision(r.index));
  unchanged();return value;
 }
 return {owner,commit};
})();
