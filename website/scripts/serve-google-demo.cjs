// Loopback-only public read bridge. The injected reader owns private Google OAuth;
// this module receives only validated public snapshots and exposes no write proxy.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function validateSnapshot(value,now=Date.now()){
 const exact=(object,keys)=>assert.ok(object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).sort().join()===keys.slice().sort().join(),'Unexpected public model fields');
 assert.ok(value&&Object.keys(value).sort().join()==='checkedAt,data,model,sourceRevision,trip,v','Unexpected public snapshot');
 assert.equal(value.v,1);assert.equal(value.trip,'demo');assert.match(value.sourceRevision??'',/^[a-f0-9]{64}$/);
 assert.ok(Number.isFinite(Date.parse(value.checkedAt))&&now-Date.parse(value.checkedAt)>=-60000&&now-Date.parse(value.checkedAt)<=15*60000,'Stale public snapshot');
 assert.equal(value.model?.trip,'demo');assert.equal(value.model?.sourceRevision,value.sourceRevision);assert.equal(value.model?.evidence,'synthetic-demo');
 exact(value.model,['v','trip','mode','evidence','sourceRevision','plan','stops','fixed','history']);assert.equal(value.model.v,1);assert.equal(value.model.mode,'flexible');
 assert.ok(Array.isArray(value.model.stops)&&Array.isArray(value.model.plan)&&Array.isArray(value.model.fixed));assert.deepEqual(value.model.history,[],'No private scheduling history in the bridge');
 const identifier=text=>assert.match(text??'',/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),date=text=>assert.match(text??'',/^\d{4}-\d\d-\d\d$/),time=text=>assert.match(text??'',/^(?:[01]\d|2[0-3]):[0-5]\d$/);
 for(const stop of value.model.stops){exact(stop,['id','city','kind','minimumMinutes','mealException','windows','canEdit','sourceKind','title',...(Object.hasOwn(stop,'parallelGroup')?['parallelGroup']:[])]);if(Object.hasOwn(stop,'parallelGroup'))identifier(stop.parallelGroup);identifier(stop.id);identifier(stop.city);assert.ok(['fixed','flexible','lunch','dinner'].includes(stop.kind));assert.equal(typeof stop.canEdit,'boolean');assert.ok(Number.isSafeInteger(stop.minimumMinutes)&&stop.minimumMinutes>0&&stop.minimumMinutes<1440);assert.ok(Array.isArray(stop.mealException));assert.ok([0,2].includes(stop.mealException.length)&&stop.mealException.every(text=>typeof text==='string'&&text.length<=4000));assert.ok(Array.isArray(stop.windows));for(const window of stop.windows){exact(window,['date','start','end']);date(window.date);time(window.start);time(window.end);}assert.ok(Array.isArray(stop.title)&&stop.title.length===2&&stop.title.every(text=>typeof text==='string'&&text.length<=1000));identifier(stop.sourceKind);}
 const ids=new Set(value.model.stops.map(stop=>stop.id));assert.equal(ids.size,value.model.stops.length);
 for(const item of value.model.plan){exact(item,['id','date','start','minutes','skipped']);assert.ok(ids.has(item.id));date(item.date);time(item.start);assert.ok(Number.isSafeInteger(item.minutes)&&item.minutes>0&&item.minutes<1440);assert.equal(typeof item.skipped,'boolean');}
 assert.equal(value.model.plan.length,ids.size);assert.equal(new Set(value.model.plan.map(item=>item.id)).size,ids.size);assert.deepEqual(value.model.fixed,value.model.stops.filter(stop=>!stop.canEdit).map(stop=>stop.id));
 assert.deepEqual(Object.keys(value.data.trips),['demo']);assert.equal(value.data.registry.length,1);assert.equal(value.data.registry[0].key,'demo');assert.equal(value.data.registry[0].href,'/demo/');
 require('./workbook-normalized-reader.cjs').validatePublic(value.data,{includePublicFlightDetails:true});
 require('./privacy-check.cjs').checkPrivacy(value.data,{includePublicFlightDetails:true});
 const text=JSON.stringify(value);assert.ok(Buffer.byteLength(text)<=2*1024*1024,'Public snapshot too large');return JSON.parse(text);
}
function create({readSnapshot,editorEndpoint,port=8083,assetDirectory=path.join(root,'dist'),cacheMs=3000,timeoutMs=60000}={}){
 assert.equal(typeof readSnapshot,'function','An authenticated private snapshot reader is required');
 assert.match(editorEndpoint??'',/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Expected existing signed Google editor');
 assert.ok(Number.isInteger(port)&&port>=0&&port<=65535);assert.ok(Number.isInteger(cacheMs)&&cacheMs>=0&&cacheMs<=60000);assert.ok(Number.isInteger(timeoutMs)&&timeoutMs>=10&&timeoutMs<=120000);
 const token=crypto.randomBytes(24).toString('hex');let cached=null,expires=0,inflight=null;
 function snapshot(){
  if(cached&&Date.now()<expires)return Promise.resolve(cached);
  if(!inflight){inflight=Promise.resolve().then(()=>readSnapshot()).then(value=>{const checked=validateSnapshot(value);assert.equal(checked.data.trips.demo.sections.overview.scheduleEditor?.endpoint,editorEndpoint,'Source editor endpoint differs from reviewed deployment');cached=checked;expires=Date.now()+cacheMs;return cached;}).finally(()=>{inflight=null;});inflight.catch(()=>{});}
  return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Snapshot read timed out')),timeoutMs);inflight.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});});
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
  const json=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
  try{
   const host='127.0.0.1:'+server.address().port,origin='http://'+host;
   if(req.headers.host!==host)return json(403,{error:'forbidden'});
   if(req.headers.origin&&req.headers.origin!==origin)return json(403,{error:'forbidden'});
   const url=new URL(req.url,origin);
   if(url.search)return json(400,{error:'invalid_request'});
   if(url.pathname==='/__google-demo/snapshot'){
    let sameOrigin=req.headers.origin===origin;
    if(!sameOrigin&&req.headers.referer){try{sameOrigin=new URL(req.headers.referer).origin===origin;}catch{}}
    if(req.method!=='GET')return json(405,{error:'read_only'});
    if(!sameOrigin||req.headers['x-emilie-demo']!==token)return json(403,{error:'forbidden'});
    return json(200,await snapshot());
   }
   if(req.method!=='GET'&&req.method!=='HEAD')return json(405,{error:'read_only'});
   if(url.pathname==='/'||url.pathname==='/demo/'||url.pathname==='/demo/index.html'){
    const value=await snapshot(),data={...value.data,sourceVerified:true,sourceVerifiedAt:value.checkedAt,lastSuccessfulRefreshAt:value.checkedAt};
    const pages=require('./import-website-data.cjs').renderPages(data,fs.readFileSync(path.join(root,'src/index.html'),'utf8'));
    const entry=[...pages.entries()].find(([file])=>file.endsWith('/demo/index.html'));assert.ok(entry,'Shared renderer did not produce demo page');
    const config=JSON.stringify({endpoint:'/__google-demo/snapshot',token,editorEndpoint:value.data.trips.demo.sections.overview.scheduleEditor.endpoint,sourceRevision:value.sourceRevision,checkedAt:value.checkedAt,model:value.model}).replace(/</g,'\\u003c');
    const css=fs.readFileSync(path.join(root,'src/schedule-preview.css'),'utf8').replaceAll('.schedule-card-tools button','.schedule-card-tools :is(button,a)');
    const script=fs.readFileSync(path.join(root,'src/google-schedule-links.js'),'utf8');
    const html=entry[1].replace('</head>','<style>'+css+'</style></head>').replace('</body>','<script type="application/json" id="google-schedule-config">'+config+'</script><script>'+script+'</script></body>');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(req.method==='HEAD'?undefined:html);
   }
   const relative=decodeURIComponent(url.pathname).replace(/^\//,'');assert.ok(relative&&!relative.split('/').some(p=>p==='..'||p.startsWith('.')),'Unsafe path');
   const base=path.resolve(assetDirectory),file=path.resolve(base,relative);assert.ok(file.startsWith(base+path.sep),'Unsafe path');
   if(!fs.existsSync(file)||!fs.statSync(file).isFile())return json(404,{error:'not_found'});
   const real=fs.realpathSync(file);assert.ok(real.startsWith(fs.realpathSync(base)+path.sep),'Unsafe asset');
   const types={'.svg':'image/svg+xml','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};assert.ok(types[path.extname(file)],'Unsupported asset');
   res.writeHead(200,{'Content-Type':types[path.extname(file)]});if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res);
  }catch(_){if(!res.headersSent)json(503,{error:'snapshot_unavailable'});else res.end();}
 });
 return {server,snapshot,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);})};
}
module.exports={create,validateSnapshot};
