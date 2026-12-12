const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {preflightRelease,preflightAssetHeaders}=require('../scripts/build-cloudflare.cjs');
const directory=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'atlas-release-prechecks-'))),spec=require('../release-toolchain/package.json');
function json(file,value){const target=path.join(directory,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(value));}
const raw='/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/build-info.json\n  Cache-Control: no-store\n/trips.json\n  Cache-Control: no-cache\n/schedule-options.json\n  Cache-Control: no-cache\n';
const runtime={compatibility_date:'2026-12-04',compatibility_flags:['nodejs_compat','fetch_redirect_error'],usage_model:'standard',assets:{headers:{version:2,rules:{'/*':{set:{'referrer-policy':'strict-origin-when-cross-origin','x-content-type-options':'nosniff'},unset:[]},'/build-info.json':{set:{'cache-control':'no-store'},unset:[]},'/schedule-options.json':{set:{'cache-control':'no-cache'},unset:[]},'/trips.json':{set:{'cache-control':'no-cache'},unset:[]}}},raw_headers:raw,static_routing:{user_worker:['/api/*']},serve_directly:true,raw_run_worker_first:['/api/*'],base_path:'/'}};
function tools(){
 json('package.json',spec);fs.copyFileSync(path.resolve(__dirname,'../release-toolchain/package-lock.json'),path.join(directory,'package-lock.json'));
 json('node_modules/wrangler/package.json',{version:spec.devDependencies.wrangler,main:'wrangler-dist/cli.js',dependencies:{esbuild:spec.devDependencies.esbuild}});
 fs.mkdirSync(path.join(directory,'node_modules/wrangler/wrangler-dist'),{recursive:true});fs.writeFileSync(path.join(directory,'node_modules/wrangler/wrangler-dist/cli.js'),'// not executed');
 json('node_modules/esbuild/package.json',{version:spec.devDependencies.esbuild,main:'index.js'});fs.writeFileSync(path.join(directory,'node_modules/esbuild/index.js'),'// not executed');
 const binary='node_modules/@esbuild/'+process.platform+'-'+process.arch+'/'+(process.platform==='win32'?'esbuild.exe':'bin/esbuild');fs.mkdirSync(path.dirname(path.join(directory,binary)),{recursive:true});fs.writeFileSync(path.join(directory,binary),'synthetic binary');
}
const clone=value=>structuredClone(value);
try{
 tools();const original=JSON.stringify(runtime),current=preflightAssetHeaders(runtime);
 assert.equal(current.outcome,'matches');assert.equal(current.previousRuntimeSHA256,current.expectedRuntimeSHA256);assert.equal(JSON.stringify(runtime),original,'Never normalize/mutate existing runtime');
 const old=clone(runtime);delete old.assets.headers.rules['/build-info.json'];old.assets.raw_headers=raw.replace('/build-info.json\n  Cache-Control: no-store\n','');
 const delta=preflightAssetHeaders(old);assert.equal(delta.outcome,'generated_headers_changed');assert.notEqual(delta.previousRuntimeSHA256,delta.expectedRuntimeSHA256);assert.equal(delta.expectedRuntimeSHA256,current.expectedRuntimeSHA256,'Known cache-header change is caught before uploading');
 for(const mutate of [x=>{x.assets.headers.version=3;},x=>{x.assets.headers.rules['/build-info.json'].set['cache-control']='public';},x=>{x.assets.raw_headers+='  unknown: private\n';},x=>{x.assets.headers.rules['/secret']={set:{authorization:'PRIVATE-RUNTIME-SENTINEL'},unset:[]};},x=>{delete x.assets.raw_headers;},x=>{delete x.assets.headers.rules['/build-info.json'];}]){
  const value=clone(runtime);mutate(value);const check=preflightAssetHeaders(value);assert.equal(check.outcome,'invalid_or_missing');assert.doesNotMatch(JSON.stringify(check),/PRIVATE-RUNTIME-SENTINEL/);
 }
 const unexpected=clone(runtime);unexpected.unknownFutureSetting={private:'PRIVATE-RUNTIME-SENTINEL'};
 assert.notEqual(preflightAssetHeaders(unexpected).expectedRuntimeSHA256,current.expectedRuntimeSHA256,'Unknown runtime fields participate in the exact planned digest');
 const calls=[];
 function healthy(command,args,options){
  calls.push({command,args,options});assert.equal(options.timeout,10000);assert.equal(options.maxBuffer,65536);
  for(const key of ['CLOUDFLARE_API_TOKEN','GOOGLE_SHEETS_ACCESS_TOKEN','NODE_OPTIONS','SYNTHETIC_PRIVATE_PROBE'])assert.equal(options.env[key],undefined);
  if(args[0]==='--version')return{status:0,stdout:spec.devDependencies.esbuild};
  if(args[0]==='-e')return{status:0,stdout:'compiled'};
  assert.equal(options.env.ESBUILD_BINARY_PATH,undefined);assert.deepEqual(options.stdio,['ignore','pipe','pipe']);return{status:0,stdout:'passed'};
 }
 process.env.SYNTHETIC_PRIVATE_PROBE='do not forward';
 const probe=(options={})=>preflightRelease({directory,previousRuntime:runtime,nodeVersion:'24.13.0',run:healthy,...options});
 const ready=probe();delete process.env.SYNTHETIC_PRIVATE_PROBE;
 assert.equal(ready.state,'ready');assert.equal(ready.releaseCertified,false);assert.equal(ready.remoteWrites,0);assert.equal(calls.length,6);
 assert.deepEqual(ready.checks.map(x=>x.stage),['asset-runtime-headers','repository-docs','result-poll','native-selection','static-publication']);
 assert.deepEqual(calls.slice(2).map(x=>path.basename(x.args[0])),['check-repository-docs.cjs','test-app-result-poll.cjs','test-cloudflare-native-selection.cjs','test-cloudflare-publication.cjs']);
 assert.doesNotMatch(JSON.stringify(ready),new RegExp(directory.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 for(const previousRuntime of [old,null,{}, {assets:{raw_headers:'private unsupported',headers:{}}}]){
  calls.length=0;const blocked=probe({previousRuntime});assert.equal(blocked.state,'blocked');assert.equal(calls.length,2,'Header drift blocks all remaining local checks and source work');
 }
 for(const name of ['check-repository-docs.cjs','test-app-result-poll.cjs','test-cloudflare-native-selection.cjs','test-cloudflare-publication.cjs']){
  calls.length=0;const failed=probe({run:(command,args,options)=>args[0].endsWith(name)?{status:1,stderr:'PRIVATE-FAILURE-SENTINEL'}:healthy(command,args,options)});
  assert.equal(failed.state,'blocked');assert.equal(failed.checks.at(-1).outcome,'process_failed');assert.doesNotMatch(JSON.stringify(failed),/PRIVATE-FAILURE-SENTINEL/);
  assert.equal(calls.length,failed.checks.length,'No retry or later check follows the failing stage');
 }
 for(const failure of [{status:null,error:{code:'ETIMEDOUT'}},{status:null,signal:'SIGKILL'}]){
  const failed=probe({run:(command,args,options)=>args[0].endsWith('check-repository-docs.cjs')?failure:healthy(command,args,options)});assert.equal(failed.state,'blocked');assert.equal(failed.checks.at(-1).outcome,failure.signal?'process_killed':'timed_out');
 }
 const version=path.join(directory,'previous.json'),receipt=path.join(directory,'blocked.json');json('previous.json',{success:true,result:{resources:{script_runtime:runtime}}});
 const cli=path.resolve(__dirname,'../scripts/build-cloudflare.cjs');
 const blocked=cp.spawnSync(process.execPath,[cli,'--preflight-release','--previous-version',version,'--toolchain-dir',path.join(directory,'missing'),'--receipt',receipt],{encoding:'utf8'});
 assert.equal(blocked.status,1);assert.equal(JSON.parse(blocked.stdout).scope,'local-release-prechecks');assert.equal(fs.statSync(receipt).mode&0o777,0o600);
 const originalReceipt=fs.readFileSync(receipt);const duplicate=cp.spawnSync(process.execPath,[cli,'--preflight-release','--previous-version',version,'--receipt',receipt],{encoding:'utf8'});assert.equal(duplicate.status,1);assert.deepEqual(fs.readFileSync(receipt),originalReceipt,'Never replace an existing receipt');
 const missing=cp.spawnSync(process.execPath,[cli,'--preflight-release'],{encoding:'utf8'});assert.equal(missing.status,1);assert.equal(missing.stdout,'');
 console.log('Release prechecks: existing focused checks, early exact header drift, bounded credential-free execution, fail-fast/no retries and immutable CLI receipts pass.');
}finally{delete process.env.SYNTHETIC_PRIVATE_PROBE;fs.rmSync(directory,{recursive:true,force:true});}
