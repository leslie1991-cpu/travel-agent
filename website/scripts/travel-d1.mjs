// Owner-side management only. Never imported into the Worker/public assets.
import {readFile,writeFile,mkdir,chmod} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hashJSON} from '../worker/d1-store.mjs';
const NAME='emilie-travel-sync',id=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const check=(ok,code)=>{if(!ok)throw Error(code);};
export function managementClient({accountId,databaseId},apiToken,fetchImpl=fetch){
 check(/^[a-f0-9]{32}$/.test(accountId||'')&&(!databaseId||id(databaseId)),'invalid_target');
 check(typeof apiToken==='string'&&/^[-_A-Za-z0-9]{20,256}$/.test(apiToken),'invalid_credential');
 const root='https://api.cloudflare.com/client/v4/accounts/'+accountId+'/d1/database';
 async function call(suffix='',method='GET',body){
  const response=await fetchImpl(root+suffix,{method,redirect:'manual',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+apiToken,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  let value;try{value=await response.json();}catch{throw Error('invalid_management_response');}
  if(!response.ok||value?.success!==true)throw Error([401,403].includes(response.status)?'d1_permission_required':'d1_management_failed');return value.result;
 }
 async function metadata(){check(id(databaseId),'database_not_selected');const value=await call('/'+databaseId);check(value?.uuid===databaseId&&value.name===NAME,'database_target_mismatch');return value;}
 async function query(sql,params=[]){
  check(id(databaseId)&&typeof sql==='string'&&Array.isArray(params),'invalid_query');
  const result=await call('/'+databaseId+'/query','POST',{sql,params});
  check(Array.isArray(result)&&result.length===1&&result[0]?.success===true&&Array.isArray(result[0].results),'invalid_query_response');return result[0].results;
 }
 return {metadata,query,
  async findOrCreate(create=false){
   const all=await call('?per_page=100');check(Array.isArray(all),'invalid_database_list');const matches=all.filter(value=>value.name===NAME);check(matches.length<=1,'ambiguous_database');
   if(matches.length)return matches[0];check(create,'travel_database_missing');return call('','POST',{name:NAME});
  },
  // Read-only D1 adapter for checksum/readback. No simulated transactional batch.
  reader:{prepare(sql){return {values:[],bind(...values){return {...this,values};},async all(){return {success:true,results:await query(sql,this.values)};}};},batch(){throw Error('management_batch_not_supported');}}
 };
}
async function privateFile(file){
 const absolute=path.resolve(file),repo=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
 check(absolute!==repo&&!absolute.startsWith(repo+path.sep),'private_file_outside_repository_required');return absolute;
}
async function savePrivate(file,value){const target=await privateFile(file);await mkdir(path.dirname(target),{recursive:true,mode:0o700});await writeFile(target,JSON.stringify(value,null,2)+'\n',{mode:0o600});await chmod(target,0o600);}
function args(values){const result={};for(let i=0;i<values.length;i++){const key=values[i];check(/^--[a-z-]+$/.test(key),'invalid_arguments');if(key==='--create')result.create=true;else{check(i+1<values.length&&!values[i+1].startsWith('--'),'invalid_arguments');result[key.slice(2)]=values[++i];}}return result;}
async function credentials(file){const value=JSON.parse(await readFile(await privateFile(file),'utf8'));check(/^[a-f0-9]{32}$/.test(value.accountId||'')&&typeof value.apiToken==='string','invalid_credential_file');return value;}
export async function validatePreparedSnapshot(snapshot){
 check(snapshot.v===1&&Array.isArray(snapshot.services)&&snapshot.services.length>0&&snapshot.services.length<=100,'invalid_snapshot');
 const {decodeExpenseEvidence}=await import('./prepare-travel-sync.mjs');
 const {validateSeed}=await import('../worker/migrate.mjs');const seen=new Set();
 for(const item of snapshot.services){
  const key=item.trip+'/'+item.scope;check(!seen.has(key),'duplicate_service');seen.add(key);
  check(item.source&&item.source.hash===await hashJSON(item.source.evidence),'source_hash_mismatch');
  check(item.seedHash===await hashJSON(item.state),'seed_hash_mismatch');
  if(item.scope==='expenses'){
   check(item.source.evidence.kind==='google-expense-ledger','expense_source_invalid');
   const actual=await decodeExpenseEvidence(item.source.evidence.rows,item.trip);
   check(await hashJSON(actual)===item.seedHash,'expense_state_not_preserved');
  }else check(['google-results','unconfigured-results'].includes(item.source.evidence.kind)&&JSON.stringify(item.source.evidence.rows)===JSON.stringify(item.state?.rows),'result_rows_not_preserved');
  await validateSeed(item.trip,item.scope,item.state,{config:item.config,aliases:item.aliases||[]});
 }
 return snapshot;
}
export async function main(values){
 const [operation,...rest]=values,options=args(rest),credential=await credentials(options.credentials);
 if(operation==='connect'){
  check(options.config,'config_path_required');const discovered=await managementClient({accountId:credential.accountId},credential.apiToken).findOrCreate(options.create);
  check(id(discovered?.uuid)&&discovered.name===NAME,'database_target_mismatch');
  const config={v:1,accountId:credential.accountId,databaseId:discovered.uuid,databaseName:NAME};
  const client=managementClient(config,credential.apiToken);await client.metadata();
  // These are additive schemas in a newly selected, explicitly named database.
  for(const name of ['0001_app_state.sql','0002_sync_services.sql']){
   const source=await readFile(new URL('../worker/migrations/'+name,import.meta.url),'utf8');
   for(const sql of source.replace(/^--.*$/gm,'').split(';').map(value=>value.trim()).filter(Boolean))await client.query(sql);
  }
  await savePrivate(options.config,config);return {connected:true,databaseName:NAME,schemaInstalled:true,liveServiceActivated:false};
 }
 const config=JSON.parse(await readFile(await privateFile(options.config),'utf8'));check(config.v===1&&config.accountId===credential.accountId&&config.databaseName===NAME,'configuration_mismatch');
 const client=managementClient(config,credential.apiToken);await client.metadata();
 if(operation==='status'){
  const rows=await client.query('SELECT trip,scope,mode FROM app_sync_services ORDER BY trip,scope');return {databaseName:NAME,services:rows};
 }
 if(operation==='prepare'){
  const snapshot=JSON.parse(await readFile(await privateFile(options.snapshot),'utf8'));
  await validatePreparedSnapshot(snapshot);
  const {prepareSeed}=await import('../worker/migrate.mjs');const receipts=[];
  for(const item of snapshot.services){
   receipts.push(await prepareSeed(client.query,item.trip,item.scope,item.state,{sourceHash:item.source.hash,aliases:item.aliases||[],config:item.config}));
  }
  if(options.receipt)await savePrivate(options.receipt,{v:1,preparedAt:new Date().toISOString(),receipts});return {prepared:receipts.length,activated:false};
 }
 if(operation==='activate'){
  const proof=JSON.parse(await readFile(await privateFile(options.proof),'utf8'));check(proof.v===1&&Array.isArray(proof.trips),'invalid_freeze_proof');
  const {activateSeeds}=await import('../worker/migrate.mjs');const receipts=[];
  for(const item of proof.trips)receipts.push(await activateSeeds(client.query,item.trip,item.seeds,{freezeReceipt:item.freezeReceipt}));
  if(options.receipt)await savePrivate(options.receipt,{v:1,activatedAt:new Date().toISOString(),receipts});return {activated:receipts.length};
 }
 throw Error('unknown_operation');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main(process.argv.slice(2)).then(value=>console.log(JSON.stringify(value))).catch(error=>{console.error(/^[a-z_]+$/.test(error?.message||'')?error.message:'travel_d1_management_failed');process.exitCode=1;});
