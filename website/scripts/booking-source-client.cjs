// Private build/owner transport. Inert until explicitly constructed; no browser credential.
const assert=require('node:assert/strict'),authority=require('./booking-source-authority.cjs');
const origin='https://go.emilie-travel.workers.dev';
function nativeBookingRead(raw,token){
 const url=new URL(raw);
 assert.ok(url.origin===origin&&!url.username&&!url.password&&!url.search&&!url.hash&&url.href===raw&&/^\/api\/internal\/bookings\/trips\/[a-z][a-z0-9-]{0,79}\/source$/.test(url.pathname),'Invalid D1 booking source target');
 const https=require('node:https'),limit=authority.MAX_BYTES,timeout=20000;
 return new Promise((resolve,reject)=>{
  let request,done=false,size=0;const chunks=[];
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(Error('D1 booking source unavailable'));else resolve(value);};
  const timer=setTimeout(()=>{finish(true);request?.destroy();},timeout);
  try{
   request=https.request(raw,{method:'GET',agent:false,headers:{Accept:'application/json',Authorization:'Bearer '+token}},response=>{
    response.on('error',()=>finish(true));response.on('aborted',()=>finish(true));
    const length=response.headers['content-length'];
    if(response.statusCode!==200||length!==undefined&&(!/^\d+$/.test(length)||Number(length)>limit)){finish(true);response.destroy();request?.destroy();return;}
    response.on('data',chunk=>{if(done)return;const bytes=Buffer.from(chunk);size+=bytes.length;if(size>limit){finish(true);response.destroy();request.destroy();return;}chunks.push(bytes);});
    response.on('end',()=>finish(false,{ok:true,status:200,headers:{get:name=>response.headers[name.toLowerCase()]??null},text:async()=>Buffer.concat(chunks).toString('utf8')}));
   });
   request.on('error',()=>finish(true));
   request.setTimeout(timeout,()=>{finish(true);request.destroy();});request.end();
  }catch{finish(true);request?.destroy();}
 });
}
function validate(value,{trip,workbook}){authority.verify(value);assert.equal(value.trip,trip,'Wrong booking source trip');assert.equal(value.sourceBinding.workbook,workbook,'Booking source workbook differs from route');return value;}
function createBookingSourceClient({token,fetchImpl=globalThis.fetch}={}){
 assert.match(token??'',/^[a-f0-9]{64}$/,'Private booking read credential required');
 async function read(trip,workbook){assert.match(trip??'',/^[a-z][a-z0-9-]{0,79}$/);const url=origin+'/api/internal/bookings/trips/'+trip+'/source';
  const r=fetchImpl===globalThis.fetch?await nativeBookingRead(url,token):await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',headers:{Accept:'application/json',Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)});
  assert.ok(r.ok&&r.status===200,'D1 booking source unavailable');const length=r.headers?.get('content-length');assert.ok(length==null||/^\d+$/.test(length)&&Number(length)<=authority.MAX_BYTES,'Oversized booking source');const raw=await r.text();assert.ok(Buffer.byteLength(raw)<=authority.MAX_BYTES,'Oversized booking source');let value;try{value=JSON.parse(raw);}catch{throw Error('Malformed booking source');}return validate(value,{trip,workbook});
 }
 return {async trip(trip,workbook){const first=await read(trip,workbook),second=await read(trip,workbook);assert.deepEqual(first,second,'Booking authority changed between reads');return second;}};
}
module.exports={createBookingSourceClient,validate};
