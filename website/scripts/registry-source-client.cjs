// Owner/build-only D1 Registry transport. Secret stays in the request header;
// snapshots contain only validated source projections, never authentication.
const assert=require('node:assert/strict');
const registry=require('./registry-trips.cjs'),profiles=require('./registry-users.cjs');
const origin='https://go.emilie-travel.workers.dev',base=origin+'/api/internal/registry/';
const fields=['code','name','nameZh','start','end','spreadsheet','filename','key','flag','timezone','month','recordType','status','websiteState'];
const publicFields=fields.filter(key=>key!=='spreadsheet');
const exact=(v,keys)=>assert.ok(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join(),'Invalid D1 Registry fields');
const revision=value=>assert.ok(Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER,'Invalid D1 Registry revision');
function envelope(value,keys,expected){
 exact(value,['v','ok','mode','revision',...keys]);assert.ok(value.v===1&&value.ok===true&&value.mode==='active','D1 Registry unavailable');revision(value.revision);if(expected!==undefined)assert.equal(value.revision,expected,'D1 Registry changed during source read');
}
function catalog(value){
 envelope(value,['trips']);assert.ok(Array.isArray(value.trips)&&value.trips.length>0&&value.trips.length<=500,'Invalid D1 Registry catalog');
 for(const record of value.trips){exact(record,publicFields);assert.ok(publicFields.every(key=>typeof record[key]==='string')&&['trip','archive'].includes(record.recordType),'Invalid D1 Registry trip');}
 return value;
}
function validateTripPacket(value,{trip,entry,expectedRevision,registryId}={}){
 const expected=expectedRevision;
 assert.ok(value&&value.record,'Missing D1 Registry trip record');
 if(entry===undefined)entry=Object.fromEntries(publicFields.map(key=>[key,value.record[key]]));
 if(trip===undefined)trip=entry.key;if(registryId===undefined)registryId=value.route?.registry;
 assert.match(registryId??'',/^[A-Za-z0-9_-]{20,100}$/,'Invalid D1 Registry identity');
 assert.equal(entry.key,trip,'Wrong D1 Registry trip');
 envelope(value,['trip','record','route','participants','sharedProfiles'],expected);assert.equal(value.trip,entry.key,'Wrong D1 Registry trip');exact(value.record,fields);
 assert.deepEqual(Object.fromEntries(publicFields.map(key=>[key,value.record[key]])),entry,'D1 Registry trip differs from catalog');
 assert.ok(fields.every(key=>typeof value.record[key]==='string')&&value.record.recordType==='trip','Invalid D1 Registry trip record');
 const r=value.record;registry.read([registry.headers,[r.code,r.name,r.nameZh,r.start,r.end,r.status,r.websiteState,r.spreadsheet,r.filename,r.key,r.flag,r.timezone,r.month,r.recordType]]);
 require('./entity-sheet-source.cjs').config(value.route,value.record.spreadsheet,registryId);exact(value.sharedProfiles,['Users','Profile media']);
 const joined=profiles.join({Participants:value.participants,Media:[profiles.headers['Profile media']]},value.sharedProfiles);assert.ok(joined.members.length>0,'Missing D1 Registry roster');
 return value;
}
// Drafts deliberately have no published route or write-service enrollment.
function validateDraftPacket(value,{trip,expectedRevision}={}){
 envelope(value,['trip','record','participants','sharedProfiles'],expectedRevision);exact(value.record,fields);
 const r=value.record;if(trip===undefined)trip=r.key;
 assert.ok(value.trip===trip&&r.key===trip&&fields.every(key=>typeof r[key]==='string')&&r.recordType==='draft','Invalid D1 Registry draft record');
 registry.read([registry.headers,[r.code,r.name,r.nameZh,r.start,r.end,r.status,r.websiteState,r.spreadsheet,r.filename,r.key,r.flag,r.timezone,r.month,r.recordType]]);
 assert.match(r.spreadsheet,/^[A-Za-z0-9_-]{20,100}$/,'Invalid D1 Registry draft workbook');
 exact(value.sharedProfiles,['Users','Profile media']);
 for(const name of ['Users','Profile media'])assert.ok(Array.isArray(value.sharedProfiles[name])&&value.sharedProfiles[name].length<=201&&value.sharedProfiles[name].slice(1).every(row=>Array.isArray(row)&&row.length===profiles.headers[name].length&&row.every(cell=>typeof cell==='string')),'Invalid D1 Registry draft profiles');
 assert.ok(Array.isArray(value.participants)&&value.participants.length>1&&value.participants.length<=201,'Invalid D1 Registry draft roster');
 const joined=profiles.join({Participants:value.participants,Media:[profiles.headers['Profile media']]},value.sharedProfiles),directory=profiles.directory(value.sharedProfiles);
 assert.equal(directory.users.size,joined.members.length,'Unscoped D1 Registry draft profiles');
 assert.deepEqual(value.participants,[profiles.headers.Participants,...joined.members.map(m=>[m.user,m.order,m.participation])],'Invalid D1 Registry draft roster order');
 assert.deepEqual(value.sharedProfiles.Users.slice(1).map(row=>row[0]),joined.members.map(m=>m.user),'Unscoped D1 Registry draft profile order');
 const assets=new Set(value.sharedProfiles.Users.slice(1).map(row=>row[3]).filter(Boolean));
 assert.equal(directory.media.size,assets.size,'Unscoped D1 Registry draft media');
 return value;
}
function project(snapshot){
 exact(snapshot,['v','authority','registryId','revision','catalog','packets']);assert.ok(snapshot.v===1&&snapshot.authority==='d1'&&/^[A-Za-z0-9_-]{20,100}$/.test(snapshot.registryId),'Invalid D1 Registry snapshot');
 revision(snapshot.revision);catalog(snapshot.catalog);assert.equal(snapshot.catalog.revision,snapshot.revision,'D1 Registry catalog revision differs');
 assert.ok(snapshot.packets&&typeof snapshot.packets==='object'&&!Array.isArray(snapshot.packets));const active=snapshot.catalog.trips.filter(record=>record.recordType==='trip');
 assert.deepEqual(Object.keys(snapshot.packets).sort(),active.map(record=>record.key).sort(),'Incomplete D1 Registry trip capture');
 const records=snapshot.catalog.trips.map(entry=>entry.recordType==='archive'?{...entry,spreadsheet:''}:validateTripPacket(snapshot.packets[entry.key],{entry,expectedRevision:snapshot.revision,registryId:snapshot.registryId}).record);
 const rows=[registry.headers,...records.map(r=>[r.code,r.name,r.nameZh,r.start,r.end,r.status,r.websiteState,r.spreadsheet,r.filename,r.key,r.flag,r.timezone,r.month,r.recordType])];
 const parsed=registry.read(rows),legacy=registry.legacyRows(parsed);
 return {...legacy,routes:Object.fromEntries(active.map(record=>[record.key,snapshot.packets[record.key].route]))};
}
// Build/owner Node reads need native HTTPS: Node fetch adds Sec-Fetch metadata,
// which the server correctly refuses. Keep this import lazy so bundled source
// validators in Apps Script never need a Node networking adapter.
function nativeRegistryRead(raw,token){
 const url=new URL(raw);
 assert.ok(url.origin===origin&&!url.username&&!url.password&&!url.search&&!url.hash&&url.href===raw&&/^\/api\/internal\/registry\/(?:catalog|trips\/[a-z][a-z0-9-]{0,79}\/website)$/.test(url.pathname),'Invalid D1 Registry source target');
 const https=require('node:https'),limit=1048576,timeout=20000;
 return new Promise((resolve,reject)=>{
  let request,done=false,size=0;const chunks=[];
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(Error('D1 Registry source unavailable'));else resolve(value);};
  const timer=setTimeout(()=>{finish(true);request?.destroy();},timeout);
  try{
   request=https.request(raw,{method:'GET',agent:false,headers:{Accept:'application/json',Authorization:'Bearer '+token}},response=>{
    response.on('error',()=>finish(true));response.on('aborted',()=>finish(true));
    const length=response.headers['content-length'];
    if(response.statusCode!==200||length!==undefined&&(!/^\d+$/.test(length)||Number(length)>limit)){finish(true);response.destroy();request?.destroy();return;}
    response.on('data',chunk=>{if(done)return;const bytes=Buffer.from(chunk);size+=bytes.length;if(size>limit){finish(true);response.destroy();request.destroy();return;}chunks.push(bytes);});
    response.on('end',()=>finish(false,{ok:true,status:200,headers:{get:name=>response.headers[name.toLowerCase()]??null},text:async()=>Buffer.concat(chunks).toString('utf8')}));
   });
   request.on('error',()=>finish(true));
   request.setTimeout(timeout,()=>{finish(true);request.destroy();});request.end();
  }catch{finish(true);request?.destroy();}
 });
}
function createRegistrySourceClient({token=process.env.EMILIE_REGISTRY_SOURCE_READ_TOKEN,fetchImpl=fetch}={}){
 assert.match(token??'',/^[a-f0-9]{64}$/,'Private D1 Registry read credential required');
 async function request(path){
  const response=fetchImpl===globalThis.fetch?await nativeRegistryRead(base+path,token):await fetchImpl(base+path,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{Accept:'application/json',Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)});
  assert.ok(response.ok&&response.status===200,'D1 Registry source unavailable');const length=response.headers?.get('content-length');assert.ok(length==null||/^\d+$/.test(length)&&Number(length)<=1048576,'Oversized D1 Registry source');
  const raw=await response.text();assert.ok(Buffer.byteLength(raw)<=1048576,'Oversized D1 Registry source');let value;try{value=JSON.parse(raw);}catch{throw Error('Malformed D1 Registry source');}return value;
 }
 return {catalog:async()=>catalog(await request('catalog')),trip:async(key,expected)=>{assert.match(key,/^[a-z][a-z0-9-]{0,79}$/);const value=await request('trips/'+key+'/website');envelope(value,['trip','record','route','participants','sharedProfiles'],expected);assert.equal(value.trip,key);return value;}};
}
module.exports={createRegistrySourceClient,project,catalog,validateTripPacket,validateDraftPacket};
