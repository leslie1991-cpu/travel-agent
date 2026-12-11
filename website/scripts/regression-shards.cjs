// Small deterministic selection/coverage gate for the existing regression runner.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
// Measured 178s dominant test gets one isolated job; all other tests remain discovered.
const CI_SHARD_COUNT=5,CI_HEAVY_TEST='test-entity-structural-google.cjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
function validateTests(tests){assert.ok(Array.isArray(tests)&&tests.length>0,'Missing discovered regressions');assert.deepEqual(tests,[...new Set(tests)].sort(),'Discovered regressions must be unique and sorted');assert.ok(tests.every(name=>/^test-[^/\\]+\.(?:cjs|mjs)$/.test(name)),'Invalid regression filename');return tests;}
function discover(root){return validateTests(fs.readdirSync(path.join(root,'tests')).filter(name=>/^test-.*\.(?:cjs|mjs)$/.test(name)).sort());}
function validateShard(shard){assert.ok(shard&&Number.isInteger(shard.index)&&Number.isInteger(shard.count)&&shard.count>=1&&shard.count<=16&&shard.index>=1&&shard.index<=shard.count,'Invalid regression shard');return shard;}
function parseShard(argv){const positions=argv.flatMap((arg,index)=>arg==='--shard'?[index]:[]);assert.ok(positions.length<=1,'Duplicate --shard');if(!positions.length)return null;const value=argv[positions[0]+1],match=/^([1-9]\d*)\/([1-9]\d*)$/.exec(value??'');assert.ok(match,'--shard requires index/count');return validateShard({index:Number(match[1]),count:Number(match[2])});}
function select(tests,shard){validateTests(tests);if(!shard)return tests.slice();validateShard(shard);const chosen=tests.filter((_,index)=>index%shard.count===shard.index-1);assert.ok(chosen.length,'Regression shard must not be empty');return chosen;}
function selectCI(tests,shard){
 validateTests(tests);validateShard(shard);assert.equal(shard.count,CI_SHARD_COUNT,'Unexpected CI shard count');assert.ok(tests.includes(CI_HEAVY_TEST),'Expected heavy regression is missing or renamed');
 if(shard.index===1)return[CI_HEAVY_TEST];
 const remaining=tests.filter(test=>test!==CI_HEAVY_TEST),chosen=remaining.filter((_,index)=>index%(CI_SHARD_COUNT-1)===shard.index-2);assert.ok(chosen.length,'Regression shard must not be empty');return chosen;
}

function inputContext(root,codeSha){
 assert.match(codeSha??'',/^[a-f0-9]{40}$/,'Sharded checks require exact commit SHA');
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),codeSha,'Checkout HEAD differs from requested commit');
 assert.equal(process.versions.node.split('.')[0],'24','Sharded checks require Node 24');
 const runId=process.env.GITHUB_RUN_ID,runAttempt=process.env.GITHUB_RUN_ATTEMPT;
 assert.match(runId??'',/^[1-9]\d*$/,'Missing GitHub run identity');assert.match(runAttempt??'',/^[1-9]\d*$/,'Missing GitHub run attempt');
 const directory=path.join(root,'itinerary-editor'),files=['package.json','package-lock.json'],lock=JSON.parse(fs.readFileSync(path.join(directory,'package-lock.json')));
 const installed=Object.entries(lock.packages).filter(([name])=>name).map(([name,entry])=>{
  assert.ok(/^node_modules\//.test(name)&&!name.split('/').includes('..'),'Invalid locked package path');
  const bytes=fs.readFileSync(path.join(directory,name,'package.json')),pkg=JSON.parse(bytes);assert.equal(pkg.version,entry.version,'Installed dependency version differs from lock');return[name,pkg.version,hash(bytes)];
 }).sort((a,b)=>a[0].localeCompare(b[0]));
 return{codeSha,runId,runAttempt,node:process.version,dependencyDigest:hash(JSON.stringify({files:files.map(file=>[file,hash(fs.readFileSync(path.join(directory,file)))]),installed}))};
}
function elapsed(value){assert.ok(Number.isFinite(value)&&value>=0,'Invalid regression elapsed time');}
function aggregate(reports,{tests,context,shardCount=3,selectTests=select}){
 validateTests(tests);validateShard({index:1,count:shardCount});assert.ok(Array.isArray(reports)&&reports.length===shardCount,'Missing or extra shard report');const seen=new Set(),combined=[],wrappers=[];
 for(const report of reports){
  assert.ok(report&&report.v===1&&report.mode==='regression'&&report.passed===true,'Shard did not pass regression checks');
  assert.deepEqual(report.inputContext,context,'Shard commit/Node/dependency context differs');assert.equal(report.codeSha,context.codeSha,'Shard commit differs');assert.equal(report.node,context.node,'Shard Node differs');
  assert.equal(report.discoveredTests,tests.length,'Discovered count differs');assert.deepEqual(report.discoveredNames,tests,'Discovered regression set differs');
  const shard=validateShard(report.shard);assert.equal(shard.count,shardCount,'Shard count differs');assert.ok(!seen.has(shard.index),'Duplicate shard report');seen.add(shard.index);
  const chosen=selectTests(tests,shard);assert.deepEqual(report.selectedTests,chosen,'Selected regression set differs');assert.deepEqual(report.tests.map(test=>test.test),chosen,'Completed regression set differs');
  for(const test of report.tests){assert.equal(test.passed,true,'Regression did not pass');elapsed(test.elapsedMs);combined.push({...test,shard:shard.index});}
  assert.equal(report.releaseWrapper?.passed,true,'Release wrapper did not pass');elapsed(report.releaseWrapper.elapsedMs);elapsed(report.elapsedMs);assert.ok(Number.isFinite(Date.parse(report.startedAt)),'Missing shard start time');wrappers.push({shard:shard.index,...report.releaseWrapper});
 }
 combined.sort((a,b)=>a.test<b.test?-1:a.test>b.test?1:0);assert.deepEqual(combined.map(test=>test.test),tests,'Aggregate omits or duplicates regressions');
 return{v:1,startedAt:reports.map(report=>report.startedAt).sort()[0],node:context.node,codeSha:context.codeSha,mode:'regression',passed:true,discoveredTests:tests.length,tests:combined,releaseWrapper:{passed:true,elapsedMs:Math.max(...wrappers.map(wrapper=>wrapper.elapsedMs))},elapsedMs:Math.max(...reports.map(report=>report.elapsedMs)),sharding:{count:shardCount,coverageDigest:hash(JSON.stringify(tests)),inputContext:context,releaseWrappers:wrappers.sort((a,b)=>a.shard-b.shard),timingMeaning:'Maximum shard process elapsed time; excludes job queues, setup and aggregate verification'}};
}
function aggregateCI(reports,{tests,context}){assert.ok(tests.includes(CI_HEAVY_TEST),'Expected heavy regression is missing or renamed');return aggregate(reports,{tests,context,shardCount:CI_SHARD_COUNT,selectTests:selectCI});}
module.exports={CI_SHARD_COUNT,CI_HEAVY_TEST,discover,parseShard,select,selectCI,inputContext,aggregate,aggregateCI};
