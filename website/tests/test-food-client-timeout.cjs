// Exercise the shipped transport with virtual elapsed time; no real preferences
// or waits are created. A successful late ACK is still decoded by existing tests.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').resolve(__dirname,'../src/index.html'),'utf8'),transport=source.match(/^async function dinnerTransport\([^]*?^\}/m)?.[0];assert.ok(transport);
const budget=Number(transport.match(/const timeoutMs=(\d+);/)?.[1]);assert.equal(budget,60000);assert.ok(budget<=120000);
(async()=>{for(const elapsedMs of [16603,25637])for(const body of [undefined,{v:2,trip:'example',date:'2099-01-01',player:'example',fingerprint:'synthetic',choice:['choice'],before:0,request:'same-retry-id'}]){
 const calls=[],reply={v:2,ok:true,trip:'example',meal:'dinner',ack:{request:'same-retry-id'}};
 const ctx=vm.createContext({URL,resolveAppSyncEndpoint:async(_trip,_meal,legacy)=>legacy,AbortSignal:{timeout:ms=>({budget:ms})},fetch:async(url,options)=>{calls.push({url,options});if(elapsedMs>options.signal.budget)throw Error('TimeoutError');return {ok:true,type:'cors',json:async()=>reply};}});vm.runInContext(transport+';this.run=dinnerTransport',ctx);assert.equal(await ctx.run({endpoint:'https://script.google.com/macros/s/synthetic/exec',trip:'example',meal:'dinner'},body),reply);assert.equal(calls[0].options.signal.budget,budget);assert.equal(calls[0].options.credentials,'omit');if(body)assert.deepEqual(JSON.parse(calls[0].options.body),{...body,meal:'dinner'});
 }
 const ctx=vm.createContext({URL,resolveAppSyncEndpoint:async(_trip,_meal,legacy)=>legacy,AbortSignal:{timeout:ms=>({budget:ms})},fetch:async(_url,options)=>{assert.ok(budget+1>options.signal.budget);throw Error('TimeoutError');}});vm.runInContext(transport+';this.run=dinnerTransport',ctx);await assert.rejects(()=>ctx.run({endpoint:'https://script.google.com/macros/s/synthetic/exec',trip:'example',meal:'lunch'}),/TimeoutError/);
 console.log('Food transport passed: shipped bounded budget accepts measured 16.6/25.6-second service replies, preserves retry payload and meal scope, and still fails bounded timeouts. Browser save remains separate.');
})().catch(error=>{console.error(error);process.exitCode=1;});
