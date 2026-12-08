import createExpenseLedger from '../src/shared-expenses.js';
import {hashJSON,MAX_STATE_BYTES} from './d1-store.mjs';
const engine=createExpenseLedger(),encoder=new TextEncoder();
// A stored document can use the full state budget. Its public envelope adds
// context/receipt fields; keep that allowance below the client's 3 MiB ceiling.
const MAX_RESPONSE_BYTES=MAX_STATE_BYTES+8192;
const TYPES=['person','group','expense','void','refund','partial_void','payment','reverse','resolve_rate'];
const ERRORS=new Set(['access','ledger','busy','save_unknown','invalid','amount','currency','description','participants','percent','exact','shares','split','group','name','date','refund','payment','stale','reset','conflict','group_locked','group_history','limit','rate_quote','fx']);
const check=(ok,code='invalid')=>{if(!ok)throw Error(code);};
const identifier=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(value);
function exact(value,required,optional=[]){check(value&&typeof value==='object'&&!Array.isArray(value)&&required.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>required.includes(key)||optional.includes(key)));}
function bounded(value,limit=MAX_STATE_BYTES){const raw=JSON.stringify(value);check(typeof raw==='string');check(encoder.encode(raw).length<=limit,'limit');return raw;}
function configFor(trip,config){
 check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip),'access');exact(config,['people','currency','currencies']);
 check(Array.isArray(config.people)&&config.people.length>0&&config.people.length<=200,'participants');config.people.forEach(person=>exact(person,['id','name']));
 const initial=engine.initial(trip,config.people);engine.digits(config.currency);
 check(Array.isArray(config.currencies)&&config.currencies.length>0&&config.currencies.length<=12&&new Set(config.currencies).size===config.currencies.length&&config.currencies.includes('SGD')&&config.currencies.includes(config.currency),'currency');config.currencies.forEach(engine.digits);
 return initial;
}
function migration(value){
 if(value===null)return null;exact(value,['id','hash','actor','at']);
 check(identifier(value.id)&&typeof value.hash==='string'&&/^[a-f0-9]{64}$/.test(value.hash)&&typeof value.actor==='string'&&/^(?:family-link|self-reported:[A-Za-z0-9][A-Za-z0-9_-]{0,99})$/.test(value.actor)&&typeof value.at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.at)&&!Number.isNaN(Date.parse(value.at))&&new Date(value.at).toISOString()===value.at,'ledger');return value;
}
function record(value,trip){
 check(value&&Number.isSafeInteger(value.revision)&&value.revision>=0,'ledger');exact(value.state,['ledger','migration']);
 try{engine.validate(value.state.ledger);check(value.state.ledger.tripId===trip);migration(value.state.migration);}catch{throw Error('ledger');}return value;
}
function roster(ledger,initial){check(JSON.stringify(ledger.people.map(person=>person.id).sort())===JSON.stringify(initial.people.map(person=>person.id).sort()),'participants');}
function actor(profile,ledger){if(profile===undefined)return 'family-link';check(identifier(profile)&&ledger.people.some(person=>person.id===profile));return 'self-reported:'+profile;}
function receipt(value){return {id:value.id,hash:value.hash};}
function empty(ledger){return ledger.revision===0&&!ledger.expenses.length&&!ledger.payments.length&&!ledger.audit.length&&!ledger.requests.length;}
async function commit(store,trip,loaded,state){
 bounded(state);let saved;try{saved=await store.commit('expenses',trip,loaded.revision,state);}catch(error){if(['stale','invalid','limit'].includes(error&&error.message))throw error;throw Error('save_unknown');}
 try{record(saved,trip);check(saved.revision===(loaded.revision===null?0:loaded.revision+1)&&JSON.stringify(saved.state)===JSON.stringify(state));}catch{throw Error('save_unknown');}return saved;
}
async function bodyFor(request){
 check(!new URL(request.url).search);check(/^text\/plain(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||''));
 const length=request.headers.get('content-length');if(length!==null)check(/^\d+$/.test(length)&&Number(length)<=MAX_STATE_BYTES,'limit');
 // Bound streamed requests too; Content-Length is not a trusted size limit.
 check(request.body&&typeof request.body.getReader==='function');const reader=request.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;check(size<=MAX_STATE_BYTES,'limit');parts.push(value);}}catch(error){try{await reader.cancel();}catch{}throw error;}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('invalid');}
}
function response(value,status=200){return new Response(bounded(value,MAX_RESPONSE_BYTES),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
export async function handleExpenses(request,{trip,config,store}){
 try{
  const initial=configFor(trip,config);check(store&&typeof store.load==='function'&&typeof store.commit==='function','ledger');
  if(request.method==='GET'){
   const query=new URL(request.url).searchParams;check([...query.keys()].length===2&&query.getAll('v').length===1&&query.getAll('trip').length===1&&query.get('v')==='1'&&query.get('trip')===trip);
   let loaded=await store.load('expenses',trip);
   if(!loaded){try{loaded=await commit(store,trip,{revision:null},{ledger:initial,migration:null});}catch(error){if(error.message!=='stale')throw error;loaded=await store.load('expenses',trip);}}
   loaded=record(loaded,trip);return response({v:1,ok:true,state:loaded.state.ledger,currency:config.currency,currencies:config.currencies});
  }
  if(request.method!=='POST')return response({v:1,ok:false,error:'invalid'},405);
  const body=await bodyFor(request),importing=body&&body.action==='import';exact(body,importing?['v','trip','action','migration']:['v','trip','request'],['profile']);check(body.v===1&&body.trip===trip);if(body.profile!==undefined)check(identifier(body.profile));
  if(importing){exact(body.migration,['id','revision','state']);check(identifier(body.migration.id)&&body.migration.revision===0);engine.validate(body.migration.state);check(body.migration.state.tripId===trip);roster(body.migration.state,initial);}
  else{exact(body.request,['id','revision','type','payload'],['resetEpoch']);check(identifier(body.request.id)&&Number.isSafeInteger(body.request.revision)&&body.request.revision>=0&&TYPES.includes(body.request.type)&&body.request.payload&&typeof body.request.payload==='object'&&!Array.isArray(body.request.payload));}
  const loadedValue=await store.load('expenses',trip),loaded=loadedValue?record(loadedValue,trip):{revision:null,state:{ledger:initial,migration:null}},who=actor(body.profile,loaded.state.ledger);
  if(importing){
   check(body.migration.state.resetEpoch===loaded.state.ledger.resetEpoch,'reset');
   const hash=await hashJSON(body.migration.state),id=body.migration.id;
   if(loaded.state.migration){check(loaded.state.migration.id===id&&loaded.state.migration.hash===hash,'conflict');return response({v:1,ok:true,state:loaded.state.ledger,migration:receipt(loaded.state.migration)});}
   check(empty(loaded.state.ledger),'conflict');const metadata={id,hash,actor:who,at:new Date().toISOString()},next={ledger:body.migration.state,migration:metadata};
   let saved;try{saved=await commit(store,trip,loaded,next);}catch(error){
    if(error.message!=='stale')throw error;
    const latest=record(await store.load('expenses',trip),trip);check(latest.state.migration&&latest.state.migration.id===id&&latest.state.migration.hash===hash,'stale');saved=latest;
   }
   return response({v:1,ok:true,state:saved.state.ledger,migration:receipt(saved.state.migration)});
  }
  const next=engine.apply(loaded.state.ledger,body.request,who,new Date().toISOString());
  if(next.revision===loaded.state.ledger.revision)return response({v:1,ok:true,state:loaded.state.ledger});
  let saved;try{saved=await commit(store,trip,loaded,{ledger:next,migration:loaded.state.migration});}catch(error){
   if(error.message!=='stale')throw error;
   const latest=record(await store.load('expenses',trip),trip),replay=engine.apply(latest.state.ledger,body.request,who,new Date().toISOString());check(replay.revision===latest.state.ledger.revision,'stale');saved=latest;
  }
  return response({v:1,ok:true,state:saved.state.ledger});
 }catch(error){return response({v:1,ok:false,error:ERRORS.has(error&&error.message)?error.message:'ledger'});}
}
