// Read-only projection of PRISM's existing authority. No local finance ledger.
export function validateFinance(value,trip){
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if(!object(value)||Object.keys(value).sort().join()!=='byCategory,currency,ok,revision,trip,v'||value.v!==1||value.ok!==true||value.trip!==trip||value.currency!=='SGD'||!Number.isSafeInteger(value.revision)||value.revision<0||!object(value.byCategory))throw Error('finance_unavailable');
 const entries=Object.entries(value.byCategory);
 if(entries.length>100||entries.some(([key,amount])=>!key.trim()||key.length>100||/[\x00-\x1f\x7f]/.test(key)||['__proto__','prototype','constructor'].includes(key)||!Number.isSafeInteger(amount))||!Number.isSafeInteger(entries.reduce((sum,[,amount])=>sum+Math.abs(amount),0)))throw Error('finance_unavailable');
 return {v:1,ok:true,trip,currency:'SGD',byCategory:Object.fromEntries(entries),revision:value.revision};
}
export async function readFinance(env,trip){
 if(typeof env.PRISM_FINANCE?.getTripSpending!=='function')throw Error('finance_not_active');
 let timer;
 try{
  const reply=await Promise.race([env.PRISM_FINANCE.getTripSpending({trip}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('finance_unavailable')),15000);})]);
  return validateFinance(reply,trip);
 }finally{clearTimeout(timer);}
}
