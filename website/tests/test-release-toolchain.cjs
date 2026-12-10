const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {preflightToolchain}=require('../scripts/build-cloudflare.cjs');
const directory=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'emilie-toolchain-')));
const spec=require('../release-toolchain/package.json');
const lock=fs.readFileSync(path.resolve(__dirname,'../release-toolchain/package-lock.json'));
const binaryRelative='node_modules/@esbuild/'+process.platform+'-'+process.arch+'/'+(process.platform==='win32'?'esbuild.exe':'bin/esbuild');
function json(file,value){const target=path.join(directory,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(value));}
function setup(){
 json('package.json',spec);
 fs.writeFileSync(path.join(directory,'package-lock.json'),lock);
 json('node_modules/wrangler/package.json',{version:spec.devDependencies.wrangler,main:'wrangler-dist/cli.js',dependencies:{esbuild:spec.devDependencies.esbuild}});
 fs.mkdirSync(path.join(directory,'node_modules/wrangler/wrangler-dist'),{recursive:true});fs.writeFileSync(path.join(directory,'node_modules/wrangler/wrangler-dist/cli.js'),'// synthetic CLI, never executed');
 json('node_modules/esbuild/package.json',{version:spec.devDependencies.esbuild,main:'index.js'});
 fs.writeFileSync(path.join(directory,'node_modules/esbuild/index.js'),'// synthetic module, never executed');
 fs.mkdirSync(path.dirname(path.join(directory,binaryRelative)),{recursive:true});fs.writeFileSync(path.join(directory,binaryRelative),'synthetic binary, never executed');
}
function probe(run){return preflightToolchain({directory,nodeVersion:'24.22.3',run});}
const noRun=()=>assert.fail('Invalid setup must block before executing tools');
try{
 setup();const calls=[];
 const healthy=(command,args,options)=>{
  calls.push({command,args,options});
  assert.equal(options.timeout,10000);assert.equal(options.maxBuffer,65536);assert.deepEqual(options.stdio,['pipe','pipe','pipe']);
  assert.equal(options.cwd,directory);assert.equal(options.env.ESBUILD_BINARY_PATH,path.join(directory,binaryRelative));
  assert.equal(options.env.CLOUDFLARE_API_TOKEN,undefined);assert.equal(options.env.GOOGLE_SHEETS_ACCESS_TOKEN,undefined);
  assert.equal(options.env.SYNTHETIC_PRIVATE_PROBE,undefined);
  return {status:0,stdout:args[0]==='--version'?spec.devDependencies.esbuild:'compiled'};
 };
 process.env.SYNTHETIC_PRIVATE_PROBE='do-not-forward';
 const ready=probe(healthy);delete process.env.SYNTHETIC_PRIVATE_PROBE;
 assert.equal(ready.state,'ready');assert.equal(ready.releaseCertified,false);assert.equal(ready.remoteWrites,0);
 assert.deepEqual(ready.checks.map(x=>x.stage),['node','pinned-packages','native-bundler-version','native-bundler-compile']);
 assert.equal(calls.length,2);assert.match(ready.lockDigest,/^[a-f0-9]{64}$/);assert.match(ready.binaryDigest,/^[a-f0-9]{64}$/);
 assert.ok(!JSON.stringify(ready).includes(directory),'Evidence does not expose private tool paths');
 for(const version of ['22.0.0','26.1.0','not-a-version'])assert.equal(preflightToolchain({directory,nodeVersion:version,run:noRun}).state,'blocked');
 for(const result of [{status:null,signal:'SIGKILL',stderr:'private error body'},{status:1,stderr:'private error body'},{status:null,error:{code:'ETIMEDOUT',message:'private error body'}}]){
  let count=0;const blocked=probe(()=>{count++;return result;});
  assert.equal(count,1,'Do not retry a failing native tool');assert.equal(blocked.state,'blocked');assert.ok(!JSON.stringify(blocked).includes('private error body'));
  assert.equal(blocked.checks.at(-1).outcome,result.signal?'process_killed':result.error?'timed_out':'process_failed');
 }
 let callsToVersion=0;
 const compileFailure=probe((command,args)=>{callsToVersion++;return args[0]==='--version'?{status:0,stdout:spec.devDependencies.esbuild}:{status:null,signal:'SIGKILL'};});
 assert.equal(callsToVersion,2);assert.equal(compileFailure.state,'blocked');assert.equal(compileFailure.checks.at(-1).stage,'native-bundler-compile');
 assert.equal(probe(()=>({status:0,stdout:'0.0.0'})).state,'blocked','Wrong native version cannot pass');
 json('node_modules/esbuild/package.json',{version:'0.0.0',main:'index.js'});assert.equal(probe(noRun).state,'blocked');setup();
 json('node_modules/wrangler/package.json',{version:spec.devDependencies.wrangler,dependencies:{esbuild:'0.0.0'}});assert.equal(probe(noRun).state,'blocked');setup();
 json('package-lock.json',{lockfileVersion:3,packages:{'':{devDependencies:{wrangler:'latest'}}}});assert.equal(probe(noRun).state,'blocked');setup();
 for(const scope of ['node_modules/wrangler','node_modules/wrangler/wrangler-dist'])for(const version of ['0.0.0',spec.devDependencies.esbuild]){
  const nested=scope+'/node_modules/esbuild';json(nested+'/package.json',{version,main:'index.js'});fs.writeFileSync(path.join(directory,nested,'index.js'),'// unreviewed nested module');
  assert.equal(probe(noRun).state,'blocked','Wrangler must use the actual probed top-level bundler even if a nested version label matches');
  fs.rmSync(path.join(directory,scope,'node_modules'),{recursive:true});
 }
 const binary=path.join(directory,binaryRelative),original=binary+'.original';fs.renameSync(binary,original);fs.symlinkSync(original,binary);
 // A symlink that stays inside the pinned node_modules tree is allowed.
 assert.equal(probe(healthy).state,'ready');fs.unlinkSync(binary);fs.renameSync(original,binary);
 let probes=0;
 const mutated=probe((command,args,options)=>{probes++;const r=healthy(command,args,options);if(probes===2)fs.writeFileSync(binary,'changed');return r;});
 assert.equal(mutated.state,'blocked','Tool mutation during preflight invalidates the observation');
 assert.equal(preflightToolchain({directory:path.join(directory,'missing'),nodeVersion:'24.22.3',run:noRun}).state,'blocked');
 const cli=path.resolve(__dirname,'../scripts/build-cloudflare.cjs'),receipt=path.join(directory,'blocked-receipt.json');
 const blockedCLI=require('node:child_process').spawnSync(process.execPath,[cli,'--preflight','--toolchain-dir',path.join(directory,'missing'),'--receipt',receipt],{encoding:'utf8'});
 assert.equal(blockedCLI.status,1);assert.equal(JSON.parse(blockedCLI.stdout).state,'blocked');assert.equal(JSON.parse(fs.readFileSync(receipt)).state,'blocked');
 assert.equal(fs.statSync(receipt).mode&0o777,0o600);assert.ok(!blockedCLI.stdout.includes(directory));
 const invalidCLI=require('node:child_process').spawnSync(process.execPath,[cli,'--preflight','--verify-live','https://example.invalid'],{encoding:'utf8'});
 assert.equal(invalidCLI.status,1);assert.equal(invalidCLI.stdout,'');
 console.log('Release preflight: locked package versions, native compile probe, early SIGKILL/timeout/mismatch detection, no retries, credential-free child environment and bounded diagnostics pass.');
}finally{delete process.env.SYNTHETIC_PRIVATE_PROBE;fs.rmSync(directory,{recursive:true,force:true});}
