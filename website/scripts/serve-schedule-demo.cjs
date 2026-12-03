// Loopback-only rehearsal on the real demo page. No Google credentials or writes.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),schedule=require('./table-schedule.cjs'),{compile,build}=require('./preview-trip-workbook.cjs');
function create(envelope,{port=8082,directory=path.resolve(__dirname,'../.private/dummy-preview/site')}={}){
 let rows=schedule.encode(envelope),records=[];const token=crypto.randomBytes(24).toString('hex'),adapter=schedule.factory(),choiceCache=new Map();
 adapter.describe(rows);build(envelope.tabs,directory,{retrievedAt:envelope.retrievedAt,sharedProfiles:envelope.sharedProfiles,schedulePreview:{endpoint:'/__schedule',token}});
 const storage={guard(){},read:()=>structuredClone(rows),history:()=>structuredClone(records),prepare:r=>records.push(structuredClone(r)),abort:r=>{records.find(v=>v.id===r.id).state='aborted';},assertLiteral(writes){for(const w of writes)assert.ok([0,1,2,6,9].includes(w.column)&&w.row>0&&w.row<rows.length-1,'Only narrow Plan cells');},commit:r=>{rows=require('./schedule-transactions.cjs').patch(rows,r.writes);records.find(v=>v.id===r.id).state='committed';}};
 const response=()=>{const e=schedule.decode(rows),model=adapter.describe(rows),undone=new Set(records.filter(r=>r.state==='committed'&&r.undoOf).map(r=>r.undoOf));model.history=records.filter(r=>r.state==='committed'&&!r.undoOf&&!undone.has(r.id)).map(r=>({id:r.id,createdAt:r.createdAt}));return {mode:'local-rehearsal',model,data:compile(e.tabs,{retrievedAt:envelope.retrievedAt,sharedProfiles:e.sharedProfiles}).data.trips.demo};};
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const json=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
  try{
   const host='127.0.0.1:'+server.address().port;if(req.headers.host!==host)return json(403,{error:'Loopback host required'});
   const url=new URL(req.url,'http://'+host);
   if(url.pathname.startsWith('/__schedule')){
    if(req.method==='GET'&&url.pathname==='/__schedule/model')return json(200,response());
    if(req.method!=='POST'||!['/__schedule/apply','/__schedule/choices'].includes(url.pathname))return json(404,{error:'Unknown scheduling action'});
    assert.equal(req.headers.origin,'http://'+host,'Same-origin rehearsal required');assert.equal(req.headers['x-schedule-preview'],token,'Preview request token required');assert.ok(req.headers['content-type']?.startsWith('application/json'),'Expected JSON');
    let text='';for await(const chunk of req){text+=chunk;assert.ok(text.length<=16000,'Request too large');}
    const command=JSON.parse(text);assert.equal(command.trip,'demo');
    if(url.pathname==='/__schedule/choices'){
     assert.deepEqual(Object.keys(command).sort(),['before','id','minutes','trip']);assert.equal(command.before,schedule.digest(rows),'Source changed; reload before editing');
     const key=JSON.stringify(command);if(!choiceCache.has(key)||choiceCache.get(key).until<Date.now()){const value=schedule.choices(rows,command.id,command.minutes);if(choiceCache.size>=8)choiceCache.clear();choiceCache.set(key,{value,until:Date.now()+30000});}return json(200,choiceCache.get(key).value);
    }
    schedule.run(storage,adapter,command,'local-rehearsal');return json(200,response());
   }
   if(req.method!=='GET'&&req.method!=='HEAD')return json(405,{error:'Read only'});
   const decoded=decodeURIComponent(url.pathname),file=path.resolve(directory,'.'+decoded+(decoded.endsWith('/')?'index.html':''));assert.ok(file.startsWith(directory+path.sep),'Invalid path');
   const ext=path.extname(file),types={'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json'};
   if(!fs.existsSync(file))return json(404,{error:'Not found'});res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream'});if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res);
  }catch(e){json(409,{error:e.message});}
 });
 return {server,response,token,storage,get rows(){return rows;},listen:()=>new Promise(resolve=>server.listen(port,'127.0.0.1',resolve))};
}
if(require.main===module){const envelope=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),app=create(envelope);app.listen().then(()=>console.log('Demo editor: http://127.0.0.1:8082/demo/ · preview changes only; Google saves inactive.'));}
module.exports={create};
