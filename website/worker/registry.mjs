/**
 * Inactive storage only; this module installs nothing and never calls Google.
 *
 * createRegistryStore(db,{now}) exposes active-only discovery/trip/route/user/
 * media/roster/memberships reads and administrative status(). No HTTP routes.
 * createRegistryOwner(db,{authorizeOwner,validateSnapshot,now}) exposes explicit
 * prepare/commit/transition/readArchiveSnapshot operations. authorizeOwner must
 * return true for every operation, including private archive reads. The separate
 * full validator must return true for prepare, commit and activation. It owns
 * exact original source/formula/metadata preservation and parser/schema parity;
 * the structural checks here do not replace that validator.
 *
 * Snapshot: {v:1,source:{registryId,digest},archive:<lossless JSON capture>,
 * projection:{trips,users,media,routes,memberships}}. Trips use registry-trips.cjs
 * record objects; users/media/routes/member fields are explicit below. Archive
 * must include every source-owned table and compact Trip membership provenance.
 * It is never a runtime response. Runtime projections contain no editor roles,
 * selected-profile privilege, private results, account/group/contact mutations.
 *
 * prepare(snapshot,{expectedRevision:null|integer,context}) is prepared-only.
 * commit(snapshot,{expectedRevision:integer,context}) is the distinct reviewed
 * owner update operation and preserves current mode. transition({from,to,
 * expectedRevision,context}) permits prepared->active, active->paused and
 * paused->active only. Every accepted mutation advances CAS revision; snapshot
 * revisions are immutable. Only current and previous snapshots are retained.
 * readArchiveSnapshot({revision,context}) reads one retained private snapshot.
 * There is no automatic seed, import, mode transition or Sheets fallback.
 */
