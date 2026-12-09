// Inactive, private server-to-server booking reader. No router/flag/token setup.
// Same reviewed pure validators as Node/Google, using Worker nodejs_compat.
import authority from '../scripts/booking-source-authority.cjs';
import {createBookingRecordsReader,MAX_BOOKING_BYTES} from './booking-records.mjs';
const encoder=new TextEncoder();
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const integer=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
const check=(value,code='booking_source_unavailable')=>{if(!value)throw Error(code);};
const copy=value=>JSON.parse(JSON.stringify(value));
const statuses={booking_source_not_configured:503,booking_source_access_denied:403,booking_source_method:405,booking_source_invalid:400,booking_source_missing:404,booking_source_limit:413,booking_source_stale:409};
function response(raw,status=200){return new Response(raw,{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});}
const jointSQL=`SELECT b.trip,b.mode,b.revision,b.version,b.booking_digest,b.public_digest,
 v.revision AS version_revision,v.packet_digest,v.checksum,v.booking_digest AS version_booking_digest,v.public_digest AS version_public_digest,v.source_digest,v.context_digest,v.registry_revision AS bound_registry_revision,v.registry_digest AS bound_registry_digest,v.byte_length,v.chunk_count,
 r.mode AS registry_mode,r.revision AS registry_revision,r.snapshot_revision,r.previous_revision,
 s.source_hash AS registry_source_hash,s.archive_hash AS registry_archive_hash,s.projection_hash AS registry_projection_hash,s.discovery_hash AS registry_discovery_hash,json_extract(s.source_json,'$.digest') AS registry_digest
 FROM booking_heads b JOIN booking_versions v ON v.trip=b.trip AND v.version=b.version
 CROSS JOIN registry_head r JOIN registry_snapshots s ON s.revision=r.snapshot_revision
 WHERE b.trip=? AND r.singleton=1 LIMIT 2`;
function active(row,trip){
 check(row.trip===trip&&row.mode==='active'&&row.registry_mode==='active');
 check(['revision','version_revision','registry_revision','snapshot_revision','bound_registry_revision'].every(k=>integer(row[k]))&&row.version_revision<=row.revision&&row.bound_registry_revision<=row.registry_revision&&row.snapshot_revision<=row.registry_revision);
 check(typeof row.version==='string'&&/^[a-f0-9-]{36}$/.test(row.version));
 check(['booking_digest','public_digest','packet_digest','checksum','version_booking_digest','version_public_digest','source_digest','context_digest','bound_registry_digest','registry_source_hash','registry_archive_hash','registry_projection_hash','registry_discovery_hash','registry_digest'].every(k=>hex(row[k])));
 check(row.booking_digest===row.version_booking_digest&&row.public_digest===row.version_public_digest&&Number.isInteger(row.byte_length)&&row.byte_length>0&&row.byte_length<=MAX_BOOKING_BYTES&&Number.isInteger(row.chunk_count)&&row.chunk_count>=1&&row.chunk_count<=513);
 check(row.previous_revision===null||integer(row.previous_revision)&&row.previous_revision<row.snapshot_revision);
}
/** createBookingSource(db,{enabled=false,secret,forbiddenSecrets=[]}) -> {read}.
 * Supply a dedicated random 64-lowercase-hex credential and every other relevant
 * Registry/read/owner secret as forbiddenSecrets. This does not provision or
 * authenticate an owner; it only serves accepted active private booking data.
 */
export function createBookingSource(db,{enabled=false,secret,forbiddenSecrets=[]}={}){
 const configured=enabled===true&&hex(secret)&&Array.isArray(forbiddenSecrets)&&forbiddenSecrets.every(v=>typeof v==='string'&&v.length>0&&v.length<=4096)&&!forbiddenSecrets.includes(secret);
 const expected=configured?crypto.subtle.digest('SHA-256',encoder.encode(secret)):null;
 async function authenticate(request){
  check(configured,'booking_source_not_configured');
  check(request?.headers&&typeof request.headers.get==='function','booking_source_access_denied');
  check(!request.headers.has('Origin')&&![...request.headers.keys()].some(k=>k.toLowerCase().startsWith('sec-fetch-')),'booking_source_access_denied');
  const auth=request.headers.get('Authorization');check(typeof auth==='string'&&/^Bearer [a-f0-9]{64}$/.test(auth),'booking_source_access_denied');
  const supplied=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(auth.slice(7)))),wanted=new Uint8Array(await expected);let difference=0;for(let i=0;i<32;i++)difference|=supplied[i]^wanted[i];check(difference===0,'booking_source_access_denied');
  check(request.method==='GET','booking_source_method');
  const url=new URL(request.url),match=url.pathname.match(/^\/api\/internal\/bookings\/trips\/([a-z][a-z0-9-]{0,79})\/source$/);
  check(url.protocol==='https:'&&match&&!['constructor','prototype'].includes(match[1])&&!url.search&&!url.hash&&!url.username&&!url.password,'booking_source_invalid');
  check(request.body==null&&!request.headers.has('Transfer-Encoding')&&(!request.headers.has('Content-Length')||request.headers.get('Content-Length')==='0'),'booking_source_invalid');return match[1];
 }
 async function snapshot(trip){check(typeof db?.prepare==='function');const result=await db.prepare(jointSQL).bind(trip).all();check(result?.success===true&&Array.isArray(result.results));check(result.results.length!==0,'booking_source_missing');check(result.results.length===1);const row=copy(result.results[0]);active(row,trip);return row;}
 async function read(request){
  try{
   const trip=await authenticate(request),initial=await snapshot(trip),saved=await createBookingRecordsReader(db).load(trip);
   check(saved&&saved.mode==='active'&&saved.trip===trip&&saved.revision===initial.revision&&saved.version===initial.version&&saved.bookingDigest===initial.booking_digest&&saved.publicDigest===initial.public_digest&&saved.packetDigest===initial.packet_digest,'booking_source_stale');
   const projection=authority.prepare({trip,mode:saved.mode,revision:saved.revision,version:saved.version,sourceBinding:{workbook:saved.packet.context.source.workbook,manifestDigest:saved.packet.context.source.manifestDigest},bookingDigest:saved.bookingDigest,publicDigest:saved.publicDigest,sections:saved.packet.private.sections,families:saved.packet.private.families});
   const raw=JSON.stringify(projection);check(encoder.encode(raw).length<=MAX_BOOKING_BYTES,'booking_source_limit');
   // Final application await is ONE native booking/version+Registry snapshot,
   // after full packet integrity, original codecs, digest and wire validation.
   const latest=await snapshot(trip);check(JSON.stringify(latest)===JSON.stringify(initial),'booking_source_stale');return response(raw);
  }catch(error){const code=Object.hasOwn(statuses,error?.message)?error.message:'booking_source_unavailable';return response(JSON.stringify({v:1,ok:false,error:code}),statuses[code]||503);}
 }
 return {read};
}
