// Optional owner-configured read authority. This file installs/writes nothing.
// Display profiles never authenticate a caller or grant editor permissions.
var TableRegistryAuthority_=(function(){
 const base='https://go.emilie-travel.workers.dev/api/internal/registry',limit=1048576;
 const tripKeys=['code','name','nameZh','start','end','spreadsheet','filename','key','flag','timezone','month','recordType','status','websiteState'];
 const publicKeys=tripKeys.filter(key=>key!=='spreadsheet');
 const routeKeys=['sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance'];
 const routeHeaders=['Trip slug','Source format','Manifest sheet','Table prefix','Manifest digest','Finance sheet','Finance cell','Quiz','Dinner','Lunch','Review state','Finance provider'];
 const tripHeaders=['Trip code','Name (EN)','Name (中文)','Start date','End date','Status','Website state','Spreadsheet ID','Planner filename','Slug','Flag','Time zone','Month','Record type'];
 const userHeaders=['User ID','Name','姓名','Portrait asset'],mediaHeaders=['Asset ID','URL','Alt','替代文字','Credit','Source URL'],memberHeaders=['User ID','Order','Participation'];
 const own=(v,key)=>Object.prototype.hasOwnProperty.call(v,key);
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(key=>own(v,key));
 const check=(ok,code='table_registry_invalid')=>{if(!ok)throw Error(code);};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const slug=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)&&!['images','assets','constructor','prototype','registry','pastTrips','sourceRouting','retrievedAt','updated'].includes(v);
 const text=v=>typeof v==='string'&&v.trim().length>0;
 const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
 const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const sheet=v=>typeof v==='string'&&v.length>0&&v.length<=100&&!/[\[\]*?:/\\\x00-\x1f]/.test(v);
 function enabled(){const value=PropertiesService.getScriptProperties().getProperty('TABLE_REGISTRY_AUTHORITY');check(value===null||value===undefined||value==='sheets'||value==='d1','table_registry_config');return value==='d1';}
 function config(){check(enabled(),'table_registry_disabled');const token=PropertiesService.getScriptProperties().getProperty('REGISTRY_SOURCE_READ_TOKEN');check(typeof token==='string'&&/^[a-f0-9]{64}$/.test(token),'table_registry_config');return token;}
 function https(value){
  check(typeof value==='string'&&value.length<=16384&&!/[\x00-\x20\x7f\\]/.test(value));const match=value.match(/^https:\/\/([^/?#]+)(?:[/?#].*)?$/);check(match&&!match[1].includes('@')&&/^(?:[A-Za-z0-9.-]+|\[[A-Fa-f0-9:]+\])(?::[0-9]{1,5})?$/.test(match[1]));
 }
 function record(value,full,allowDraft=false){
  const keys=full?tripKeys:publicKeys;check(exact(value,keys)&&keys.every(key=>typeof value[key]==='string')&&slug(value.key)&&[value.code,value.name,value.nameZh].every(text)&&['Past','Current','Upcoming','Unknown'].includes(value.status));
  check((allowDraft?['trip','archive','draft']:['trip','archive']).includes(value.recordType)&&Boolean(value.start)===Boolean(value.end));
  if(value.recordType==='archive'){check(!value.start&&!value.end&&!value.timezone&&(!full||!value.spreadsheet)&&text(value.filename)&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value.month)&&value.websiteState==='Planner only'&&value.status==='Past');}
  else{check(text(value.timezone)&&value.websiteState==='Sheet linked'&&(!full||/^[A-Za-z0-9_-]{1,100}$/.test(value.spreadsheet)));try{new Intl.DateTimeFormat('en',{timeZone:value.timezone});}catch{throw Error('table_registry_invalid');}}
  if(value.start)check(date(value.start)&&date(value.end)&&value.end>=value.start);
  return value;
 }
 function route(value,trip){
  check(exact(value,routeKeys)&&value.sourceFormat==='normalized-entity-tables-v1'&&value.workbook===trip.spreadsheet&&typeof value.registry==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value.registry)&&typeof value.manifestDigest==='string'&&/^[a-f0-9]{64}$/.test(value.manifestDigest)&&sheet(value.manifestSheet)&&typeof value.tablePrefix==='string'&&value.tablePrefix.length<=50&&!/[\[\]*?:/\\\x00-\x1f]/.test(value.tablePrefix));
  if(value.finance!==null){const f=value.finance;check(exact(f,['sheet','cell',...(own(f||{},'provider')?['provider']:[])])&&sheet(f.sheet)&&typeof f.cell==='string'&&/^[A-Z]{1,3}[1-9]\d*$/.test(f.cell)&&(!own(f,'provider')||f.provider==='prism'));}
 }
 function rows(value,header,max){check(Array.isArray(value)&&value.length>=1&&value.length<=max+1&&same(value[0],header)&&value.slice(1).every(row=>Array.isArray(row)&&row.length===header.length));return value.slice(1);}
 function tripPacket(value,trip,draft=false){
  check(exact(value,['v','ok','mode','revision','trip','record',...(draft?[]:['route']),'participants','sharedProfiles'])&&value.trip===trip);record(value.record,true,draft);check(value.record.key===trip&&value.record.recordType===(draft?'draft':'trip'));if(!draft)route(value.route,value.record);
  check(exact(value.sharedProfiles,['Users','Profile media']));const users=rows(value.sharedProfiles.Users,userHeaders,200),media=rows(value.sharedProfiles['Profile media'],mediaHeaders,200),members=rows(value.participants,memberHeaders,200),ids=new Set(),assets=new Set(),portraits=new Set();
  check(users.length>0&&users.length===members.length);
  for(const row of media){check(row.every(cell=>typeof cell==='string')&&slug(row[0])&&!assets.has(row[0])&&[row[2],row[3],row[4]].every(text));https(row[1]);https(row[5]);assets.add(row[0]);}
  let previous=0;
  members.forEach((member,i)=>{const user=users[i];check(user.every(cell=>typeof cell==='string')&&slug(user[0])&&!ids.has(user[0])&&[user[1],user[2]].every(text)&&(user[3]===''||assets.has(user[3]))&&member[0]===user[0]&&Number.isSafeInteger(member[1])&&member[1]>previous&&['planned','attended','unconfirmed'].includes(member[2]));ids.add(user[0]);previous=member[1];if(user[3])portraits.add(user[3]);});
  check(assets.size===portraits.size&&Array.from(assets).every(id=>portraits.has(id)));return value;
 }
 function metadataPacket(value){
  check(exact(value,['v','ok','mode','revision','source','trips','routes'])&&value.v===1&&value.ok===true&&value.mode==='active'&&revision(value.revision));
  check(exact(value.source,['registryId'])&&typeof value.source.registryId==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value.source.registryId));
  check(Array.isArray(value.trips)&&value.trips.length<=500&&Array.isArray(value.routes)&&value.routes.length<=500);
  const trips=new Map(),codes=new Set(),books=new Set(),seen=new Set();
  for(const trip of value.trips){record(trip,true,true);check(!trips.has(trip.key)&&!codes.has(trip.code)&&(!trip.spreadsheet||!books.has(trip.spreadsheet)));trips.set(trip.key,trip);codes.add(trip.code);if(trip.spreadsheet)books.add(trip.spreadsheet);}
  for(const item of value.routes){
   check(exact(item,[...routeKeys,'trip','quiz','dinner','lunch','reviewState']));const trip=trips.get(item.trip);
   check(trip&&trip.recordType==='trip'&&!seen.has(item.trip)&&item.registry===value.source.registryId&&['Prepared','Reviewed','Paused'].includes(item.reviewState)&&['quiz','dinner','lunch'].every(key=>['Enabled','Disabled'].includes(item[key])));
   route(Object.fromEntries(routeKeys.map(key=>[key,item[key]])),trip);seen.add(item.trip);
  }
  return value;
 }
 const tripRow=value=>[value.code,value.name,value.nameZh,value.start,value.end,value.status,value.websiteState,value.spreadsheet,value.filename,value.key,value.flag,value.timezone,value.month,value.recordType];
 function metadataTripsRows(value){metadataPacket(value);return [tripHeaders.slice(),...value.trips.map(tripRow)];}
 function metadataRoutesRows(value){metadataPacket(value);return [routeHeaders.slice(),...value.routes.map(item=>[item.trip,item.sourceFormat,item.manifestSheet,item.tablePrefix,item.manifestDigest,item.finance===null?'':item.finance.sheet,item.finance===null?'':item.finance.cell,item.quiz,item.dinner,item.lunch,item.reviewState,item.finance===null?'':item.finance.provider||''])];}
 function responseHeaders(response){
  const source=response.getAllHeaders(),headers={};check(source&&typeof source==='object'&&!Array.isArray(source));
  Object.keys(source).forEach(key=>{const name=key.toLowerCase();check(!own(headers,name)&&typeof source[key]==='string');headers[name]=source[key];});
  check(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(headers['content-type']||''));
  const cache=(headers['cache-control']||'').toLowerCase().split(',').map(part=>part.trim()),vary=(headers.vary||'').toLowerCase().split(',').map(part=>part.trim());
  check(cache.includes('private')&&cache.includes('no-store')&&!cache.includes('public')&&vary.includes('authorization')&&(headers['x-content-type-options']||'').toLowerCase()==='nosniff'&&!own(headers,'access-control-allow-origin'));
 }
 const errors={registry_source_not_configured:[503,'not_configured'],registry_source_access_denied:[403,'access_denied'],registry_source_method:[405,'method'],registry_source_invalid:[400,'invalid'],registry_source_missing:[404,'missing'],registry_source_limit:[413,'limit'],registry_stale_read:[409,'stale'],registry_paused:[503,'paused'],registry_not_active:[503,'not_active'],registry_route_not_reviewed:[409,'route_not_reviewed'],registry_service_disabled:[404,'service_disabled'],registry_source_unavailable:[503,'unavailable']};
 function get(path,expectedRevision,validate){
  check(expectedRevision===undefined||revision(expectedRevision));const token=config();let response;
  try{response=UrlFetchApp.fetch(base+path,{method:'get',followRedirects:false,muteHttpExceptions:true,validateHttpsCertificates:true,headers:{Accept:'application/json',Authorization:'Bearer '+token,'Cache-Control':'no-store',Pragma:'no-cache'}});}catch{throw Error('table_registry_unavailable');}
  const status=response.getResponseCode();check(Number.isSafeInteger(status)&&status>=100&&status<=599);let raw;try{raw=response.getContentText();}catch{throw Error('table_registry_unavailable');}
  check(typeof raw==='string'&&raw.length<=limit&&Utilities.newBlob(raw).getBytes().length<=limit,'table_registry_limit');let value;try{value=JSON.parse(raw);}catch{if(status!==200)throw Error('table_registry_http_'+status);throw Error('table_registry_invalid');}
  if(status!==200){if(exact(value,['v','ok','error'])&&value.v===1&&value.ok===false&&typeof value.error==='string'&&own(errors,value.error)&&errors[value.error][0]===status)throw Error('table_registry_'+errors[value.error][1]);throw Error('table_registry_http_'+status);}
  responseHeaders(response);check(value&&value.v===1&&value.ok===true&&value.mode==='active'&&revision(value.revision));if(expectedRevision!==undefined)check(value.revision===expectedRevision,'table_registry_stale');validate(value);check(config()===token,'table_registry_config');return value;
 }
 function safe(operation){try{return operation();}catch(error){const message=error&&error.message;throw Error(typeof message==='string'&&/^table_registry_(?:config|disabled|invalid|limit|unavailable|stale|access_denied|not_configured|method|missing|paused|not_active|route_not_reviewed|service_disabled|http_[1-5][0-9]{2})$/.test(message)?message:'table_registry_invalid');}}
 return {
  enabled:()=>safe(enabled),
  metadata:expectedRevision=>safe(()=>get('/metadata',expectedRevision,metadataPacket)),
  metadataTripsRows:value=>safe(()=>metadataTripsRows(value)),
  metadataRoutesRows:value=>safe(()=>metadataRoutesRows(value)),
  catalog:expectedRevision=>safe(()=>get('/catalog',expectedRevision,value=>{check(exact(value,['v','ok','mode','revision','trips'])&&Array.isArray(value.trips)&&value.trips.length<=500);const seen=new Set(),codes=new Set();value.trips.forEach(trip=>{record(trip,false);check(!seen.has(trip.key)&&!codes.has(trip.code));seen.add(trip.key);codes.add(trip.code);});})),
  trip:(trip,kind,expectedRevision)=>safe(()=>{kind=kind===undefined?'website':kind;check(slug(trip)&&['website','quiz','dinner','lunch'].includes(kind));return get('/trips/'+trip+'/'+kind,expectedRevision,value=>tripPacket(value,trip));}),
  draft:(trip,expectedRevision)=>safe(()=>{check(slug(trip));return get('/drafts/'+trip,expectedRevision,value=>tripPacket(value,trip,true));}),
  draftRows:value=>safe(()=>{record(value,true,true);check(value.recordType==='draft');return [tripHeaders.slice(),tripRow(value)];}),
  tripsRows:value=>safe(()=>{record(value,true);return [tripHeaders.slice(),tripRow(value)];})
 };
})();
function tableRegistryAuthorityEnabled_(){return TableRegistryAuthority_.enabled();}
function tableRegistryAuthorityCatalog_(expectedRevision){return TableRegistryAuthority_.catalog(expectedRevision);}
function tableRegistryAuthorityTrip_(trip,kind,expectedRevision){return TableRegistryAuthority_.trip(trip,kind,expectedRevision);}
function tableRegistryAuthorityDraft_(trip,expectedRevision){return TableRegistryAuthority_.draft(trip,expectedRevision);}
function tableRegistryAuthorityDraftRows_(record){return TableRegistryAuthority_.draftRows(record);}
function tableRegistryAuthorityTripsRows_(record){return TableRegistryAuthority_.tripsRows(record);}

function tableRegistryAuthorityMetadata_(expectedRevision){return TableRegistryAuthority_.metadata(expectedRevision);}
function tableRegistryAuthorityMetadataTripsRows_(metadata){return TableRegistryAuthority_.metadataTripsRows(metadata);}
function tableRegistryAuthorityMetadataRoutesRows_(metadata){return TableRegistryAuthority_.metadataRoutesRows(metadata);}
