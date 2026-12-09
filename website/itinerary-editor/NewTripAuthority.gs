// Authenticated owner package only. Never bundle into family/feed/result apps.
// The existing newTripAdmin_ identity check runs on both sides of every RPC.
var NewTripAuthority_=(function(){
 const base='https://go.emilie-travel.workers.dev/api/internal/registry/owner/',limit=1048576;
 const tripKeys=['code','name','nameZh','start','end','spreadsheet','filename','key','flag','timezone','month','recordType','status','websiteState'];
 const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()===keys.slice().sort().join();
 const check=(ok,code='new_trip_authority_invalid')=>{if(!ok)throw Error(code);};
 const revision=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
 const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
 function enabled(){const value=PropertiesService.getScriptProperties().getProperty('TABLE_REGISTRY_AUTHORITY');check(value===null||value===undefined||value==='sheets'||value==='d1','new_trip_authority_config');return value==='d1';}
 function config(){
  check(enabled(),'new_trip_authority_config');const auth=newTripAdmin_(),token=auth.props.getProperty('REGISTRY_OWNER_TOKEN');
  check(typeof token==='string'&&/^[a-f0-9]{64}$/.test(token),'new_trip_authority_config');return {auth,token};
 }
 function unchanged(initial){const after=config();check(after.token===initial.token&&JSON.stringify(after.auth.binding)===JSON.stringify(initial.auth.binding),'new_trip_binding_changed');}
 function rpc(path,method,payload,validate){
  const initial=config(),options={method,followRedirects:false,muteHttpExceptions:true,validateHttpsCertificates:true,headers:{Accept:'application/json',Authorization:'Bearer '+initial.token,'Cache-Control':'no-store',Pragma:'no-cache'}};
  if(payload!==undefined){options.contentType='application/json';options.payload=JSON.stringify(payload);check(Utilities.newBlob(options.payload).getBytes().length<=131072,'new_trip_authority_limit');}
  let response;try{response=UrlFetchApp.fetch(base+path,options);}catch{throw Error('new_trip_authority_unavailable');}
  const code=response.getResponseCode(),raw=response.getContentText();check(typeof raw==='string'&&raw.length<=limit&&Utilities.newBlob(raw).getBytes().length<=limit,'new_trip_authority_limit');
  let value;try{value=JSON.parse(raw);}catch{throw Error('new_trip_authority_invalid');}
  unchanged(initial);
  if(code!==200){const errors={registry_owner_not_configured:[503,'config'],registry_owner_denied:[403,'denied'],registry_owner_method:[405,'invalid'],registry_owner_invalid:[400,'invalid'],registry_owner_limit:[413,'limit'],registry_owner_stale:[409,'stale'],registry_owner_conflict:[409,'conflict'],registry_owner_inactive:[503,'inactive'],registry_owner_unavailable:[503,'unavailable']};check(exact(value,['v','ok','error'])&&value.v===1&&value.ok===false&&Object.prototype.hasOwnProperty.call(errors,value.error)&&errors[value.error][0]===code);throw Error('new_trip_authority_'+errors[value.error][1]);}
  const headers={};for(const [key,item]of Object.entries(response.getAllHeaders())){const name=key.toLowerCase();check(!Object.prototype.hasOwnProperty.call(headers,name)&&typeof item==='string');headers[name]=item;}
  const cache=(headers['cache-control']||'').toLowerCase().split(',').map(item=>item.trim()),vary=(headers.vary||'').toLowerCase().split(',').map(item=>item.trim());
  check(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(headers['content-type']||'')&&cache.includes('private')&&cache.includes('no-store')&&!cache.includes('public')&&vary.includes('authorization')&&(headers['x-content-type-options']||'').toLowerCase()==='nosniff'&&!Object.prototype.hasOwnProperty.call(headers,'access-control-allow-origin'));
  check(value?.v===1&&value.ok===true&&value.mode==='active'&&revision(value.revision));validate(value,initial.auth.binding);unchanged(initial);return value;
 }
 function context(expectedRevision){
  check(expectedRevision===undefined||revision(expectedRevision));
  const packet=rpc('new-trip-context','get',undefined,(value,binding)=>{
   check(exact(value,['v','ok','mode','revision','registry','trips','users','media'])&&value.registry===binding.registry&&Array.isArray(value.trips)&&value.trips.length<=5000&&Array.isArray(value.users)&&value.users.length<=5000&&Array.isArray(value.media)&&value.media.length<=5000);
   if(expectedRevision!==undefined)check(value.revision===expectedRevision,'new_trip_authority_stale');
   const rows=[NewTripWorkbook.canonicalRegistryHeaders,...value.trips.map(trip=>{check(exact(trip,tripKeys));return [trip.code,trip.name,trip.nameZh,trip.start,trip.end,trip.status,trip.websiteState,trip.spreadsheet,trip.filename,trip.key,trip.flag,trip.timezone,trip.month,trip.recordType];})];
   NewTripWorkbook.validateCanonicalRegistry(rows);
   for(const user of value.users)check(exact(user,['id','name','nameZh','portrait'])&&Object.values(user).every(item=>typeof item==='string'));
   for(const image of value.media)check(exact(image,['id','url','alt','altZh','credit','sourceUrl'])&&Object.values(image).every(item=>typeof item==='string'));
  });
  return {authority:'d1',revision:packet.revision,records:packet.trips,shared:{Users:[['User ID','Name','姓名','Portrait asset'],...packet.users.map(user=>[user.id,user.name,user.nameZh,user.portrait])],'Profile media':[['Asset ID','URL','Alt','替代文字','Credit','Source URL'],...packet.media.map(image=>[image.id,image.url,image.alt,image.altZh,image.credit,image.sourceUrl])]}};
 }
 function draft(intent,expectedRevision){
  check(revision(expectedRevision));
  return rpc('new-trip-draft','post',{v:1,expectedRevision,intent},value=>{
   check(exact(value,['v','ok','mode','revision','sourceDigest','receipt','replayed'])&&hex(value.sourceDigest)&&typeof value.replayed==='boolean');
   const r=value.receipt;check(exact(r,['v','kind','attempt','requestDigest','trip','workbook','templateDigest','operationDigest','index'])&&r.v===1&&r.kind==='new-trip-draft'&&r.attempt===intent.attempt&&r.requestDigest===intent.requestDigest&&r.trip===intent.spec.slug&&r.workbook===intent.workbook&&r.templateDigest===intent.templateDigest&&hex(r.operationDigest)&&revision(r.index));
  });
 }
 return {enabled,context,draft};
})();
