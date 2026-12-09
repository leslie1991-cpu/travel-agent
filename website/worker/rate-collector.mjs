// Scheduler-only adapter. No public route, startup action or deployed cron here.
import {createRateStore,parseArchiveQuotes,planRateDates,tripRateWindow} from './rates.mjs';
const check=(value,code='rate_collector_invalid')=>{if(!value)throw Error(code);};
const time=value=>new Date(value).toISOString();
const currencies=['JPY','CNY','MYR'],networks=['mastercard','visa'];
function trustedTrips(rows){
 check(Array.isArray(rows)&&rows.length<=1000);const result=new Map();for(const row of rows){tripRateWindow(row);check(!result.has(row.id));result.set(row.id,row);}return result;
}
export function createRateCollector({db,enabled=false,loadTrips,fetchRevision,fetchArchive,fetchEstimate=null,now=Date.now,maxNewDates=16,maxGroups=4,timeoutMs=5000}={}){
 check(db?.prepare&&db?.batch&&typeof enabled==='boolean'&&typeof loadTrips==='function'&&typeof fetchRevision==='function'&&typeof fetchArchive==='function'&&(fetchEstimate===null||typeof fetchEstimate==='function')&&typeof now==='function');
 check(Number.isInteger(maxNewDates)&&maxNewDates>=0&&maxNewDates<=64&&Number.isInteger(maxGroups)&&maxGroups>0&&maxGroups<=8&&Number.isInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=5000);
 const store=createRateStore(db);
 async function provider(callback,args){
  const controller=new AbortController();let timer;
  try{return await Promise.race([Promise.resolve().then(()=>callback({...args,signal:controller.signal})),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('rate_provider_timeout'));},timeoutMs);})]);}finally{clearTimeout(timer);}
 }
 return {async run(){
  if(!enabled)return {active:false,generated:0,groups:0,saved:0};
  await store.service();const token=crypto.randomUUID(),started=time(now()),expires=time(now()+60000);
  const acquired=await db.prepare("INSERT INTO managed_rate_runs(singleton,token,lease_until) SELECT 1,?,? WHERE EXISTS(SELECT 1 FROM managed_rate_service WHERE singleton=1 AND mode='active') ON CONFLICT(singleton) DO UPDATE SET token=excluded.token,lease_until=excluded.lease_until WHERE managed_rate_runs.lease_until<=?").bind(token,expires,started).run();
  if(acquired?.success!==true||acquired.meta?.changes!==1)return {active:true,busy:true,generated:0,groups:0,saved:0};
  const report={active:true,generated:0,groups:0,saved:0,pending:0};
  async function guard(){
   const state=await db.prepare("SELECT r.token FROM managed_rate_runs r JOIN managed_rate_service s ON s.singleton=r.singleton WHERE r.singleton=1 AND r.token=? AND r.lease_until>? AND s.mode='active'").bind(token,time(now())).first();check(state,'rate_collector_lease');
  }
  async function status(row,value,{failed=false}={}){
   await guard();const attempts=row.attempts+(failed?1:0),final=failed&&attempts>=8?'exhausted':value,due=time(now()+Math.min(72,6*2**Math.min(attempts,4))*3600000);
   const result=await db.prepare("UPDATE managed_rate_requests SET status=?,attempts=?,due_at=? WHERE origin=? AND owner=? AND requested_date=? AND currency=? AND network=? AND status='pending' AND attempts=? AND EXISTS(SELECT 1 FROM managed_rate_runs WHERE singleton=1 AND token=? AND lease_until>? AND lease_until>strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND EXISTS(SELECT 1 FROM managed_rate_service WHERE singleton=1 AND mode='active')").bind(final,attempts,due,row.origin,row.owner,row.requested_date,row.currency,row.network,row.attempts,token,time(now())).run();check(result?.success===true&&result.meta?.changes===1,'rate_collector_lease');
  }
  try{
   let trips;try{trips=trustedTrips(await loadTrips());}catch{throw Error('rate_registry_unavailable');}
   const today=new Date(now()+8*3600000).toISOString().slice(0,10);
   // A completed/removed trip cannot continue old pending automatic requests.
   const owners=await db.prepare("SELECT DISTINCT owner FROM managed_rate_requests WHERE origin='trip' AND status IN ('pending','exhausted') ORDER BY owner LIMIT 128").all();check(owners?.success===true&&Array.isArray(owners.results));
   for(const {owner}of owners.results)if(!trips.has(owner)||trips.get(owner).completed){await guard();await db.prepare("UPDATE managed_rate_requests SET status='stopped' WHERE origin='trip' AND owner=? AND status IN ('pending','exhausted') AND EXISTS(SELECT 1 FROM managed_rate_service WHERE singleton=1 AND mode='active') AND EXISTS(SELECT 1 FROM managed_rate_runs WHERE singleton=1 AND token=? AND lease_until>? AND lease_until>strftime('%Y-%m-%dT%H:%M:%fZ','now'))").bind(owner,token,time(now())).run();}
   const policies=[{origin:'global',owner:'myr-daily',currency:'MYR',start:'2026-12-05',end:today,completed:false},...[...trips.values()].filter(trip=>trip.currency!=='MYR'&&!trip.completed).map(trip=>({origin:'trip',owner:trip.id,...tripRateWindow(trip)}))];
   const policyKey=policy=>[policy.origin,policy.owner,policy.currency].join('|'),last=await db.prepare('SELECT last_policy FROM managed_rate_policy_state WHERE singleton=1').first();
   policies.sort((a,b)=>policyKey(a).localeCompare(policyKey(b)));const pivot=policies.findIndex(policy=>policyKey(policy)>(last?.last_policy??'')),ordered=pivot<0?policies:[...policies.slice(pivot),...policies.slice(0,pivot)];
   let remaining=maxNewDates;
   while(remaining){let advanced=false;
   for(const policy of ordered){
    if(!remaining)break;if(policy.start>today)continue;await guard();const cursor=await db.prepare('SELECT through_date FROM managed_rate_cursors WHERE origin=? AND owner=? AND currency=?').bind(policy.origin,policy.owner,policy.currency).first();
    if(policy.origin==='trip'){const fresh=trustedTrips(await loadTrips()).get(policy.owner);if(!fresh||fresh.completed)continue;}
    const planned=planRateDates({...policy,today,through:cursor?.through_date??null,limit:1});if(!planned.dates.length)continue;
    const id=crypto.randomUUID(),statements=[db.prepare("INSERT INTO managed_rate_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM managed_rate_runs WHERE singleton=1 AND token=? AND lease_until>? AND lease_until>strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND EXISTS(SELECT 1 FROM managed_rate_service WHERE singleton=1 AND mode='active') AND ((? IS NULL AND NOT EXISTS(SELECT 1 FROM managed_rate_cursors WHERE origin=? AND owner=? AND currency=?)) OR EXISTS(SELECT 1 FROM managed_rate_cursors WHERE origin=? AND owner=? AND currency=? AND through_date=?)) THEN 1 ELSE 0 END").bind(id,token,time(now()),cursor?.through_date??null,policy.origin,policy.owner,policy.currency,policy.origin,policy.owner,policy.currency,cursor?.through_date??null)];
    for(const day of planned.dates)for(const network of networks)statements.push(db.prepare("INSERT INTO managed_rate_requests(origin,owner,requested_date,currency,network,due_at,status) VALUES(?,?,?,?,?,?,'pending') ON CONFLICT(origin,owner,requested_date,currency,network) DO NOTHING").bind(policy.origin,policy.owner,day,policy.currency,network,started));
    statements.push(db.prepare('INSERT INTO managed_rate_cursors(origin,owner,currency,through_date) VALUES(?,?,?,?) ON CONFLICT(origin,owner,currency) DO UPDATE SET through_date=excluded.through_date').bind(policy.origin,policy.owner,policy.currency,planned.through));statements.push(db.prepare('INSERT INTO managed_rate_policy_state(singleton,last_policy) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET last_policy=excluded.last_policy').bind(policyKey(policy)));statements.push(db.prepare('DELETE FROM managed_rate_guards WHERE token=?').bind(id));
    const reply=await db.batch(statements);check(reply?.length===statements.length&&reply.every(result=>result.success===true),'rate_queue_unknown');remaining-=planned.dates.length;report.generated+=planned.dates.length*2;advanced=true;
   }
   if(!advanced)break;
   }
   const due=await db.prepare("SELECT * FROM managed_rate_requests WHERE status='pending' AND due_at<=? AND requested_date<=? ORDER BY due_at,requested_date,network LIMIT 64").bind(time(now()),today).all();check(due?.success===true&&Array.isArray(due.results));
   const groups=new Map();
   for(const item of due.results){
    check(currencies.includes(item.currency)&&networks.includes(item.network)&&Number.isInteger(item.attempts)&&item.attempts>=0&&item.attempts<8);
    if(item.origin==='trip'&&(!trips.has(item.owner)||trips.get(item.owner).completed)){await status(item,'stopped');continue;}
    const current=await store.load(item.requested_date,item.currency,item.network);
    if(current&&current.row[5]!=='ecb-estimate'){await status(item,'done');continue;}
    const key=item.requested_date+'|'+item.network;
    if(!groups.has(key)){if(groups.size>=maxGroups)continue;groups.set(key,[]);}groups.get(key).push(item);
   }
   if(!groups.size)return report;
   async function eligible(items){trips=trustedTrips(await loadTrips());const remaining=[];for(const item of items){if(item.origin==='trip'&&(!trips.has(item.owner)||trips.get(item.owner).completed))await status(item,'stopped');else remaining.push(item);}return remaining;}
   let revision;try{revision=await provider(fetchRevision,{});check(typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision));}catch{for(const batch of groups.values())for(const item of await eligible(batch)){await status(item,'pending',{failed:true});report.pending++;}return report;}
   for(const batch of groups.values()){
    const items=await eligible(batch);if(!items.length)continue;
    await guard();const first=items[0],selected=[...new Set(items.map(item=>item.currency))];let quotes=[];
    report.groups++;
    try{const response=await provider(fetchArchive,{network:first.network,day:first.requested_date,currencies:selected,revision});if(response!==null)quotes=parseArchiveQuotes({network:first.network,day:first.requested_date,currencies:selected,revision,body:response?.body,metadata:response?.metadata,retrievedAt:time(now())});}catch{/* Missing or invalid source remains pending with bounded retries. */}
    // Lifecycle may change while the external response is in flight. A failed
    // fresh Registry read prevents every resulting quote/request mutation.
    trips=trustedTrips(await loadTrips());await guard();
    for(const currency of selected){
     const eligible=[];for(const item of items.filter(row=>row.currency===currency)){if(item.origin==='trip'&&(!trips.has(item.owner)||trips.get(item.owner).completed))await status(item,'stopped');else eligible.push(item);}if(!eligible.length)continue;
     let quote=quotes.find(value=>value.row[1]===currency),final=false;
     if(!quote&&fetchEstimate){try{const candidate=await provider(fetchEstimate,{day:first.requested_date,currency,network:first.network});if(candidate?.row?.[5]==='ecb-estimate')quote=candidate;}catch{/* Keep prior successful quote. */}}
     await guard();const latestTrips=trustedTrips(await loadTrips()),still=[];
     for(const item of eligible){if(item.origin==='trip'&&(!latestTrips.has(item.owner)||latestTrips.get(item.owner).completed))await status(item,'stopped');else still.push(item);}if(!still.length)continue;
     const prior=await store.load(first.requested_date,currency,first.network);
     if(prior&&prior.row[5]!=='ecb-estimate')final=true;
     else if(quote){check(quote.row[0]===first.requested_date&&quote.row[1]===currency&&quote.row[3]===first.network);try{await store.save(quote.row,{rawDecimal:quote.rawDecimal,expectedRevision:prior?.revision??null,collectorLease:{token,now}});report.saved++;final=quote.row[5]==='archive';}catch(error){if(!['rates_stale','rates_final'].includes(error.message))throw error;await guard();const latest=await store.load(first.requested_date,currency,first.network);final=!!latest&&latest.row[5]!=='ecb-estimate';}}
     for(const item of still){await status(item,final?'done':'pending',{failed:!final});if(!final)report.pending++;}
    }
   }
   return report;
  }finally{await db.prepare('DELETE FROM managed_rate_runs WHERE singleton=1 AND token=?').bind(token).run();}
 }};
}