export const MAX_REGISTRY_ARCHIVE_BYTES=32*1024*1024;
const MAX_ROWS=5000,MAX_PROJECTION_BYTES=4*1024*1024,CHUNK=65536,enc=new TextEncoder();
const check=(v,code='registry_invalid')=>{if(!v)throw Error(code);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const modes=new Set(['prepared','active','paused']);
const exact=(v,keys)=>check(object(v)&&Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key)));
const tripFields=['code','name','nameZh','start','end','spreadsheet','filename','key','flag','timezone','month','recordType','status','websiteState'];
const publicFields=['code','name','nameZh','start','end','filename','key','flag','timezone','month','recordType','status','websiteState'];
const routeFields=['trip','sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance','quiz','dinner','lunch','reviewState'];
function json(v,seen=new Set(),depth=0){
 check(depth<=100);
 if(v===null||['string','boolean'].includes(typeof v))return;
 if(typeof v==='number'){check(Number.isFinite(v));return;}
 check(v&&typeof v==='object'&&!seen.has(v)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(v)));seen.add(v);
 check(Reflect.ownKeys(v).every(k=>typeof k==='string'&&(Array.isArray(v)&&k==='length'||Object.getOwnPropertyDescriptor(v,k).enumerable)));
 if(Array.isArray(v))check(Object.keys(v).length===v.length);
 for(const k of Object.keys(v)){check(Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value'));json(v[k],seen,depth+1);}seen.delete(v);
}
const canonical=v=>Array.isArray(v)?v.map(canonical):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const stringify=v=>JSON.stringify(canonical(v));
const clone=v=>JSON.parse(JSON.stringify(v));
function freeze(v){if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
async function hashBytes(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function registryDigest(v){json(v);return hashBytes(enc.encode(stringify(v)));}
const text=v=>typeof v==='string'&&v.trim().length>0;
function date(v){return typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}
function tripStatus(trip,now){
 if(trip.recordType==='archive'&&!trip.start&&!trip.end)return 'Past';
 if(!trip.start&&!trip.end)return 'Unknown';
 check(date(trip.start)&&date(trip.end)&&trip.end>=trip.start);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:trip.timezone}).format(new Date(now));
 return today<trip.start?'Upcoming':today>trip.end?'Past':'Current';
}
function validateTrip(t){
 exact(t,tripFields);check(tripFields.every(k=>typeof t[k]==='string')&&id(t.key)&&text(t.code)&&text(t.name)&&text(t.nameZh));
 check(!['images','assets','constructor','prototype','registry','pastTrips','sourceRouting','retrievedAt','updated'].includes(t.key));
 check(['trip','archive','draft'].includes(t.recordType)&&['Past','Current','Upcoming','Unknown'].includes(t.status));
 check(Boolean(t.start)===Boolean(t.end));
 if(t.recordType==='archive')check(!t.spreadsheet&&!t.timezone&&!t.start&&!t.end&&/^\d{4}-(0[1-9]|1[0-2])$/.test(t.month)&&text(t.filename));
 else{check(/^[A-Za-z0-9_-]+$/.test(t.spreadsheet)&&text(t.timezone));new Intl.DateTimeFormat('en',{timeZone:t.timezone});}
 check(t.websiteState===(t.spreadsheet?'Sheet linked':t.filename?'Planner only':'Not added'));tripStatus(t,Date.now());
}
function https(v){let url;try{url=new URL(v);}catch{}check(url?.protocol==='https:'&&!url.username&&!url.password);}
function sheet(v){return typeof v==='string'&&v.length>0&&v.length<=100&&!/[\[\]*?:/\\\x00-\x1f]/.test(v);}
function validateRoute(r,trips,source){
 exact(r,routeFields);const trip=trips.get(r.trip);check(trip?.recordType==='trip'&&r.workbook===trip.spreadsheet&&r.registry===source.registryId);
 check(r.sourceFormat==='normalized-entity-tables-v1'&&sheet(r.manifestSheet)&&typeof r.tablePrefix==='string'&&r.tablePrefix.length<=50&&!/[\[\]*?:/\\\x00-\x1f]/.test(r.tablePrefix)&&hex(r.manifestDigest));
 check(['quiz','dinner','lunch'].every(k=>['Enabled','Disabled'].includes(r[k]))&&['Prepared','Reviewed','Paused'].includes(r.reviewState));
 if(r.finance!==null){exact(r.finance,Object.hasOwn(r.finance,'provider')?['sheet','cell','provider']:['sheet','cell']);check(sheet(r.finance.sheet)&&typeof r.finance.cell==='string'&&/^[A-Z]{1,3}[1-9]\d*$/.test(r.finance.cell)&&(!Object.hasOwn(r.finance,'provider')||r.finance.provider==='prism'));}
}
function validateProjection(p,source){
 exact(p,['trips','users','media','routes','memberships']);for(const rows of Object.values(p))check(Array.isArray(rows)&&rows.length<=MAX_ROWS);
 const trips=new Map(),users=new Map(),media=new Set(),codes=new Set(),books=new Set(),routes=new Set();
 for(const t of p.trips){validateTrip(t);check(!trips.has(t.key)&&!codes.has(t.code)&&(!t.spreadsheet||!books.has(t.spreadsheet)));trips.set(t.key,t);codes.add(t.code);if(t.spreadsheet)books.add(t.spreadsheet);}
 for(const m of p.media){exact(m,['id','url','alt','altZh','credit','sourceUrl']);check(id(m.id)&&!media.has(m.id)&&[m.alt,m.altZh,m.credit].every(text));https(m.url);https(m.sourceUrl);media.add(m.id);}
 for(const u of p.users){exact(u,['id','name','nameZh','portrait']);check(id(u.id)&&!users.has(u.id)&&text(u.name)&&text(u.nameZh)&&(u.portrait===''||media.has(u.portrait)));users.set(u.id,u);}
 for(const r of p.routes){validateRoute(r,trips,source);check(!routes.has(r.trip));routes.add(r.trip);}
 const pairs=new Set(),orders=new Set();
 for(const m of p.memberships){exact(m,['trip','user','order','participation']);check(trips.has(m.trip)&&users.has(m.user)&&Number.isSafeInteger(m.order)&&m.order>0&&['planned','attended','unconfirmed'].includes(m.participation));const key=m.trip+'/'+m.user,order=m.trip+'/'+m.order;check(!pairs.has(key)&&!orders.has(order));pairs.add(key);orders.add(order);}
}
function validateSnapshot(s){
 exact(s,['v','source','archive','projection']);check(s.v===1);exact(s.source,['registryId','digest']);check(/^[A-Za-z0-9_-]{20,100}$/.test(s.source.registryId)&&hex(s.source.digest));
 check(object(s.archive));validateProjection(s.projection,s.source);check(enc.encode(stringify(s.projection)).length<=MAX_PROJECTION_BYTES,'registry_limit');
}
const publicTrip=t=>Object.fromEntries(publicFields.map(k=>[k,t[k]]));
const compareText=(a,b)=>a<b?-1:a>b?1:0;
const orderedMembers=(rows,kind)=>rows.slice().sort(kind==='trip'?(a,b)=>a.order-b.order:(a,b)=>compareText(a.trip,b.trip));
function chunks(raw){const bytes=enc.encode(raw),out=[],decoder=new TextDecoder('utf-8',{fatal:true});for(let start=0;start<bytes.length;){let end=Math.min(start+CHUNK,bytes.length);while(end<bytes.length&&(bytes[end]&192)===128)end--;out.push(decoder.decode(bytes.subarray(start,end)));start=end;}return out;}
function backend(db){check(db&&typeof db.prepare==='function'&&typeof db.batch==='function');}
async function all(statement){const r=await statement.all();check(r?.success===true&&Array.isArray(r.results),'registry_unavailable');return r.results;}
async function head(db){
 const query='SELECT h.*,s.source_json,s.source_hash,s.archive_hash,s.archive_bytes,s.archive_chunks,s.projection_hash,s.discovery_hash,s.discovery_count FROM registry_head h LEFT JOIN registry_snapshots s ON s.revision=h.snapshot_revision WHERE h.singleton=1';
 const r=await db.prepare(query).first();
 if(!r)return null;
 check(modes.has(r.mode)&&revision(r.revision)&&revision(r.snapshot_revision)&&r.snapshot_revision<=r.revision&&(r.previous_revision===null||revision(r.previous_revision)&&r.previous_revision<r.snapshot_revision)&&[r.source_hash,r.archive_hash,r.projection_hash,r.discovery_hash].every(hex)&&Number.isInteger(r.discovery_count)&&r.discovery_count>=0&&r.discovery_count<=MAX_ROWS,'registry_unavailable');
 let source;try{source=JSON.parse(r.source_json);exact(source,['registryId','digest']);check(/^[A-Za-z0-9_-]{20,100}$/.test(source.registryId)&&hex(source.digest)&&await registryDigest(source)===r.source_hash);}catch{throw Error('registry_unavailable');}
 // Hash verification yields to concurrent owner transitions. Fence afterwards,
 // including status() and the final coherence check, with no awaited crypto
 // after this last authoritative read. Never acknowledge a revoked old head.
 const current=await db.prepare(query).first();
 check(current&&stringify(current)===stringify(r),'registry_stale_read');
 return {...r,source};
}
function active(h){check(h&&h.mode!=='prepared','registry_not_active');check(h.mode==='active','registry_paused');}
async function coherent(db,h){const current=await head(db);check(current&&current.revision===h.revision&&current.mode===h.mode&&current.snapshot_revision===h.snapshot_revision,'registry_stale_read');}
async function rowValue(row){try{check(row&&hex(row.data_hash),'registry_unavailable');const v=JSON.parse(row.data_json);check(await registryDigest(v)===row.data_hash,'registry_unavailable');return v;}catch{throw Error('registry_unavailable');}}
// Probe each side by its primary key. Starting from either table alone would
// mistake a missing peer for an unknown identity instead of failed integrity.
const recordQuery=(db,h,kind,key)=>db.prepare('SELECT r.*,i.expected_hash FROM registry_records r LEFT JOIN registry_record_index i ON i.snapshot_revision=r.snapshot_revision AND i.kind=r.kind AND i.id=r.id WHERE r.snapshot_revision=? AND r.kind=? AND r.id=? UNION ALL SELECT r.*,i.expected_hash FROM registry_record_index i LEFT JOIN registry_records r ON r.snapshot_revision=i.snapshot_revision AND r.kind=i.kind AND r.id=i.id WHERE i.snapshot_revision=? AND i.kind=? AND i.id=? AND r.id IS NULL').bind(h.snapshot_revision,kind,key,h.snapshot_revision,kind,key).first();
async function row(db,h,kind,key){const r=await recordQuery(db,h,kind,key);if(!r)return null;const value=await rowValue(r);check(r.expected_hash===r.data_hash&&(kind==='trip'?value.key:kind==='route'?value.trip:value.id)===key,'registry_unavailable');return {r,value};}
async function members(db,h,kind,key,parent){
 const statement=kind==='trip'?db.prepare('SELECT * FROM registry_memberships WHERE snapshot_revision=? AND trip=? ORDER BY member_order'):db.prepare('SELECT * FROM registry_memberships WHERE snapshot_revision=? AND user=? ORDER BY trip');
 const stored=await all(statement.bind(h.snapshot_revision,key)),values=[];
 for(const r of stored){const m=await rowValue(r);exact(m,['trip','user','order','participation']);check(m.trip===r.trip&&m.user===r.user&&m.order===r.member_order&&m[kind]===key&&['planned','attended','unconfirmed'].includes(m.participation),'registry_unavailable');values.push(m);}
 check(stored.length===parent.members_count&&await registryDigest(values)===parent.members_hash,'registry_unavailable');return values;
}
// Shared owner/metadata verification of the indexed projection; no archive IO.
async function verifiedProjection(db,rev,s){
  const source=JSON.parse(s.source_json);check(await registryDigest(source)===s.source_hash,'registry_unavailable');
  const records=await all(db.prepare('SELECT * FROM (SELECT r.*,i.expected_hash FROM registry_records r LEFT JOIN registry_record_index i ON i.snapshot_revision=r.snapshot_revision AND i.kind=r.kind AND i.id=r.id WHERE r.snapshot_revision=? UNION ALL SELECT r.*,i.expected_hash FROM registry_record_index i LEFT JOIN registry_records r ON r.snapshot_revision=i.snapshot_revision AND r.kind=i.kind AND r.id=i.id WHERE i.snapshot_revision=? AND r.id IS NULL) ORDER BY kind,position LIMIT ?').bind(rev,rev,MAX_ROWS*4+1)),projection={trips:[],users:[],media:[],routes:[],memberships:[]},sections={trip:'trips',user:'users',media:'media',route:'routes'};
  for(const r of records){check(Object.hasOwn(sections,r.kind)&&r.expected_hash===r.data_hash,'registry_unavailable');const list=projection[sections[r.kind]];check(r.position===list.length,'registry_unavailable');const value=await rowValue(r);check(r.id===(r.kind==='trip'?value.key:r.kind==='route'?value.trip:value.id),'registry_unavailable');list.push(value);}
  const membershipRows=await all(db.prepare('SELECT * FROM registry_memberships WHERE snapshot_revision=? ORDER BY position LIMIT ?').bind(rev,MAX_ROWS+1));for(const r of membershipRows){check(r.position===projection.memberships.length,'registry_unavailable');const value=await rowValue(r);check(r.trip===value.trip&&r.user===value.user&&r.member_order===value.order,'registry_unavailable');projection.memberships.push(value);}
  check(await registryDigest(projection)===s.projection_hash,'registry_unavailable');validateProjection(projection,source);check(enc.encode(stringify(projection)).length<=MAX_PROJECTION_BYTES,'registry_limit');
  for(const r of records){const value=await rowValue(r),key=r.kind==='trip'?value.key:value.id;
   if(r.kind==='trip'||r.kind==='user'){const selected=orderedMembers(projection.memberships.filter(m=>m[r.kind]===key),r.kind);check(r.members_count===selected.length&&r.members_hash===await registryDigest(selected),'registry_unavailable');}
   if(r.kind==='trip'){const pub=value.recordType==='draft'?null:publicTrip(value),route=projection.routes.find(x=>x.trip===key);check(r.public_json===(pub?stringify(pub):null)&&r.public_hash===(pub?await registryDigest(pub):null)&&r.linked_hash===(route?await registryDigest(route):null),'registry_unavailable');}
  }
  const discovery=projection.trips.filter(t=>t.recordType!=='draft').map(publicTrip);check(s.discovery_count===discovery.length&&s.discovery_hash===await registryDigest(discovery),'registry_unavailable');return {source,projection};
}
export function createRegistryStore(db,{now=Date.now}={}){
 backend(db);check(typeof now==='function');
 async function read(fn){const h=await head(db);active(h);const result=await fn(h);await coherent(db,h);return {revision:h.revision,...result};}
 async function getAt(h,kind,key){const found=await row(db,h,kind,key);if(found){try{if(kind==='trip')validateTrip(found.value);else if(kind==='user'){exact(found.value,['id','name','nameZh','portrait']);check(text(found.value.name)&&text(found.value.nameZh)&&(found.value.portrait===''||id(found.value.portrait)));}else if(kind==='media'){exact(found.value,['id','url','alt','altZh','credit','sourceUrl']);https(found.value.url);https(found.value.sourceUrl);}}catch{throw Error('registry_unavailable');}}
   const value=found?.value??null;if(value&&kind==='trip'){const time=now();check(Number.isFinite(time),'registry_unavailable');value.status=tripStatus(value,time);}return value;}
 async function get(kind,key){check(id(key));return read(async h=>({[kind]:await getAt(h,kind,key)}));}
 async function routeAt(h,key,kind,trip){
   if(!trip)return null;const route=await row(db,h,'route',key);
   check((route?.r.data_hash??null)===trip.r.linked_hash,'registry_unavailable');if(!route)return null;try{validateRoute(route.value,new Map([[key,trip.value]]),h.source);}catch{throw Error('registry_unavailable');}
   check(route.value.reviewState==='Reviewed','registry_route_not_reviewed');check(kind==='website'||route.value[kind]==='Enabled','registry_service_disabled');return route.value;
 }
 return {
  async status(){const h=await head(db);return h?{mode:h.mode,revision:h.revision,snapshotRevision:h.snapshot_revision,previousRevision:h.previous_revision}:null;},
  // Private source preparation only: exact stored status/order and draft/route
  // states are data, never a grant to use an unreviewed or disabled service.
  async sourceMetadata(){return read(async h=>{const {source,projection}=await verifiedProjection(db,h.snapshot_revision,h);return {source:{registryId:source.registryId},trips:clone(projection.trips),routes:clone(projection.routes)};});},
  async discovery(){return read(async h=>{
   const stored=await all(db.prepare("SELECT r.id,r.position,r.public_json,r.public_hash,r.data_hash,i.expected_hash FROM registry_records r LEFT JOIN registry_record_index i ON i.snapshot_revision=r.snapshot_revision AND i.kind=r.kind AND i.id=r.id WHERE r.snapshot_revision=? AND r.kind='trip' AND r.public_json IS NOT NULL ORDER BY r.position").bind(h.snapshot_revision)),values=[];
   for(const r of stored){let value;try{value=JSON.parse(r.public_json);exact(value,publicFields);check(hex(r.data_hash)&&r.data_hash===r.expected_hash&&value.key===r.id&&value.recordType!=='draft'&&await registryDigest(value)===r.public_hash);validateTrip({...value,spreadsheet:value.websiteState==='Sheet linked'?'private-placeholder':''});}catch{throw Error('registry_unavailable');}values.push(value);}
   check(values.length===h.discovery_count&&await registryDigest(values)===h.discovery_hash,'registry_unavailable');const time=now();check(Number.isFinite(time),'registry_unavailable');return {trips:values.map(v=>({...v,status:tripStatus(v,time)}))};
  });},
  trip:key=>get('trip',key),user:key=>get('user',key),media:key=>get('media',key),
  async route(key,kind='website'){check(id(key)&&['website','quiz','dinner','lunch'].includes(kind));return read(async h=>{
   return {route:await routeAt(h,key,kind,await row(db,h,'trip',key))};
  });},
  // One private trip packet, scoped to its linked route, roster and portraits.
  // Each indexed row keeps its peer/hash checks; one shared head fence follows
  // every awaited digest. No archive, projection scan or cached values.
  async sourceTrip(key,kind='website'){check(id(key)&&['website','quiz','dinner','lunch'].includes(kind));return read(async h=>{
   const found=await row(db,h,'trip',key),packet={trip:null,route:null,members:null,users:[],media:[]};if(!found)return packet;
   try{validateTrip(found.value);}catch{throw Error('registry_unavailable');}
   const time=now();check(Number.isFinite(time),'registry_unavailable');packet.trip={...found.value,status:tripStatus(found.value,time)};
   if(found.value.recordType!=='trip')return packet;
   packet.route=await routeAt(h,key,kind,found);if(!packet.route)return packet;
   packet.members=await members(db,h,'trip',key,found.r);check(packet.members.length>0&&packet.members.length<=200,'registry_source_limit');const portraits=new Set();
   for(const member of packet.members){const user=await getAt(h,'user',member.user);packet.users.push(user);if(user?.portrait&&!portraits.has(user.portrait)){portraits.add(user.portrait);packet.media.push(await getAt(h,'media',user.portrait));}}
   return packet;
  });},
  async roster(key){check(id(key));return read(async h=>{const t=await row(db,h,'trip',key);return {members:t?await members(db,h,'trip',key,t.r):null};});},
  async memberships(key){check(id(key));return read(async h=>{const u=await row(db,h,'user',key);return {members:u?await members(db,h,'user',key,u.r):null};});}
 };
}
export function createRegistryOwner(db,{authorizeOwner,validateSnapshot:fullValidator,now=Date.now}={}){
 backend(db);check(typeof authorizeOwner==='function'&&typeof fullValidator==='function'&&typeof now==='function','registry_owner_required');
 async function authorize(context,operation){check(await authorizeOwner(context,{operation})===true,'registry_owner_required');}
 async function verify(snapshot,operation){validateSnapshot(snapshot);check(await fullValidator(freeze(snapshot),{operation})===true,'registry_validation_required');}
 async function archiveSnapshot(rev){
  check(revision(rev));const s=await db.prepare('SELECT * FROM registry_snapshots WHERE revision=?').bind(rev).first();check(s,'registry_snapshot_missing');
  const parts=await all(db.prepare('SELECT position,data FROM registry_archive_chunks WHERE snapshot_revision=? ORDER BY position').bind(rev));
  check(Number.isSafeInteger(s.archive_bytes)&&s.archive_bytes>0&&s.archive_bytes<=MAX_REGISTRY_ARCHIVE_BYTES&&Number.isInteger(s.archive_chunks)&&s.archive_chunks>=1&&s.archive_chunks<=513&&parts.length===s.archive_chunks,'registry_unavailable');
  parts.forEach((p,i)=>check(p.position===i&&typeof p.data==='string'&&enc.encode(p.data).length>0&&enc.encode(p.data).length<=CHUNK,'registry_unavailable'));
  const raw=parts.map(p=>p.data).join('');check(enc.encode(raw).length===s.archive_bytes&&await hashBytes(enc.encode(raw))===s.archive_hash,'registry_unavailable');let archive;try{archive=JSON.parse(raw);}catch{throw Error('registry_unavailable');}
  const {source,projection}=await verifiedProjection(db,rev,s),snapshot={v:1,source,archive,projection};validateSnapshot(snapshot);return snapshot;
 }
 function guard(expected,token,requiredMode=null){
  const condition=expected===null?'NOT EXISTS(SELECT 1 FROM registry_head WHERE singleton=1)':'EXISTS(SELECT 1 FROM registry_head WHERE singleton=1 AND revision=?'+(requiredMode?' AND mode=?':'')+')';
  return db.prepare('INSERT INTO registry_guards(token,accepted) SELECT ?,CASE WHEN '+condition+' THEN 1 ELSE 0 END').bind(token,...(expected===null?[]:[expected,...(requiredMode?[requiredMode]:[])]));
 }
 async function transact(statements){try{const r=await db.batch(statements);check(Array.isArray(r)&&r.length===statements.length&&r.every(x=>x?.success===true),'registry_save_unknown');}catch(e){if(String(e?.message).includes('registry_cas'))throw Error('registry_stale');throw e;}}
 async function write(input,{expectedRevision,context}={},operation){
  check(expectedRevision===null&&operation==='prepare'||revision(expectedRevision));
  // Clone and validate JSON before any awaited hook. Unknown archive metadata,
  // formulas, blank cells and row order remain exact rather than normalized.
  json(input);const frozen=clone(input);validateSnapshot(frozen);const raw=stringify(frozen.archive);check(enc.encode(raw).length<=MAX_REGISTRY_ARCHIVE_BYTES,'registry_limit');
  await authorize(context,operation);await verify(frozen,operation);const current=await head(db);check(expectedRevision===null?!current:current?.revision===expectedRevision,'registry_stale');
  if(operation==='prepare')check(!current||current.mode==='prepared','registry_late_import');else check(current,'registry_not_prepared');
  // Owner updates may read one complete current snapshot; ordinary runtime
  // readers never do. A valid new capture cannot conceal corrupted retained
  // authority or acknowledge an unchanged update over broken runtime indexes.
  if(current)await archiveSnapshot(current.snapshot_revision);
  const next=current?current.revision+1:0;check(revision(next),'registry_limit');const token=crypto.randomUUID(),p=clone(frozen.projection);
  if(current&&current.source_hash===await registryDigest(frozen.source)&&current.archive_hash===await hashBytes(enc.encode(raw))&&current.projection_hash===await registryDigest(p)){await coherent(db,current);return {mode:current.mode,revision:current.revision,snapshotRevision:current.snapshot_revision,previousRevision:current.previous_revision};}
  const discovery=p.trips.filter(t=>t.recordType!=='draft').map(publicTrip),parts=chunks(raw),statements=[guard(expectedRevision,token,current?.mode??null)];
  statements.push(db.prepare('INSERT INTO registry_snapshots(revision,source_json,source_hash,archive_hash,archive_bytes,archive_chunks,projection_hash,discovery_hash,discovery_count) VALUES(?,?,?,?,?,?,?,?,?)').bind(next,stringify(frozen.source),await registryDigest(frozen.source),await hashBytes(enc.encode(raw)),enc.encode(raw).length,parts.length,await registryDigest(p),await registryDigest(discovery),discovery.length));
  parts.forEach((part,i)=>statements.push(db.prepare('INSERT INTO registry_archive_chunks(snapshot_revision,position,data) VALUES(?,?,?)').bind(next,i,part)));
  const routeHashes=new Map();for(const r of p.routes)routeHashes.set(r.trip,await registryDigest(r));
  for(const [kind,list]of [['trip',p.trips],['user',p.users],['media',p.media],['route',p.routes]])for(let i=0;i<list.length;i++){
   const value=list[i],key=kind==='trip'?value.key:kind==='route'?value.trip:value.id,bytes=enc.encode(stringify(value));check(bytes.length<=CHUNK,'registry_limit');
   const selected=kind==='trip'||kind==='user'?orderedMembers(p.memberships.filter(m=>m[kind]===key),kind):null,pub=kind==='trip'&&value.recordType!=='draft'?publicTrip(value):null;
   statements.push(db.prepare('INSERT INTO registry_records(snapshot_revision,kind,id,position,data_json,data_hash,public_json,public_hash,members_count,members_hash,linked_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(next,kind,key,i,stringify(value),await registryDigest(value),pub?stringify(pub):null,pub?await registryDigest(pub):null,selected?.length??null,selected?await registryDigest(selected):null,kind==='trip'?routeHashes.get(key)??null:null));
   statements.push(db.prepare('INSERT INTO registry_record_index(snapshot_revision,kind,id,expected_hash) VALUES(?,?,?,?)').bind(next,kind,key,await registryDigest(value)));
  }
  for(let i=0;i<p.memberships.length;i++){const m=p.memberships[i];statements.push(db.prepare('INSERT INTO registry_memberships(snapshot_revision,position,trip,user,member_order,data_json,data_hash) VALUES(?,?,?,?,?,?,?)').bind(next,i,m.trip,m.user,m.order,stringify(m),await registryDigest(m)));}
  statements.push(db.prepare('INSERT INTO registry_head(singleton,mode,revision,snapshot_revision,previous_revision) VALUES(1,?,?,?,?) ON CONFLICT(singleton) DO UPDATE SET mode=excluded.mode,revision=excluded.revision,snapshot_revision=excluded.snapshot_revision,previous_revision=excluded.previous_revision').bind(current?.mode??'prepared',next,next,current?.snapshot_revision??null));
  for(const table of ['registry_memberships','registry_record_index','registry_records','registry_archive_chunks'])statements.push(db.prepare('DELETE FROM '+table+' WHERE snapshot_revision NOT IN (SELECT snapshot_revision FROM registry_head UNION SELECT previous_revision FROM registry_head WHERE previous_revision IS NOT NULL)'));
  statements.push(db.prepare('DELETE FROM registry_snapshots WHERE revision NOT IN (SELECT snapshot_revision FROM registry_head UNION SELECT previous_revision FROM registry_head WHERE previous_revision IS NOT NULL)'),db.prepare('DELETE FROM registry_guards WHERE token=?').bind(token));
  await transact(statements);return {mode:current?.mode??'prepared',revision:next,snapshotRevision:next,previousRevision:current?.snapshot_revision??null};
 }
 return {
  prepare:(snapshot,options)=>write(snapshot,options,'prepare'),commit:(snapshot,options)=>write(snapshot,options,'commit'),
  async transition({expectedRevision,from,to,context}={}){
   check(revision(expectedRevision)&&['prepared:active','active:paused','paused:active'].includes(from+':'+to));await authorize(context,'transition');const current=await head(db);check(current?.revision===expectedRevision&&current.mode===from,'registry_stale');
   if(to==='active'){const snapshot=await archiveSnapshot(current.snapshot_revision);await verify(snapshot,'activate');}
   const next=expectedRevision+1;check(revision(next),'registry_limit');const token=crypto.randomUUID();await transact([guard(expectedRevision,token,from),db.prepare('UPDATE registry_head SET mode=?,revision=? WHERE singleton=1').bind(to,next),db.prepare('DELETE FROM registry_guards WHERE token=?').bind(token)]);
   return {mode:to,revision:next,snapshotRevision:current.snapshot_revision,previousRevision:current.previous_revision};
  },
  async readArchiveSnapshot({revision:rev,context}={}){await authorize(context,'readArchiveSnapshot');const current=await head(db);check(current&&(rev===current.snapshot_revision||rev===current.previous_revision),'registry_snapshot_missing');const snapshot=await archiveSnapshot(rev);await coherent(db,current);return {snapshotRevision:rev,snapshot};}
 };
}
