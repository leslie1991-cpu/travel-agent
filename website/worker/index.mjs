// Runtime data only. Trip authoring, booking finance and assets keep their owners.
import {createD1Store} from './d1-store.mjs';
import {handleExpenses} from './expenses.mjs';
import {handleQuiz,handleVotes} from './results.mjs';
import {createCatalogProvider} from './catalog.mjs';

const scopes={expenses:'expenses',quiz:'quiz',lunch:'votes-lunch',dinner:'votes-dinner'};
const slug=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const denied=(code,status=503)=>json({v:1,ok:false,error:code},status);
function session(env){const db=env.TRAVEL_DB;if(!db?.prepare)throw Error('storage_unavailable');return typeof db.withSession==='function'?db.withSession('first-primary'):db;}
async function catalog(request,env){
 if(!env.ASSETS?.fetch)throw Error('catalog_unavailable');
 const response=await env.ASSETS.fetch(new Request(new URL('/trips.json',request.url),{method:'GET'}));
 if(!response.ok)throw Error('catalog_unavailable');
 const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>16000000))throw Error('catalog_unavailable');
 const raw=await response.text();if(new TextEncoder().encode(raw).length>16000000)throw Error('catalog_unavailable');
 const value=JSON.parse(raw);if(!value||typeof value.trips!=='object'||!Array.isArray(value.registry)||value.sourceVerified!==true)throw Error('catalog_unavailable');
 return value;
}
async function serviceRows(db,trip){
 if(!db)throw Error('storage_unavailable');
 const installed=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_sync_services'").first();
 if(!installed)throw Error('storage_unavailable');
 const reply=await db.prepare('SELECT scope,mode,seed_hash,source_hash,aliases_json FROM app_sync_services WHERE trip=?').bind(trip).all();
 if(!reply?.success||!Array.isArray(reply.results))throw Error('storage_unavailable');
 const seen=new Set();for(const row of reply.results){
  if(!Object.values(scopes).includes(row.scope)||seen.has(row.scope)||!['prepared','active','paused'].includes(row.mode)||!/^[a-f0-9]{64}$/.test(row.seed_hash)||!/^[a-f0-9]{64}$/.test(row.source_hash))throw Error('storage_unavailable');
  seen.add(row.scope);const aliases=JSON.parse(row.aliases_json);if(!Array.isArray(aliases)||aliases.length>30||aliases.some(alias=>!slug(alias)||alias===trip)||new Set(aliases).size!==aliases.length)throw Error('storage_unavailable');row.aliases=aliases;
 }
 return reply.results;
}
function expenseConfig(data,entry){
 const overview=data.sections?.overview,people=overview?.participants?.map(person=>({id:person.id,name:person.name}));
 const home=overview?.sharedExpenses?.currency||({'Asia/Tokyo':'JPY','Asia/Shanghai':'CNY','Asia/Kuala_Lumpur':'MYR','Asia/Kuching':'MYR'}[entry.timezone]||'SGD');
 return {people,currency:home,currencies:[...new Set(['SGD',home])]};
}
function writeOrigin(request){
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 return (!origin||origin===new URL(request.url).origin)&&site!=='cross-site';
}
export function createRuntime({catalogProvider=createCatalogProvider()}={}){
return async function handleRuntime(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
 if(request.method!=='GET'&&request.method!=='POST')return denied('method_not_allowed',405);
 if(request.method==='POST'&&!writeOrigin(request))return denied('same_origin_required',403);
 try{
  const discovery=url.pathname==='/api/sync/config';
  const match=url.pathname.match(/^\/api\/trips\/([a-z][a-z0-9-]{0,79})\/(expenses|quiz|votes\/(lunch|dinner))$/);
  if(!discovery&&!match)return denied('not_found',404);
  const trip=discovery?url.searchParams.get('trip'):match[1];
  if(!slug(trip))return denied('invalid_request',400);
  if(discovery&&(request.method!=='GET'||[...url.searchParams.keys()].join(',')!=='trip'))return denied('invalid_request',400);
  const content=await catalog(request,env),entry=content.registry.find(item=>item.key===trip),data=Object.hasOwn(content.trips,trip)?content.trips[trip]:null;
  if(!entry||!data)return denied('unknown_trip',404);
  const db=session(env),rows=await serviceRows(db,trip);
  if(discovery){
   return json({v:1,ok:true,trip,services:Object.fromEntries(Object.entries(scopes).map(([name,scope])=>[name,rows.some(row=>row.scope===scope&&['active','paused'].includes(row.mode))]))});
  }
  const feature=match[3]||match[2],scope=scopes[feature],setting=rows.find(row=>row.scope===scope);
  if(!setting||setting.mode==='prepared')return denied('service_not_active',404);
  if(setting.mode==='paused')return denied('migration_paused');
  const store=createD1Store(db);
  // Active services must have a verified imported head. Never create an empty
  // replacement because a migration/import or binding is missing.
  if(!await store.load(scope,trip))return denied('migration_incomplete');
  let current=feature==='expenses'?data:await catalogProvider.load(data,{trip});
  const execute=()=>{
   const config={...current,aliases:setting.aliases};
   if(feature==='expenses')return handleExpenses(request,{trip,store,config:expenseConfig(current,entry)});
   if(feature==='quiz')return handleQuiz(request.clone(),{trip,store,config});
   return handleVotes(request.clone(),{trip,meal:feature,store,config});
  };
  let response=await execute();
  if(request.method==='POST'&&feature!=='expenses'&&data.sections?.overview?.dataFeed){
   const reply=await response.clone().json();
   if(reply.ok===false&&['source_changed','unknown_player_or_quiz','unknown_player_or_dinner','unknown_choice'].includes(reply.error)){
    current=await catalogProvider.load(data,{trip,force:true});response=await execute();
   }
  }
  const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','no-referrer');
  return new Response(response.body,{status:response.status,headers});
 }catch{return denied('service_unavailable');}
};
}
export const handleRuntime=createRuntime();
export default {fetch:handleRuntime};
