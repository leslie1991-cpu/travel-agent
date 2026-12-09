// Existing eight-field expense defaults only. Authorization/rosters come from
// the owner's D1 Registry resolver, never from a browser-selected profile alone.
import createLedger from '../src/shared-expenses.js';
import createRates from '../src/expense-rates.js';
import {hashJSON} from './d1-store.mjs';
const ledger=createLedger(),rates=createRates(),encoder=new TextEncoder();
export const MAX_PREFERENCE_BYTES=4096,MAX_PREFERENCE_REQUEST_BYTES=8192,MAX_PREFERENCE_RECEIPTS=128;
const check=(ok,code='invalid_request')=>{if(!ok)throw Error(code);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const exact=(value,keys)=>check(object(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(','));
const identifier=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(value)&&!['constructor','prototype','__proto__'].includes(value);
const slug=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value)&&!['constructor','prototype'].includes(value);
const revision=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
function currency(code){try{ledger.digits(code);}catch{throw Error('invalid_request');}}
function fixedRate(value){try{rates.rateFromDecimal(value);}catch{throw Error('invalid_request');}}
function identities(trip,profile){check(slug(trip)&&identifier(profile));}
function trustedContext(value,trip,profile){
  exact(value,['authorized','trip','profile','people','accounts','currencies']);
  check(value.authorized===true&&value.trip===trip&&value.profile===profile,'access_denied');
  check(Array.isArray(value.people)&&value.people.length>0&&value.people.length<=1000&&Array.isArray(value.accounts)&&value.accounts.length>0&&value.accounts.length<=1000,'access_denied');
  const people=new Map(),accounts=new Map();
  for(const person of value.people){exact(person,['id','accountId']);check(identifier(person.id)&&identifier(person.accountId)&&!people.has(person.id),'access_denied');people.set(person.id,person);}
  for(const account of value.accounts){exact(account,['id','contactId']);check(identifier(account.id)&&identifier(account.contactId)&&!accounts.has(account.id),'access_denied');accounts.set(account.id,account);}
  check(people.has(profile)&&[...people.values()].every(person=>accounts.has(person.accountId))&&[...accounts.values()].every(account=>people.get(account.contactId)?.accountId===account.id),'access_denied');
  check(Array.isArray(value.currencies)&&value.currencies.length>0&&value.currencies.length<=200&&new Set(value.currencies).size===value.currencies.length&&value.currencies.includes('SGD'),'access_denied');
  for(const code of value.currencies)ledger.digits(code);
  return value;
}
export function validateExpenseDefaults(value,context=null){
  exact(value,['v','currency','payer','basis','network','rateMode','fee','fixedRates']);
  check(value.v===1);currency(value.currency);
  check(value.payer==='profile'||identifier(value.payer));
  check(['person','account'].includes(value.basis)&&['mastercard','visa'].includes(value.network)&&['card','fixed'].includes(value.rateMode));
  check(typeof value.fee==='string'&&/^\d+(?:\.\d{1,2})?$/.test(value.fee)&&Number(value.fee)<=100);
  check(object(value.fixedRates)&&Object.keys(value.fixedRates).length<=199);
  const fixedRates={};for(const code of Object.keys(value.fixedRates).sort()){
    currency(code);check(code!=='SGD');fixedRate(value.fixedRates[code]);
    if(context)check(context.currencies.includes(code));fixedRates[code]=value.fixedRates[code];
  }
  if(context)check(context.currencies.includes(value.currency)&&(value.payer==='profile'||context.people.some(person=>person.id===value.payer)));
  check(value.rateMode!=='fixed'||value.currency==='SGD'||Object.hasOwn(fixedRates,value.currency),'defaults_fixed');
  const result={v:1,currency:value.currency,payer:value.payer,basis:value.basis,network:value.network,rateMode:value.rateMode,fee:value.fee,fixedRates};
  check(encoder.encode(JSON.stringify(result)).length<=MAX_PREFERENCE_BYTES,'limit');return result;
}
async function rows(db,sql,params=[]){const reply=await db.prepare(sql).bind(...params).all();check(reply?.success===true&&Array.isArray(reply.results),'preferences_unavailable');return reply.results;}
export function createPreferenceStore(db){
  check(db&&typeof db.prepare==='function'&&typeof db.batch==='function','preferences_unavailable');
  async function load(trip,profile){
    identities(trip,profile);
    const found=await rows(db,'SELECT s.mode,p.revision,p.value_json,p.value_hash FROM app_preference_services s LEFT JOIN app_expense_preferences p ON p.trip=s.trip AND p.profile=? WHERE s.trip=?',[profile,trip]);
    check(found.length<=1,'preferences_unavailable');const row=found[0];
    check(row&&row.mode!=='prepared','preferences_not_active');check(row.mode!=='paused','migration_paused');check(row.mode==='active','preferences_unavailable');
    if(row.revision===null)return{revision:null,preferences:null};
    check(revision(row.revision)&&typeof row.value_json==='string'&&encoder.encode(row.value_json).length<=MAX_PREFERENCE_BYTES,'preferences_unavailable');
    let value;try{value=validateExpenseDefaults(JSON.parse(row.value_json));}catch{throw Error('preferences_unavailable');}
    check(await hashJSON(value)===row.value_hash,'preferences_unavailable');return{revision:row.revision,preferences:value};
  }
  async function receipt(trip,profile,id){const found=await rows(db,'SELECT request_hash,accepted_revision,changed FROM app_preference_requests WHERE trip=? AND profile=? AND request_id=?',[trip,profile,id]);check(found.length<=1,'preferences_unavailable');return found[0];}
  function acknowledge(current,saved,id,digest,replayed){
    check(saved.request_hash===digest,'request_conflict');check(revision(saved.accepted_revision)&&current.revision!==null&&saved.accepted_revision<=current.revision&&[0,1].includes(saved.changed),'preferences_unavailable');
    return{...current,receipt:{id,acceptedRevision:saved.accepted_revision,replayed,changed:saved.changed===1}};
  }
  async function save(trip,profile,request){
    identities(trip,profile);exact(request,['id','revision','preferences']);check(identifier(request.id)&&(request.revision===null||revision(request.revision)));
    const preferences=validateExpenseDefaults(request.preferences),digest=await hashJSON({trip,profile,revision:request.revision,preferences}),current=await load(trip,profile),prior=await receipt(trip,profile,request.id);
    if(prior)return acknowledge(await load(trip,profile),prior,request.id,digest,true);
    check(current.revision===request.revision,'preferences_stale');
    const nextRevision=current.revision===null?0:current.revision+1;check(revision(nextRevision),'limit');
    const changed=JSON.stringify(current.preferences)!==JSON.stringify(preferences),token=crypto.randomUUID(),valueHash=await hashJSON(preferences);
    const ready=request.revision===null?'NOT EXISTS(SELECT 1 FROM app_expense_preferences WHERE trip=? AND profile=?)':'EXISTS(SELECT 1 FROM app_expense_preferences WHERE trip=? AND profile=? AND revision=?)';
    const params=[token,trip,trip,profile,...(request.revision===null?[]:[request.revision]),trip,profile,request.id];
    const statements=[
      db.prepare('INSERT INTO app_preference_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM app_preference_services WHERE trip=? AND mode=\'active\') AND '+ready+' AND NOT EXISTS(SELECT 1 FROM app_preference_requests WHERE trip=? AND profile=? AND request_id=?) THEN 1 ELSE 0 END').bind(...params),
      db.prepare('INSERT INTO app_expense_preferences(trip,profile,revision,value_json,value_hash) VALUES(?,?,?,?,?) ON CONFLICT(trip,profile) DO UPDATE SET revision=excluded.revision,value_json=excluded.value_json,value_hash=excluded.value_hash').bind(trip,profile,nextRevision,JSON.stringify(preferences),valueHash),
      db.prepare('INSERT INTO app_preference_requests(trip,profile,request_id,request_hash,accepted_revision,changed) VALUES(?,?,?,?,?,?)').bind(trip,profile,request.id,digest,nextRevision,changed?1:0),
      db.prepare('DELETE FROM app_preference_requests WHERE trip=? AND profile=? AND sequence NOT IN(SELECT sequence FROM app_preference_requests WHERE trip=? AND profile=? ORDER BY sequence DESC LIMIT 128)').bind(trip,profile,trip,profile),
      db.prepare('DELETE FROM app_preference_guards WHERE token=?').bind(token)
    ];
    try{
      const results=await db.batch(statements);check(Array.isArray(results)&&results.length===statements.length&&results.every(result=>result?.success===true),'save_unknown');
    }catch(error){
      // A lost response may already have committed. Reconcile the exact ID;
      // never repeat an uncertain batch or return the old receipt's value.
      const accepted=await receipt(trip,profile,request.id),latest=await load(trip,profile);
      if(accepted)return acknowledge(latest,accepted,request.id,digest,true);
      if(String(error?.message).includes('app_preferences_cas')||latest.revision!==request.revision)throw Error('preferences_stale');throw Error('save_unknown');
    }
    const accepted=await receipt(trip,profile,request.id),latest=await load(trip,profile);check(accepted,'save_unknown');return acknowledge(latest,accepted,request.id,digest,false);
  }
  return{load,save};
}
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
async function bodyFor(request){
  check(request.headers.get('content-type')?.split(';')[0].trim()==='application/json');
  const length=request.headers.get('content-length');check(length===null||/^\d+$/.test(length)&&Number(length)<=MAX_PREFERENCE_REQUEST_BYTES,'limit');
  const reader=request.body?.getReader();check(reader);let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_PREFERENCE_REQUEST_BYTES){await reader.cancel();throw Error('limit');}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('invalid_request');}
}
export async function handlePreferences(request,{trip,store,resolveContext}){
  try{
    check(slug(trip));const url=new URL(request.url),write=request.method==='POST';
    check(request.method==='GET'||write,'method_not_allowed');
    // This is enforced here even when the outer router already checked it.
    check(request.headers.get('sec-fetch-site')!=='cross-site'&&(!request.headers.has('origin')||request.headers.get('origin')===url.origin),'same_origin_required');
    let profile,body;
    if(write){check(!url.search);body=await bodyFor(request);exact(body,['v','trip','profile','id','revision','preferences']);check(body.v===1&&body.trip===trip);profile=body.profile;}
    else{check([...url.searchParams.keys()].join(',')==='profile');profile=url.searchParams.get('profile');}
    identities(trip,profile);check(typeof resolveContext==='function','access_denied');
    const context=trustedContext(await resolveContext(request,{trip,profile,write}),trip,profile);
    let result;if(write){const preferences=validateExpenseDefaults(body.preferences,context);result=await store.save(trip,profile,{id:body.id,revision:body.revision,preferences});}else result=await store.load(trip,profile);
    if(result.preferences!==null)validateExpenseDefaults(result.preferences,context);
    return json({v:1,ok:true,trip,profile,...result});
  }catch(error){
    const code=error?.message,status={invalid_request:400,defaults_fixed:400,limit:413,access_denied:403,same_origin_required:403,method_not_allowed:405,preferences_not_active:404,migration_paused:503,preferences_stale:409,request_conflict:409,save_unknown:503}[code];
    return json({v:1,ok:false,error:status?code:'preferences_unavailable'},status||503);
  }
}
