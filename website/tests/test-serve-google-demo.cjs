const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const api=require('../scripts/table-schedule.cjs'),{fixture}=require('./test-demo-snapshot.cjs'),{create,validateSnapshot}=require('../scripts/serve-google-demo.cjs');
(async()=>{
 const now=Date.now(),value=api.publicSnapshot(api.encode(fixture(now)),{now,publicFlightDetails:true}),directory=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-public-assets-'));fs.writeFileSync(path.join(directory,'image.svg'),'<svg/>');
 const editorEndpoint='https://script.google.com/macros/s/syntheticEditor123456789012345/exec';let calls=0,release;const app=create({port:0,editorEndpoint,assetDirectory:directory,cacheMs:0,readSnapshot:async()=>{calls++;return value;}});await app.listen();const origin='http://127.0.0.1:'+app.server.address().port;
 try{
  const page=await fetch(origin+'/demo/'),html=await page.text();assert.equal(page.status,200);assert.ok(html.includes('google-schedule-config'));assert.ok(!html.includes('schedule-preview-config'));assert.ok(!html.includes('Bearer '));assert.ok(!html.includes('/__schedule/apply'));
  const match=html.match(/id="google-schedule-config">([^]*?)<\/script>/);assert.ok(match);const config=JSON.parse(match[1]),headers={Origin:origin,'X-Emilie-Demo':config.token};
  const response=await fetch(origin+'/__google-demo/snapshot',{headers});assert.equal(response.status,200);assert.deepEqual(await response.json(),JSON.parse(JSON.stringify(value)));assert.equal(response.headers.get('access-control-allow-origin'),null);
  for(const bad of [{},{Origin:'https://example.org','X-Emilie-Demo':config.token},{Origin:origin,'X-Emilie-Demo':'wrong'}])assert.equal((await fetch(origin+'/__google-demo/snapshot',{headers:bad})).status,403,JSON.stringify(bad));
  // Node fetch rewrites Host. Use the HTTP client to exercise the actual wire header.
  const rejectedHost=await new Promise((resolve,reject)=>{require('node:http').get(origin+'/__google-demo/snapshot',{headers:{...headers,Host:'localhost:'+app.server.address().port}},response=>{response.resume();resolve(response.statusCode);}).on('error',reject);});assert.equal(rejectedHost,403);
  assert.equal((await fetch(origin+'/__google-demo/snapshot',{method:'POST',headers})).status,405);assert.equal((await fetch(origin+'/__schedule/apply',{method:'POST'})).status,405);assert.equal((await fetch(origin+'/image.svg')).status,200);assert.equal((await fetch(origin+'/.clasprc.json')).status,503);
  assert.throws(()=>validateSnapshot({...value,trip:'japan'}));assert.throws(()=>validateSnapshot({...value,checkedAt:'2000-01-01T00:00:00Z'}));assert.throws(()=>validateSnapshot({...value,rawTables:{}}));
  for(const leak of [v=>v.model.ownerEmail='private@example.org',v=>v.model.stops[0].actorKey='private',v=>v.model.plan[0].rawTables=[],v=>v.model.stops[0].windows[0].sourceEnvelope={}]){const invalid=structuredClone(value);leak(invalid);assert.throws(()=>validateSnapshot(invalid),'Unknown public model fields must not enter injected HTML');}
  const referer=await fetch(origin+'/__google-demo/snapshot',{headers:{Referer:origin+'/demo/','X-Emilie-Demo':config.token}});assert.equal(referer.status,200);
 }finally{await new Promise(resolve=>app.server.close(resolve));fs.rmSync(directory,{recursive:true,force:true});}
 const slow=create({port:0,editorEndpoint,timeoutMs:20,cacheMs:0,readSnapshot:()=>{calls++;return new Promise(resolve=>release=resolve);}});const count=calls;
 await assert.rejects(slow.snapshot(),/timed out/);await assert.rejects(slow.snapshot(),/timed out/);assert.equal(calls,count+1,'Timed-out in-flight Google reads remain serialized');release(value);await new Promise(resolve=>setImmediate(resolve));
 console.log('Google demo bridge passed: source-rendered shared app, loopback Host/origin/token checks, no CORS/write proxy/credentials, strict public snapshot, bounded serialized reads and timeout recovery. No real Google or browser behavior claimed.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
