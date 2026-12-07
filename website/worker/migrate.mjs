// Private, offline/management migration helpers. Never imported by the HTTP router.
import {readFile} from 'node:fs/promises';
import createExpenseLedger from '../src/shared-expenses.js';
import {createD1Store,hashJSON,MAX_STATE_BYTES} from './d1-store.mjs';
import {handleExpenses} from './expenses.mjs';
import {handleQuiz,handleVotes} from './results.mjs';
const SCOPES=['expenses','quiz','votes-lunch','votes-dinner'],engine=createExpenseLedger(),encoder=new TextEncoder();
const check=(ok,code='migration_invalid')=>{if(!ok)throw Error(code);};
const slug=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value),hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const recordId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(value);
function exact(value,keys,optional=[]){check(value&&typeof value==='object'&&!Array.isArray(value)&&keys.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>keys.includes(key)||optional.includes(key)));}
function identity(trip,scope){check(slug(trip)&&SCOPES.includes(scope));}
function aliasesFor(trip,aliases){check(Array.isArray(aliases)&&aliases.length<=30&&aliases.every(alias=>slug(alias)&&alias!==trip)&&new Set(aliases).size===aliases.length);return aliases.slice();}
function timestamp(value){check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T.*Z$/.test(value)&&Number.isFinite(Date.parse(value)));}
function fingerprint(value){check(typeof value==='string'&&/^[1-9]\d{0,6}:[a-z0-9]{1,7}:[a-z0-9]{1,7}$/.test(value));}
function rawJSON(state){
 let raw;try{raw=JSON.stringify(state);}catch{throw Error('migration_invalid');}check(typeof raw==='string');check(encoder.encode(raw).length<=MAX_STATE_BYTES,'limit');
 // Input comes from frozen JSON files. Refuse values that JSON would silently drop.
 function inspect(value,seen=new Set(),depth=0){
  check(depth<=100);if(value===null||typeof value==='string'||typeof value==='boolean')return;
  if(typeof value==='number'){check(Number.isFinite(value));return;}
  check(value&&typeof value==='object'&&!seen.has(value));const proto=Object.getPrototypeOf(value);check(Array.isArray(value)||proto===Object.prototype||proto===null);seen.add(value);
  if(Array.isArray(value)){check(Object.keys(value).length===value.length);for(let i=0;i<value.length;i++){check(Object.hasOwn(value,i));inspect(value[i],seen,depth+1);}}
  else for(const key of Object.keys(value)){const descriptor=Object.getOwnPropertyDescriptor(value,key);check(Object.hasOwn(descriptor,'value'));inspect(descriptor.value,seen,depth+1);}seen.delete(value);
 }
 inspect(state);return raw;
}
export async function validateSeed(trip,scope,state,{config,aliases=[]}={}){
 identity(trip,scope);aliases=aliasesFor(trip,aliases);rawJSON(state);
 if(scope==='expenses'){
  exact(state,['ledger','migration']);engine.validate(state.ledger);check(state.ledger.tripId===trip);
  if(state.migration!==null){exact(state.migration,['id','hash','actor','at']);check(recordId(state.migration.id)&&hash(state.migration.hash)&&typeof state.migration.actor==='string'&&/^(?:family-link|self-reported:[A-Za-z0-9][A-Za-z0-9_-]{0,99})$/.test(state.migration.actor));timestamp(state.migration.at);check(new Date(state.migration.at).toISOString()===state.migration.at);}
 }else{
  exact(state,['v','rows']);check(state.v===1&&Array.isArray(state.rows)&&state.rows.length<=2000);const seen=new Set();
  for(const row of state.rows){
   check(Array.isArray(row)&&row.length===(scope==='quiz'?11:9));let key;
   if(scope==='quiz'){
    const [sourceTrip,player,quiz,fp,attempt,revision,answered,complete,score,at,digest]=row;
    check(slug(sourceTrip)&&slug(player)&&slug(quiz));fingerprint(fp);
    check(typeof attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(attempt)&&Number.isSafeInteger(revision)&&revision>=1&&Number.isInteger(answered)&&answered>=1&&answered<=10&&complete===(answered===10)&&(complete?Number.isInteger(score)&&score>=0&&score<=10:score==='')&&hash(digest));timestamp(at);key=JSON.stringify([sourceTrip,player,quiz,fp,attempt]);
   }else{
    const [sourceTrip,date,fp,player,choice,revision,request,digest,at]=row;
    check(slug(sourceTrip)&&slug(player)&&typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date);fingerprint(fp);
    let selections=choice;if(choice===''||choice===null)selections=[];else if(typeof choice==='string'&&choice.startsWith('[')){try{selections=JSON.parse(choice);}catch{throw Error('migration_invalid');}}else if(typeof choice==='string')selections=[choice];
    check(Array.isArray(selections)&&selections.length<=100&&selections.every(slug)&&new Set(selections).size===selections.length&&Number.isSafeInteger(revision)&&revision>=1&&typeof request==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(request)&&hash(digest));timestamp(at);key=JSON.stringify([sourceTrip,date,fp,player]);
   }
   check(!seen.has(key));seen.add(key);
  }
 }
 if(config!==undefined){
  const store={load:async()=>({revision:0,state}),commit:async()=>{throw Error('migration_read_only');}};let response;
  if(scope==='expenses')response=await handleExpenses(new Request('https://migration.invalid/?v=1&trip='+trip),{trip,config,store});
  else if(scope==='quiz')response=await handleQuiz(new Request('https://migration.invalid/?v=2&trip='+trip),{trip,config:{...config,aliases},store});
  else response=await handleVotes(new Request('https://migration.invalid/?v=2&trip='+trip),{trip,meal:scope.slice(6),config:{...config,aliases},store});
  check((await response.json()).ok===true,'migration_validation_failed');
 }
 return state;
}
async function rows(query,sql,params=[]){check(typeof query==='function');const result=await query(sql,params);check(Array.isArray(result),'migration_query');return result;}
export async function installSchema(query){
 for(const file of ['0001_app_state.sql','0002_sync_services.sql']){
  const source=await readFile(new URL('./migrations/'+file,import.meta.url),'utf8');
  // These fixed migrations contain CREATE statements and line comments only.
  for(const statement of source.replace(/--[^\n]*/g,'').split(';').map(value=>value.trim()).filter(Boolean))await rows(query,statement);
 }
}
function loader(query){return createD1Store({prepare:sql=>({bind:(...params)=>({all:async()=>({success:true,results:await rows(query,sql,params)})})}),batch:async()=>{throw Error('migration_read_only');}});}
async function service(query,trip,scope){
 const found=await rows(query,'SELECT trip,scope,mode,seed_hash,source_hash,aliases_json,prepared_at,activated_at FROM app_sync_services WHERE trip=? AND scope=?',[trip,scope]);check(found.length<=1,'migration_conflict');return found[0]||null;
}
async function head(query,trip,scope){
 const found=await rows(query,'SELECT revision,version,sha256,byte_length,chunk_count FROM app_state_heads WHERE trip=? AND scope=?',[trip,scope]);check(found.length<=1,'migration_conflict');return found[0]||null;
}
function matches(value,seed,mode){return value&&value.trip===seed.trip&&value.scope===seed.scope&&value.mode===mode&&value.seed_hash===seed.seedHash&&value.source_hash===seed.sourceHash&&value.aliases_json===JSON.stringify(seed.aliases);}
function split(raw){const bytes=encoder.encode(raw),parts=[],decoder=new TextDecoder('utf-8',{fatal:true});for(let start=0;start<bytes.length;){let end=Math.min(start+65536,bytes.length);while(end<bytes.length&&(bytes[end]&192)===128)end--;parts.push(decoder.decode(bytes.subarray(start,end)));start=end;}return {parts,bytes:bytes.length};}
function preparationGuard(seed){return [seed.trip,seed.scope,seed.seedHash,seed.sourceHash,JSON.stringify(seed.aliases)];}
const PREPARED="EXISTS(SELECT 1 FROM app_sync_services WHERE trip=? AND scope=? AND mode='prepared' AND seed_hash=? AND source_hash=? AND aliases_json=?)";
function manifest(trip,scope,seedHash,sourceHash,aliases){return {trip,scope,seedHash,sourceHash,aliases};}
export async function prepareSeed(query,trip,scope,state,{sourceHash,aliases=[],config}={}){
 await validateSeed(trip,scope,state,{config,aliases});check(hash(sourceHash));aliases=aliasesFor(trip,aliases);
 const raw=rawJSON(state),seedHash=await hashJSON(state),seed=manifest(trip,scope,seedHash,sourceHash,aliases),version='seed-'+seedHash,{parts,bytes}=split(raw);
 let installed=await service(query,trip,scope),existing=await head(query,trip,scope);
 check(!installed||matches(installed,seed,'prepared'),'migration_conflict');
 if(existing)check(installed&&existing.revision===0&&existing.version===version&&existing.sha256===seedHash&&existing.byte_length===bytes&&existing.chunk_count===parts.length,'migration_conflict');
 if(!installed){
  await rows(query,"INSERT INTO app_sync_services(trip,scope,mode,seed_hash,source_hash,aliases_json,prepared_at,activated_at) SELECT ?,?,'prepared',?,?,?,?,NULL WHERE NOT EXISTS(SELECT 1 FROM app_state_heads WHERE trip=? AND scope=?) ON CONFLICT(trip,scope) DO NOTHING RETURNING trip",[trip,scope,seedHash,sourceHash,JSON.stringify(aliases),new Date().toISOString(),trip,scope]);
  installed=await service(query,trip,scope);check(matches(installed,seed,'prepared'),'migration_conflict');
 }
 for(let position=0;position<parts.length;position++){
  await rows(query,'INSERT INTO app_state_chunks(scope,trip,version,position,data) SELECT ?,?,?,?,? WHERE '+PREPARED+' AND NOT EXISTS(SELECT 1 FROM app_state_heads WHERE trip=? AND scope=? AND (revision<>0 OR version<>? OR sha256<>? OR byte_length<>? OR chunk_count<>?)) ON CONFLICT(scope,trip,version,position) DO NOTHING RETURNING position',[scope,trip,version,position,parts[position],...preparationGuard(seed),trip,scope,version,seedHash,bytes,parts.length]);
  const checked=await rows(query,'SELECT data FROM app_state_chunks WHERE scope=? AND trip=? AND version=? AND position=? AND '+PREPARED,[scope,trip,version,position,...preparationGuard(seed)]);
  check(checked.length===1&&checked[0].data===parts[position],'migration_conflict');
 }
 const count=await rows(query,'SELECT COUNT(*) AS n FROM app_state_chunks WHERE scope=? AND trip=? AND version=?',[scope,trip,version]);check(count.length===1&&Number(count[0].n)===parts.length,'migration_conflict');
 // No replacing/updating a head: publication is the final INSERT only.
 await rows(query,'INSERT INTO app_state_heads(scope,trip,revision,version,sha256,byte_length,chunk_count) SELECT ?,?,0,?,?,?,? WHERE '+PREPARED+' AND (SELECT COUNT(*) FROM app_state_chunks WHERE scope=? AND trip=? AND version=?)=? ON CONFLICT(scope,trip) DO NOTHING RETURNING scope',[scope,trip,version,seedHash,bytes,parts.length,...preparationGuard(seed),scope,trip,version,parts.length]);
 existing=await head(query,trip,scope);check(existing&&existing.revision===0&&existing.version===version&&existing.sha256===seedHash&&existing.byte_length===bytes&&existing.chunk_count===parts.length,'migration_conflict');
 const loaded=await loader(query).load(scope,trip);check(loaded&&loaded.revision===0&&JSON.stringify(loaded.state)===raw&&await hashJSON(loaded.state)===seedHash,'migration_verification');
 check(matches(await service(query,trip,scope),seed,'prepared'),'migration_conflict');return seed;
}
function seedManifest(trip,value){
 exact(value,['trip','scope','seedHash','sourceHash','aliases']);identity(trip,value.scope);check(value.trip===trip&&hash(value.seedHash)&&hash(value.sourceHash));return manifest(trip,value.scope,value.seedHash,value.sourceHash,aliasesFor(trip,value.aliases));
}
export async function activateSeeds(query,trip,input,{freezeReceipt}={}){
 check(slug(trip)&&Array.isArray(input)&&input.length>0&&input.length<=4);const seeds=input.map(value=>seedManifest(trip,value));check(new Set(seeds.map(seed=>seed.scope)).size===seeds.length);
 exact(freezeReceipt,['trip','sources']);check(freezeReceipt.trip===trip);exact(freezeReceipt.sources,seeds.map(seed=>seed.scope));for(const seed of seeds)check(freezeReceipt.sources[seed.scope]===seed.sourceHash,'migration_freeze');
 const installed=[];for(const seed of seeds)installed.push(await service(query,trip,seed.scope));
 if(installed.every((value,index)=>matches(value,seeds[index],'active'))){for(const seed of seeds)check(await loader(query).load(seed.scope,trip),'migration_verification');return {trip,scopes:seeds.map(seed=>seed.scope),mode:'active'};}
 check(installed.every((value,index)=>matches(value,seeds[index],'prepared')),'migration_conflict');
 const bindings=[];
 for(const seed of seeds){const current=await head(query,trip,seed.scope);check(current&&current.revision===0&&current.version==='seed-'+seed.seedHash&&current.sha256===seed.seedHash,'migration_verification');const loaded=await loader(query).load(seed.scope,trip);check(loaded&&await hashJSON(loaded.state)===seed.seedHash,'migration_verification');bindings.push(seed.scope,seed.seedHash,seed.sourceHash,JSON.stringify(seed.aliases),current.version,current.byte_length,current.chunk_count);}
 const now=new Date().toISOString(),values=seeds.map(()=>'(?,?,?,?,?,?,?)').join(',');
 const sql="WITH expected(scope,seed_hash,source_hash,aliases_json,version,byte_length,chunk_count) AS MATERIALIZED (VALUES "+values+"), ready AS MATERIALIZED (SELECT e.scope FROM expected e JOIN app_sync_services s ON s.trip=? AND s.scope=e.scope AND s.mode='prepared' AND s.seed_hash=e.seed_hash AND s.source_hash=e.source_hash AND s.aliases_json=e.aliases_json JOIN app_state_heads h ON h.trip=s.trip AND h.scope=s.scope AND h.revision=0 AND h.version=e.version AND h.sha256=e.seed_hash AND h.byte_length=e.byte_length AND h.chunk_count=e.chunk_count WHERE (SELECT COUNT(*) FROM app_state_chunks c WHERE c.scope=h.scope AND c.trip=h.trip AND c.version=h.version)=h.chunk_count) UPDATE app_sync_services SET mode='active',activated_at=? WHERE trip=? AND scope IN(SELECT scope FROM ready) AND (SELECT COUNT(*) FROM ready)=? RETURNING trip,scope,mode,seed_hash,source_hash,aliases_json,prepared_at,activated_at";
 const updated=await rows(query,sql,[...bindings,trip,now,trip,seeds.length]);
 check(updated.length===seeds.length&&seeds.every(seed=>updated.filter(value=>matches(value,seed,'active')&&value.activated_at===now).length===1),'migration_activation_unknown');
 for(const seed of seeds)check(matches(await service(query,trip,seed.scope),seed,'active'),'migration_activation_unknown');
 return {trip,scopes:seeds.map(seed=>seed.scope),mode:'active'};
}
