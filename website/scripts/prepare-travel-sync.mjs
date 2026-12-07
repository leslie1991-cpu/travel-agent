// Converts a private, freshly read source observation into a lossless D1 seed.
// This does not freeze writers, activate a service, or change a Google Sheet.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {hashJSON} from '../worker/d1-store.mjs';
import {validateSeed} from '../worker/migrate.mjs';
const headers={
 quiz:['Trip ID','Player ID','Quiz ID','Fingerprint','Attempt ID','Revision','Answered','Complete','Score','Updated at','Payload hash'],
 'votes-lunch':['Trip ID','Lunch date','Fingerprint','Player ID','Choice ID','Revision','Request ID','Payload hash','Updated at'],
 'votes-dinner':['Trip ID','Dinner date','Fingerprint','Player ID','Choice ID','Revision','Request ID','Payload hash','Updated at'],
 expenses:['Kind','Trip','Revision','SHA256','Index','Data']
};
const check=(ok,code)=>{if(!ok)throw Error(code);};
function expenseState(rows,trip){
 check(Array.isArray(rows)&&rows.length>=3&&rows.length<=103&&JSON.stringify(rows[0])===JSON.stringify(headers.expenses),'expense_source_invalid');
 const metadata=rows[1];check(metadata.length===6&&metadata[0]==='ledger'&&metadata[1]===trip&&Number.isSafeInteger(metadata[2])&&metadata[2]>=0&&/^[a-f0-9]{64}$/.test(metadata[3])&&Number.isSafeInteger(metadata[4])&&metadata[4]===rows.length-2&&((typeof metadata[5]==='string'&&/^\d+$/.test(metadata[5]))||(Number.isSafeInteger(metadata[5])&&metadata[5]>0)),'expense_source_invalid');
 const chunks=[];for(let i=2;i<rows.length;i++){const row=rows[i];check(row.length===6&&row[0]==='chunk'&&row[1]===trip&&row[2]===metadata[2]&&row[3]===metadata[3]&&row[4]===i-2&&typeof row[5]==='string'&&row[5].startsWith('j:')&&row[5].length<=30000,'expense_source_invalid');chunks.push(row[5].slice(2));}
 const raw=chunks.join('');check(raw.length===Number(metadata[5]),'expense_source_invalid');return {raw,hash:metadata[3],revision:metadata[2]};
}
export async function decodeExpenseEvidence(rows,trip){
 const parsed=expenseState(rows,trip),bytes=new TextEncoder().encode(parsed.raw),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');check(digest===parsed.hash,'expense_source_checksum');
 const envelope=JSON.parse(parsed.raw);check(Object.keys(envelope).sort().join(',')==='migration,state,storageVersion'&&envelope.storageVersion===1&&envelope.state?.revision===parsed.revision,'expense_source_invalid');
 return {ledger:envelope.state,migration:envelope.migration};
}
export async function prepareSnapshot(observation,{aliases={}}={}){
 check(observation?.v===1&&Array.isArray(observation.snapshots)&&observation.publicData?.sourceVerified===true&&Array.isArray(observation.publicData.registry),'source_observation_invalid');
 check(typeof observation.readAt==='string'&&Number.isFinite(Date.parse(observation.readAt)),'source_observation_invalid');
 const services=[],seen=new Set();
 for(const source of observation.snapshots){
  check(/^[a-z][a-z0-9-]{0,79}$/.test(source.trip)&&!seen.has(source.trip),'source_observation_invalid');seen.add(source.trip);
  const data=observation.publicData.trips[source.trip],entry=observation.publicData.registry.find(item=>item.key===source.trip);check(data&&entry&&source.tables,'source_observation_invalid');
  const overview=data.sections?.overview;check(overview&&Array.isArray(overview.participants),'source_observation_invalid');
  for(const [scope,tab]of [['expenses','Shared Expenses'],['quiz','Quiz Results'],['votes-lunch','Lunch Votes'],['votes-dinner','Dinner Votes']]){
   const rows=source.tables[tab];let state,config,evidence;
   if(scope==='expenses'){
    state=await decodeExpenseEvidence(rows,source.trip);
    const currency=overview.sharedExpenses?.currency||'SGD';config={people:overview.participants.map(person=>({id:person.id,name:person.name})),currency,currencies:[...new Set(['SGD',currency])]};evidence={kind:'google-expense-ledger',headers:rows[0],rows};
   }else{
    const configured=scope==='quiz'?Boolean(overview.quiz?.sync?.endpoint):Boolean(overview[scope==='votes-lunch'?'lunchVoting':'dinnerVoting']?.endpoint);
    if(rows===null){check(!configured,'configured_results_tab_missing');state={v:1,rows:[]};evidence={kind:'unconfigured-results',headers:headers[scope],rows:[]};}
    else{check(Array.isArray(rows)&&rows.length>=1&&rows.length<=2001&&JSON.stringify(rows[0])===JSON.stringify(headers[scope]),'result_source_headers');state={v:1,rows:rows.slice(1)};evidence={kind:'google-results',headers:rows[0],rows:rows.slice(1)};}
    config=data;
   }
   const names=aliases[source.trip]?.[scope]||[];await validateSeed(source.trip,scope,state,{config,aliases:names});
   services.push({trip:source.trip,scope,state,config,aliases:names,source:{hash:await hashJSON(evidence),evidence},seedHash:await hashJSON(state)});
  }
 }
 check(services.length===observation.publicData.registry.length*4,'source_trip_coverage');
 return {v:1,observedAt:observation.readAt,preparedAt:new Date().toISOString(),services};
}
async function main(input,output,aliasesFile){
 const repo=path.resolve(fileURLToPath(new URL('../..',import.meta.url))),target=path.resolve(output);check(!target.startsWith(repo+path.sep),'private_output_required');
 const aliases=aliasesFile?JSON.parse(await readFile(aliasesFile,'utf8')):{};
 const result=await prepareSnapshot(JSON.parse(await readFile(input,'utf8')),{aliases});await mkdir(path.dirname(target),{recursive:true,mode:0o700});await writeFile(target,JSON.stringify(result),{mode:0o600});
 console.log(JSON.stringify({prepared:result.services.length,tripCount:new Set(result.services.map(item=>item.trip)).size,activated:false,googleWrites:false}));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main(...process.argv.slice(2)).catch(error=>{console.error(/^[a-z_]+$/.test(error?.message||'')?error.message:'prepare_failed');process.exitCode=1;});
