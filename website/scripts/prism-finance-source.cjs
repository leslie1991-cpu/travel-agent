// Narrow read-only transport for the existing trip spending projection.
const assert=require('node:assert/strict');
const origin='https://go.emilie-travel.workers.dev';
function endpoint(trip){assert.match(trip,/^[a-z][a-z0-9-]{0,79}$/,'Invalid finance trip');return origin+'/api/trips/'+trip+'/finance';}
function project(value,trip){
 endpoint(trip);
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()==='byCategory,currency,ok,revision,trip,v','Invalid PRISM finance envelope');
 assert.ok(value.v===1&&value.ok===true&&value.trip===trip&&value.currency==='SGD'&&Number.isSafeInteger(value.revision)&&value.revision>=0,'Invalid PRISM finance identity');
 const entries=Object.entries(value.byCategory??{});
 assert.ok(value.byCategory&&typeof value.byCategory==='object'&&!Array.isArray(value.byCategory)&&[Object.prototype,null].includes(Object.getPrototypeOf(value.byCategory))&&entries.length<=100,'Invalid PRISM finance categories');
 assert.ok(entries.every(([name,minor])=>name.trim().length>0&&name.length<=100&&!/[\x00-\x1f\x7f]/.test(name)&&!['__proto__','constructor','prototype'].includes(name)&&Number.isSafeInteger(minor)),'Invalid PRISM finance minor units or category');
 assert.ok(Number.isSafeInteger(entries.reduce((total,[,minor])=>total+Math.abs(minor),0)),'PRISM finance absolute total exceeds safe minor units');
 return {currency:'SGD',byCategory:Object.fromEntries(entries)};
}
async function request(trip,{fetchImpl=fetch}={}){
 const response=await fetchImpl(endpoint(trip),{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});
 assert.ok(response.ok,'PRISM finance unavailable');const raw=await response.text();assert.ok(raw.length<=65536,'Oversized PRISM finance response');
 let value;try{value=JSON.parse(raw);}catch{throw Error('Malformed PRISM finance response');}project(value,trip);return value;
}
module.exports={endpoint,project,request};
