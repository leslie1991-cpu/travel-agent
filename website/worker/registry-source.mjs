// Inactive server-to-server reads only. The owner mounts handlers explicitly and
// supplies env.REGISTRY_SOURCE_READ_TOKEN: a cryptographically random 256-bit
// secret encoded as 64 lowercase hex characters. Never send it to a browser.
// Registry display profiles do not authenticate callers or grant editor roles.
const enc=new TextEncoder(),MAX_MEMBERS=200,MAX_TRIPS=500,MAX_BYTES=1048576;
const tripKeys=['code','name','nameZh','start','end','spreadsheet','filename','key','flag','timezone','month','recordType','status','websiteState'];
const publicKeys=tripKeys.filter(key=>key!=='spreadsheet');
const routeKeys=['trip','sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance','quiz','dinner','lunch','reviewState'];
const routeSourceKeys=['sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance'];
const headers={Users:['User ID','Name','姓名','Portrait asset'],'Profile media':['Asset ID','URL','Alt','替代文字','Credit','Source URL'],Participants:['User ID','Order','Participation']};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key));
const check=(ok,code='registry_source_unavailable')=>{if(!ok)throw Error(code);};
const slug=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)&&!['constructor','prototype'].includes(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const text=v=>typeof v==='string'&&v.trim().length>0;
const clone=v=>structuredClone(v);
function validHead(value){check(exact(value,['mode','revision','snapshotRevision','previousRevision'])&&['prepared','active','paused'].includes(value.mode)&&integer(value.revision)&&integer(value.snapshotRevision)&&value.snapshotRevision<=value.revision&&(value.previousRevision===null||integer(value.previousRevision)&&value.previousRevision<value.snapshotRevision));return value;}
function activeHead(value){check(value,'registry_not_active');validHead(value);check(value.mode==='active',value.mode==='paused'?'registry_paused':'registry_not_active');return value;}
function sameHead(a,b){return ['mode','revision','snapshotRevision','previousRevision'].every(key=>a[key]===b[key]);}
function envelope(value,key,revision){check(exact(value,['revision',key])&&value.revision===revision,'registry_stale_read');return value[key];}
function https(raw){let url;try{url=new URL(raw);}catch{}check(url?.protocol==='https:'&&!url.username&&!url.password);}
function tripRecord(value,keys){check(exact(value,keys)&&keys.every(key=>typeof value[key]==='string')&&slug(value.key)&&text(value.code)&&text(value.name)&&text(value.nameZh)&&['trip','archive','draft'].includes(value.recordType));return Object.fromEntries(keys.map(key=>[key,value[key]]));}
function routeRecord(value,trip,reviewed=true){
 check(exact(value,routeKeys)&&value.trip===trip.key&&value.workbook===trip.spreadsheet&&value.sourceFormat==='normalized-entity-tables-v1'&&/^[A-Za-z0-9_-]{20,100}$/.test(value.registry)&&/^[a-f0-9]{64}$/.test(value.manifestDigest));
 check(['Prepared','Reviewed','Paused'].includes(value.reviewState));if(reviewed)check(value.reviewState==='Reviewed','registry_route_not_reviewed');check(['quiz','dinner','lunch'].every(key=>['Enabled','Disabled'].includes(value[key])));
 const sheet=v=>typeof v==='string'&&v.length>0&&v.length<=100&&!/[\[\]*?:/\\\x00-\x1f]/.test(v);
 check(sheet(value.manifestSheet)&&typeof value.tablePrefix==='string'&&value.tablePrefix.length<=50&&!/[\[\]*?:/\\\x00-\x1f]/.test(value.tablePrefix));
 if(value.finance!==null){const finance=value.finance;check(exact(finance,['sheet','cell',...(Object.hasOwn(finance??{},'provider')?['provider']:[])])&&sheet(finance.sheet)&&typeof finance.cell==='string'&&/^[A-Z]{1,3}[1-9]\d*$/.test(finance.cell)&&(!Object.hasOwn(finance,'provider')||finance.provider==='prism'));}
 return clone(value);
}
function sourceRoute(value,trip){const record=routeRecord(value,trip);return Object.fromEntries(routeSourceKeys.map(key=>[key,record[key]]));}

function response(value,status=200){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff'}});}
const errorStatuses={registry_source_not_configured:503,registry_source_access_denied:403,registry_source_method:405,registry_source_invalid:400,registry_source_missing:404,registry_source_limit:413,registry_stale_read:409,registry_paused:503,registry_not_active:503,registry_route_not_reviewed:409,registry_service_disabled:404};
export function createRegistrySource(registry,{secret}={}){
 check(registry&&['status','discovery','trip','route','roster','user','media'].every(key=>typeof registry[key]==='function'));
 // Digest equality performs a fixed 32-byte comparison. Auth reads no Registry
 // data and never trusts a cookie, selected profile, query token or Origin.
 const configured=typeof secret==='string'&&/^[a-f0-9]{64}$/.test(secret),expected=configured?crypto.subtle.digest('SHA-256',enc.encode(secret)):null;
 async function authenticate(request){
  check(configured,'registry_source_not_configured');
  check(request&&request.headers&&typeof request.headers.get==='function','registry_source_access_denied');
  check(!request.headers.has('Origin')&&![...request.headers.keys()].some(key=>key.toLowerCase().startsWith('sec-fetch-')),'registry_source_access_denied');
  const value=request.headers.get('Authorization');check(typeof value==='string'&&/^Bearer [a-f0-9]{64}$/.test(value),'registry_source_access_denied');
  const supplied=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value.slice(7)))),wanted=new Uint8Array(await expected);let difference=0;
  for(let i=0;i<32;i++)difference|=supplied[i]^wanted[i];check(difference===0,'registry_source_access_denied');
  check(request.method==='GET','registry_source_method');const url=new URL(request.url);check(!url.search&&!url.hash&&!url.username&&!url.password,'registry_source_invalid');
 }
 async function execute(request,read){
  try{await authenticate(request);const head=activeHead(await registry.status()),result=await read(head);
   const packet={v:1,ok:true,mode:'active',revision:head.revision,...result},raw=JSON.stringify(packet);check(enc.encode(raw).length<=MAX_BYTES,'registry_source_limit');
   // This is the final awaited operation; no mixed Registry revision can leave
   // the handler after profile/media/route reads or response preparation.
   const latest=activeHead(await registry.status());check(sameHead(latest,head),'registry_stale_read');return response(packet);
  }catch(error){const code=Object.hasOwn(errorStatuses,error?.message)?error.message:'registry_source_unavailable';return response({v:1,ok:false,error:code},errorStatuses[code]||503);}
 }
 async function rosterProjection(head,trip,reader=registry){
   const members=envelope(await reader.roster(trip),'members',head.revision);check(Array.isArray(members)&&members.length>0&&members.length<=MAX_MEMBERS,'registry_source_limit');
   const users=[headers.Users.slice()],media=[headers['Profile media'].slice()],participants=[headers.Participants.slice()],seen=new Set(),assets=new Set();let previous=0;
   for(const member of members){
    check(exact(member,['trip','user','order','participation'])&&member.trip===trip&&slug(member.user)&&!seen.has(member.user)&&Number.isSafeInteger(member.order)&&member.order>previous&&['planned','attended','unconfirmed'].includes(member.participation));seen.add(member.user);previous=member.order;
    const user=envelope(await reader.user(member.user),'user',head.revision);check(exact(user,['id','name','nameZh','portrait'])&&user.id===member.user&&text(user.name)&&text(user.nameZh)&&typeof user.portrait==='string'&&(!user.portrait||slug(user.portrait)));
    users.push([user.id,user.name,user.nameZh,user.portrait]);participants.push([user.id,member.order,member.participation]);
    if(user.portrait&&!assets.has(user.portrait)){
     const image=envelope(await reader.media(user.portrait),'media',head.revision);check(exact(image,['id','url','alt','altZh','credit','sourceUrl'])&&image.id===user.portrait&&[image.alt,image.altZh,image.credit].every(text));https(image.url);https(image.sourceUrl);assets.add(image.id);media.push([image.id,image.url,image.alt,image.altZh,image.credit,image.sourceUrl]);
    }
   }
   return {participants,sharedProfiles:{Users:users,'Profile media':media}};
 }
 return {
  metadata:request=>execute(request,async head=>{
   check(typeof registry.sourceMetadata==='function');const value=await registry.sourceMetadata();
   check(exact(value,['revision','source','trips','routes'])&&value.revision===head.revision,'registry_stale_read');
   check(exact(value.source,['registryId'])&&typeof value.source.registryId==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value.source.registryId));
   check(Array.isArray(value.trips)&&value.trips.length<=MAX_TRIPS&&Array.isArray(value.routes)&&value.routes.length<=MAX_TRIPS,'registry_source_limit');
   const records=value.trips.map(record=>tripRecord(record,tripKeys)),trips=new Map(),codes=new Set(),books=new Set();
   for(const record of records){check(!trips.has(record.key)&&!codes.has(record.code)&&(!record.spreadsheet||!books.has(record.spreadsheet)));trips.set(record.key,record);codes.add(record.code);if(record.spreadsheet)books.add(record.spreadsheet);}
   const routes=[],seen=new Set();for(const record of value.routes){const trip=trips.get(record?.trip);check(trip?.recordType==='trip'&&record.registry===value.source.registryId&&!seen.has(record.trip));seen.add(record.trip);routes.push(routeRecord(record,trip,false));}
   return {source:clone(value.source),trips:records,routes};
  }),
  catalog:request=>execute(request,async head=>{
   const trips=envelope(await registry.discovery(),'trips',head.revision);check(Array.isArray(trips)&&trips.length<=MAX_TRIPS,'registry_source_limit');const seen=new Set();
   const records=trips.map(value=>{const record=tripRecord(value,publicKeys);check(record.recordType!=='draft'&&!seen.has(record.key));seen.add(record.key);return record;});return {trips:records};
  }),
  draft:(request,{trip}={})=>execute(request,async head=>{
   check(slug(trip),'registry_source_invalid');const found=envelope(await registry.trip(trip),'trip',head.revision);check(found,'registry_source_missing');const record=tripRecord(found,tripKeys);
   check(record.key===trip&&record.recordType==='draft'&&/^[A-Za-z0-9_-]+$/.test(record.spreadsheet),'registry_source_missing');
   return {trip,record,...await rosterProjection(head,trip)};
  }),
  trip:(request,{trip,kind='website'}={})=>execute(request,async head=>{
   check(slug(trip)&&['website','quiz','dinner','lunch'].includes(kind),'registry_source_invalid');
   let reader=registry;
   if(typeof registry.sourceTrip==='function'){
    const packet=await registry.sourceTrip(trip,kind);check(exact(packet,['revision','trip','route','members','users','media'])&&packet.revision===head.revision,'registry_stale_read');
    check(Array.isArray(packet.users)&&Array.isArray(packet.media));
    // Run the same response validators for both the scoped D1 read and legacy
    // stores. Arrays preserve first-encounter order and shared portrait reuse.
    reader={trip:async()=>({revision:packet.revision,trip:packet.trip}),route:async()=>({revision:packet.revision,route:packet.route}),roster:async()=>({revision:packet.revision,members:packet.members}),user:async id=>({revision:packet.revision,user:packet.users.find(value=>value?.id===id)??null}),media:async id=>({revision:packet.revision,media:packet.media.find(value=>value?.id===id)??null})};
   }
   const found=envelope(await reader.trip(trip),'trip',head.revision);check(found,'registry_source_missing');const record=tripRecord(found,tripKeys);check(record.key===trip&&record.recordType==='trip'&&/^[A-Za-z0-9_-]+$/.test(record.spreadsheet),'registry_source_missing');
   const route=envelope(await reader.route(trip,kind),'route',head.revision);check(route,'registry_source_missing');const source=sourceRoute(route,record);check(kind==='website'||route[kind]==='Enabled','registry_service_disabled');
   return {trip,record,route:source,...await rosterProjection(head,trip,reader)};
  })
 };
}
