// Actual coordinator with synthetic reads: no source, result or browser writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),source=html.slice(html.indexOf('const sharedRefreshJobs='),html.indexOf('let appResultPollJob='));
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
function fixture(){
 const calls=[],runtime=[],discovery=[],finance=[];
 const c=vm.createContext({Promise,Map,document:{hidden:false},activeTrip:{key:'first'},view:'expenses',trip:[{date:'2099-01-01'}],tripData:{sections:{route:{'2099-01-01':{lunch:{id:'lunch'},dinner:{id:'dinner'}}}}},
 refreshFinance(force){calls.push(['finance',force]);return finance.shift()?.promise;},
 discoverAppSync(key,options){calls.push(['discovery',key,options.force]);return discovery.shift()?.promise??Promise.resolve();},
 appSyncState:()=>({verified:true,error:false}),refreshTripFeed(force){calls.push(['feed',force]);},managedContentReady:()=>true,tripFeedContext:()=>null,
 scheduleDraftContext:()=>({base:{}}),mountManagedContent(raw,key,options){calls.push(['runtime',key,options.force]);return runtime.shift()?.promise;},
 managedContentBootJob:null,quizSyncRefresh(){calls.push(['quiz']);},syncDinnerVotes(meal,date){calls.push([meal.id,date]);},expenseController:{refreshShared(){calls.push(['expenses']);}}});
 vm.runInContext(source,c);return {c,calls,runtime,discovery,finance,count:name=>calls.filter(v=>v[0]===name).length};
}
(async()=>{
 const f=fixture(),held=deferred();f.runtime.push(held);const first=f.c.refreshSharedData();await flush();
 assert.equal(f.count('runtime'),1);assert.equal(f.c.refreshSharedData(),first,'Focus and visibility join the same actual work');
 let settled=false;first.then(()=>settled=true);await flush();assert.equal(settled,false,'Discovery completion does not finish an outstanding runtime read');
 held.resolve();await first;assert.equal(f.count('runtime'),1);assert.equal(f.count('finance'),1);assert.equal(f.count('lunch'),1);
 const g=fixture(),slow=deferred();g.runtime.push(slow);const weak=g.c.refreshSharedData();await flush();assert.equal(g.c.refreshSharedData(true),weak);assert.equal(g.c.refreshSharedData(true),weak);slow.resolve();await weak;
 assert.deepEqual(g.calls.filter(v=>v[0]==='runtime').map(v=>v[2]),[false,true],'Repeated force requests create one stronger follow-up');
 const h=fixture(),wait=deferred();h.discovery.push(wait);const quiet=h.c.refreshSharedData(false,{refreshContent:false});assert.equal(h.c.refreshSharedData(),quiet);wait.resolve();await quiet;assert.equal(h.count('runtime'),1,'A content upgrade is preserved after a quiet ancillary refresh');
 const split=fixture(),initial=deferred(),promoted=deferred();split.finance.push(initial,promoted);
 const splitJob=split.c.refreshSharedData(false,{refreshContent:false});await flush();split.c.refreshSharedData(true,{refreshContent:false});initial.resolve();await flush();
 split.c.refreshSharedData(true);promoted.resolve();await splitJob;
 assert.equal(split.count('finance'),3,'Separate force/content promotions are bounded by the two monotonic flags');assert.equal(split.count('runtime'),1);
 const away=fixture(),pending=deferred();away.discovery.push(pending);const stale=away.c.refreshSharedData();await flush();away.c.activeTrip={key:'second'};pending.resolve();await stale;assert.equal(away.count('runtime'),0);assert.equal(away.count('quiz'),0,'Late old-trip discovery cannot refresh the new trip');
 const hidden=fixture();hidden.c.document.hidden=true;assert.equal(hidden.c.refreshSharedData(),undefined);assert.equal(hidden.calls.length,0);
 const fail=fixture(),broken=deferred();fail.runtime.push(broken);const attempt=fail.c.refreshSharedData();await flush();broken.reject(Error('offline'));await attempt;await fail.c.refreshSharedData();assert.equal(fail.count('runtime'),2,'A failed read releases the coordinator for reconnect');
 const denied=fixture();denied.c.appSyncState=()=>({error:true,verified:null});await denied.c.refreshSharedData(false,{refreshContent:false});assert.equal(denied.count('feed'),0,'Unverified ownership cannot start archived content reads');
 const money=fixture(),bad=deferred();money.finance.push(bad);const read=money.c.refreshSharedData();bad.reject(Error('finance offline'));await read;assert.equal(money.count('runtime'),1,'An ancillary failure never blocks the verified content read');
 console.log('Shared refresh: overlapping lifecycle events join actual reads; force/content upgrades, authority fences, navigation, failures and reconnect pass. No writes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
