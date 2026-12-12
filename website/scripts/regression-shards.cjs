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
 // Keep the named test in the modulo index array so every other assignment
 // stays unchanged. All other discovered tests retain the existing fallback.
 const remaining=tests.filter(test=>test!==CI_HEAVY_TEST),chosen=remaining.filter((test,index)=>test==='test-trip-schedule.mjs'?shard.index===4:index%(CI_SHARD_COUNT-1)===shard.index-2);assert.ok(chosen.length,'Regression shard must not be empty');return chosen;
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
// Pure publisher adoption check. Inputs are actual REST receipts; this function
// does not fetch, publish, retry or replace any source/runtime/browser gate.
function validateCI({run,jobs,reports,downloadedAggregate},{tests,expected}){
 validateTests(tests);assert.match(expected.codeSha??'',/^[a-f0-9]{40}$/,'Expected exact CI commit required');
 for(const key of ['runId','runAttempt','workflowId'])assert.match(String(expected[key]??''),/^[1-9]\d*$/,'Expected CI '+key+' required');
 assert.match(expected.repository??'',/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/,'Expected repository required');assert.match(expected.workflowPath??'',/^\.github\/workflows\/[^/]+\.ya?ml$/,'Expected workflow path required');assert.match(expected.dependencyDigest??'',/^[a-f0-9]{64}$/,'Independent dependency digest required');
 const runUrl='https://github.com/'+expected.repository+'/actions/runs/'+expected.runId;
 assert.equal(String(run.id),String(expected.runId),'CI run identity differs');assert.equal(String(run.run_attempt),String(expected.runAttempt),'CI run attempt differs');assert.equal(run.head_sha,expected.codeSha,'CI run commit differs');assert.equal(run.repository?.full_name,expected.repository,'CI repository differs');assert.equal(String(run.workflow_id),String(expected.workflowId),'CI workflow identity differs');assert.equal(run.path,expected.workflowPath,'CI workflow path differs');assert.equal(run.html_url,runUrl,'CI run URL differs');
 const success=value=>{assert.equal(value.status,'completed','CI execution not completed');assert.equal(value.conclusion,'success','CI execution did not succeed');};success(run);
 assert.ok(Array.isArray(jobs)&&jobs.length===CI_SHARD_COUNT+1,'Expected five shard jobs and final regression job');
 const names=Array.from({length:CI_SHARD_COUNT},(_,i)=>'regression-shard ('+(i+1)+')').concat('regression').sort();assert.deepEqual(jobs.map(job=>job.name).sort(),names,'CI job set differs');const ids=new Set();
 for(const job of jobs){
  success(job);assert.match(String(job.id??''),/^[1-9]\d*$/,'Missing CI job identity');assert.ok(!ids.has(String(job.id)),'Duplicate CI job identity');ids.add(String(job.id));assert.equal(String(job.run_id),String(expected.runId),'CI job run differs');assert.equal(String(job.run_attempt),String(expected.runAttempt),'CI job attempt differs');assert.equal(job.head_sha,expected.codeSha,'CI job commit differs');assert.equal(job.html_url,runUrl+'/job/'+job.id,'CI job URL differs');
  assert.ok(Array.isArray(job.steps)&&job.steps.length>0,'Missing CI steps');const stepNames=new Set(),numbers=new Set();for(const step of job.steps){success(step);assert.ok(!stepNames.has(step.name)&&!numbers.has(step.number),'Duplicate CI step');stepNames.add(step.name);numbers.add(step.number);}
  const required=['Run actions/checkout@v4','Run actions/setup-node@v4','Run npm ci --ignore-scripts --no-fund --no-audit'];
  if(job.name==='regression')required.push('Require every shard job','Run actions/download-artifact@v4','Verify complete exact-candidate regression coverage','Retain aggregate regression timings');
  else{const index=Number(/\((\d+)\)$/.exec(job.name)[1]);required.push('Run node scripts/test-website.cjs --shard '+index+'/'+CI_SHARD_COUNT+' --timings "$RUNNER_TEMP/website-timings-'+index+'.json"',"Run if git ls-files -- 'dist/index.html' 'dist/*/index.html' 'dist/trips.json' '.private/**' '.env*' | grep -q .; then",'Retain regression timings');}
  for(const name of required)assert.ok(stepNames.has(name),'Required CI step missing: '+name);
 }
 assert.ok(Array.isArray(reports)&&reports.length===CI_SHARD_COUNT,'Missing CI shard artifacts');const node=reports[0]?.node;assert.match(node??'',/^v24\.\d+\.\d+$/,'Actual CI Node 24 cohort required');
 const context={codeSha:expected.codeSha,runId:String(expected.runId),runAttempt:String(expected.runAttempt),node,dependencyDigest:expected.dependencyDigest};
 const verified=aggregateCI(reports,{tests,context});assert.deepEqual(downloadedAggregate,verified,'Downloaded aggregate differs from independently verified coverage');
 return{codeSha:expected.codeSha,runId:context.runId,runAttempt:context.runAttempt,repository:expected.repository,workflowId:String(expected.workflowId),workflowPath:expected.workflowPath,node,dependencyDigest:expected.dependencyDigest,jobCount:jobs.length,tests:tests.length,coverageDigest:verified.sharding.coverageDigest};
}
module.exports={CI_SHARD_COUNT,CI_HEAVY_TEST,discover,parseShard,select,selectCI,inputContext,aggregate,aggregateCI,validateCI};
