// Virtual ticks exercise automatic results refresh without real timers or writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),source=html.slice(html.indexOf('let appResultPollJob='),html.indexOf('function snapshotAge('));
const tick=html.match(/setInterval\(\(\)=>\{([^{}]*)\},1000\)/);
assert.ok(tick,'Result polling remains on its one-second timer');
const tickCalls=[];
vm.runInNewContext(tick[1],{pollAppResults:()=>tickCalls.push('results'),paintAppUpdate:()=>tickCalls.push('update-notice')});
assert.deepEqual(tickCalls,['results','update-notice'],'The shared tick refreshes results and repaints the update hold without changing its cadence');
assert.match(html,/setInterval\(\(\)=>refreshSharedData\(\),60000\)/,'Existing content refresh remains independent');
let passed=0;
async function test(name,run){try{await run();passed++;}catch(error){error.message=name+': '+error.message;throw error;}}
function fixture(){
 const active=new Set(),calls=[],dialog={open:false},days=[{date:'2099-01-01'},{date:'2099-01-02'}],route=Object.fromEntries(days.map(day=>[day.date,{lunch:{meal:'lunch',id:day.date+'-lunch'},dinner:{meal:'dinner',id:day.date+'-dinner'}}]));
 const context=vm.createContext({Promise,document:{hidden:false,getElementById:id=>id==='trip-quiz-dialog'?dialog:null},activeTrip:{key:'example'},view:'overview',trip:days,selectedDay:0,tripData:{sections:{route}},appSyncState:()=>({active}),expenseController:{refreshShared:async()=>{calls.push('expenses');}},quizSyncRefresh:async()=>{calls.push('quiz');},syncDinnerVotes:async(meal,date)=>{calls.push(meal.meal+':'+date);},refreshSharedData(){throw Error('The1s poll must never refresh Google trip content');},fetch(){throw Error('Unexpected direct fetch from poll');}});vm.runInContext(source,context);
 return {context,active,calls,dialog};
}
(async()=>{
 await test('inactive services, hidden pages and irrelevant views never poll',async()=>{
  const f=fixture(),c=f.context;c.view='expenses';await c.pollAppResults();assert.deepEqual(f.calls,[]);f.active.add('expenses');c.document.hidden=true;await c.pollAppResults();assert.deepEqual(f.calls,[]);c.document.hidden=false;c.view='bookings';await c.pollAppResults();assert.deepEqual(f.calls,[]);c.view='expenses';await c.pollAppResults();assert.deepEqual(f.calls,['expenses']);
 });
 await test('slow refreshes coalesce ticks and resume only after completion',async()=>{
  const f=fixture(),c=f.context;f.active.add('expenses');c.view='expenses';let release;c.expenseController.refreshShared=()=>{f.calls.push('expenses');return new Promise(resolve=>{release=resolve;});};const first=c.pollAppResults();await Promise.resolve();await c.pollAppResults();await c.pollAppResults();assert.deepEqual(f.calls,['expenses']);c.document.hidden=true;release();await first;await c.pollAppResults();assert.equal(f.calls.length,1);c.document.hidden=false;const next=c.pollAppResults();await Promise.resolve();assert.equal(f.calls.length,2);release();await next;
 });
 await test('only the open quiz and selected day meal contexts refresh',async()=>{
  const f=fixture(),c=f.context;for(const service of ['expenses','quiz','lunch','dinner'])f.active.add(service);f.dialog.open=true;c.view='day';c.selectedDay=1;await c.pollAppResults();assert.deepEqual(f.calls,['quiz','lunch:2099-01-02','dinner:2099-01-02']);f.calls.length=0;f.dialog.open=false;f.active.delete('lunch');await c.pollAppResults();assert.deepEqual(f.calls,['dinner:2099-01-02']);
 });
 await test('navigation, hidden state and destroyed controllers cancel queued work',async()=>{
  for(const change of [c=>{c.document.hidden=true;},c=>{c.activeTrip={key:'another'};},c=>{c.view='overview';},c=>{c.expenseController={refreshShared(){throw Error('New controller must wait for its own tick');}};}]){const f=fixture(),c=f.context;f.active.add('expenses');c.view='expenses';const job=c.pollAppResults();change(c);await job;assert.deepEqual(f.calls,[]);}
 });
 await test('a failed service refresh cannot strand the poll or suppress other services',async()=>{
  const f=fixture(),c=f.context;f.active.add('quiz');f.active.add('dinner');f.dialog.open=true;c.view='day';c.quizSyncRefresh=()=>{f.calls.push('quiz');throw Error('offline');};await c.pollAppResults();await c.pollAppResults();assert.deepEqual(f.calls,['quiz','dinner:2099-01-01','quiz','dinner:2099-01-01']);
 });
 console.log('D1 result polling: '+passed+' virtual-tick checks passed; no real-time/browser claim.');
})().catch(error=>{console.error(error);process.exitCode=1;});
