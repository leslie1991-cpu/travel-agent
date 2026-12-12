// Synthetic local child-process tests only; no CI dispatch or remote actions.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync,spawnSync}=require('node:child_process');
const helper=require('../scripts/regression-shards.cjs'),{runRegressionTest}=require('../scripts/test-website.cjs');
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-shards-')),root=path.resolve(__dirname,'..'),tests=[helper.CI_HEAVY_TEST,...Array.from({length:5},(_,i)=>'test-fixture-'+i+'.cjs')].sort();
const context={codeSha:'a'.repeat(40),node:process.version,runId:'123',runAttempt:'1',dependencyDigest:'b'.repeat(64)},reports=[];let checks=0;
function reject(mutate){const value=structuredClone(reports);mutate(value);assert.throws(()=>helper.aggregateCI(value,{tests,context}));checks++;}
function fixtureReports(label,count,choose){
 const fixture=path.join(scratch,label),directory=path.join(fixture,'tests');fs.mkdirSync(directory,{recursive:true});
 for(const name of tests)fs.writeFileSync(path.join(directory,name),"const fs=require('node:fs');fs.writeFileSync("+JSON.stringify(path.join(fixture,name+'.done'))+",'executed',{flag:'wx'});\n");
 assert.deepEqual(helper.discover(fixture),tests);const output=[];
 for(let index=1;index<=count;index++){
  const shard=helper.parseShard(['--shard',index+'/'+count]),selected=choose(tests,shard),started=performance.now(),completed=[];
  for(const name of selected){const start=performance.now();runRegressionTest(path.join(directory,name),{quiet:true,index:completed.length+1,total:selected.length});completed.push({test:name,passed:true,elapsedMs:performance.now()-start});}
  // The synthetic wrapper actually checks this shard's executed fixture markers.
  const wrapper=path.join(fixture,'wrapper-'+index+'.cjs');fs.writeFileSync(wrapper,"const assert=require('node:assert/strict'),fs=require('node:fs');for(const file of "+JSON.stringify(selected.map(name=>path.join(fixture,name+'.done')))+")assert.equal(fs.readFileSync(file,'utf8'),'executed');\n");
  const wrapperStart=performance.now();runRegressionTest(wrapper,{quiet:true,index:1,total:1});
  output.push({v:1,startedAt:new Date().toISOString(),node:context.node,codeSha:context.codeSha,mode:'regression',passed:true,discoveredTests:tests.length,discoveredNames:tests,selectedTests:selected,inputContext:context,shard,tests:completed,releaseWrapper:{passed:true,elapsedMs:performance.now()-wrapperStart},elapsedMs:performance.now()-started});
 }
 assert.equal(fs.readdirSync(fixture).filter(name=>name.endsWith('.done')).length,6);return output;
}
try{
 const workflow=fs.readFileSync(path.join(root,'../.github/workflows/website-ci.yml'),'utf8');assert.match(workflow,/shard: \[1, 2, 3, 4, 5\]/);assert.ok(workflow.includes('--shard ${{ matrix.shard }}/5'));
 assert.equal(helper.CI_SHARD_COUNT,5);assert.deepEqual(helper.select(tests,null),tests);
 const punctuation=['test-a-b.cjs','test-a.cjs','test-z.cjs'];assert.deepEqual(helper.select(punctuation,null),punctuation);
 // Literal assignments detect filtering the affinity test out of the modulo
 // array, which would silently reshuffle every later discovered test.
 const affinityNames=[helper.CI_HEAVY_TEST,'test-a.cjs','test-b.cjs','test-c.cjs','test-d.cjs','test-e.cjs','test-trip-schedule.mjs','test-u.cjs','test-v.cjs','test-w.cjs','test-z.cjs'].sort();
 const affinityExpected=[[helper.CI_HEAVY_TEST],['test-a.cjs','test-e.cjs','test-w.cjs'],['test-b.cjs','test-z.cjs'],['test-c.cjs','test-trip-schedule.mjs','test-u.cjs'],['test-d.cjs','test-v.cjs']];
 const assignments=names=>Array.from({length:5},(_,i)=>helper.selectCI(names,{index:i+1,count:5}));
 assert.deepEqual(assignments(affinityNames),affinityExpected);assert.deepEqual(assignments(affinityNames).flat().sort(),affinityNames);checks+=2;
 const absent=affinityNames.filter(name=>name!=='test-trip-schedule.mjs');assert.deepEqual(assignments(absent),[[helper.CI_HEAVY_TEST],['test-a.cjs','test-e.cjs','test-z.cjs'],['test-b.cjs','test-u.cjs'],['test-c.cjs','test-v.cjs'],['test-d.cjs','test-w.cjs']]);checks++;
 const withUnknown=[...affinityNames,'test-y-new.mjs'].sort();assert.deepEqual(assignments(withUnknown),[[helper.CI_HEAVY_TEST],['test-a.cjs','test-e.cjs','test-w.cjs'],['test-b.cjs','test-y-new.mjs'],['test-c.cjs','test-trip-schedule.mjs','test-u.cjs','test-z.cjs'],['test-d.cjs','test-v.cjs']]);assert.deepEqual(assignments(withUnknown).flat().sort(),withUnknown);checks+=2;
 // Selection/aggregation fixtures only; these asserted reports do not represent
 // execution of the production suite. Existing child-process checks follow.
 const affinityReports=affinityExpected.map((selected,index)=>({v:1,startedAt:new Date().toISOString(),node:context.node,codeSha:context.codeSha,mode:'regression',passed:true,discoveredTests:affinityNames.length,discoveredNames:affinityNames,selectedTests:selected,inputContext:context,shard:{index:index+1,count:5},tests:selected.map(test=>({test,passed:true,elapsedMs:0})),releaseWrapper:{passed:true,elapsedMs:0},elapsedMs:0}));
 assert.deepEqual(helper.aggregateCI(affinityReports,{tests:affinityNames,context}).tests.map(test=>test.test),affinityNames);checks++;
 for(const mutate of [r=>{const item=r[3].tests.find(t=>t.test==='test-trip-schedule.mjs');r[3].tests=r[3].tests.filter(t=>t!==item);r[3].selectedTests=r[3].selectedTests.filter(t=>t!==item.test);r[2].tests.push(item);r[2].selectedTests.push(item.test);},r=>{r[3].tests.push(r[3].tests[0]);r[3].selectedTests.push(r[3].selectedTests[0]);},r=>{r[3].tests.pop();r[3].selectedTests.pop();},r=>{r[3].tests.push({test:'test-not-discovered.cjs',passed:true,elapsedMs:0});r[3].selectedTests.push('test-not-discovered.cjs');}]){const bad=structuredClone(affinityReports);mutate(bad);assert.throws(()=>helper.aggregateCI(bad,{tests:affinityNames,context}));checks++;}
 const discovered=helper.discover(root),remaining=discovered.filter(name=>name!==helper.CI_HEAVY_TEST),actual=assignments(discovered);assert.deepEqual(actual[0],[helper.CI_HEAVY_TEST]);assert.deepEqual(actual.flat().sort(),discovered);
 for(const[index,name]of remaining.entries())assert.equal(actual.findIndex(selected=>selected.includes(name))+1,name==='test-trip-schedule.mjs'?4:index%4+2,'Only the named affinity may differ from existing modulo indices: '+name);checks++;
 reports.push(...fixtureReports('five',5,helper.selectCI));
 const result=helper.aggregateCI(reports,{tests,context});assert.equal(result.passed,true);assert.equal(result.tests.length,6);assert.deepEqual(result.tests.map(test=>test.test),tests);assert.equal(result.sharding.releaseWrappers.length,5);assert.deepEqual(reports[0].selectedTests,[helper.CI_HEAVY_TEST]);assert.equal(result.tests.filter(test=>test.test===helper.CI_HEAVY_TEST).length,1);checks++;
 // Legacy generic three-way reports remain verifiable as historical evidence;
 // they are never accepted by the independently fixed current CI gate.
 const legacy=fixtureReports('legacy-three',3,helper.select);assert.equal(helper.aggregate(legacy,{tests,context,shardCount:3}).passed,true);assert.throws(()=>helper.aggregateCI(legacy,{tests,context}));checks++;
 const expanded=[...tests,'test-newly-discovered.cjs'].sort();assert.deepEqual(Array.from({length:5},(_,i)=>helper.selectCI(expanded,{index:i+1,count:5})).flat().sort(),expanded);checks++;
 for(const count of [3,4,6]){assert.throws(()=>helper.selectCI(tests,{index:1,count}),/CI shard count/);checks++;}
 const withoutHeavy=tests.filter(test=>test!==helper.CI_HEAVY_TEST);assert.throws(()=>helper.selectCI(withoutHeavy,{index:1,count:5}),/heavy regression/);assert.throws(()=>helper.aggregateCI(reports,{tests:withoutHeavy,context}),/heavy regression/);assert.throws(()=>helper.aggregateCI(reports,{tests:[...tests,helper.CI_HEAVY_TEST].sort(),context}));checks+=3;
 reject(r=>{r[1].selectedTests[0]=r[2].selectedTests[0];r[1].tests[0]=r[2].tests[0];});
 reject(r=>{r[1].selectedTests.push(helper.CI_HEAVY_TEST);r[1].tests.push(r[0].tests[0]);});
 reject(r=>{[r[0].selectedTests,r[1].selectedTests]=[r[1].selectedTests,r[0].selectedTests];[r[0].tests,r[1].tests]=[r[1].tests,r[0].tests];});
 reject(r=>r.pop());reject(r=>r.push(r[0]));reject(r=>r[1]=structuredClone(r[0]));
 reject(r=>r[0].tests.pop());reject(r=>r[0].tests.push(r[0].tests[0]));reject(r=>r[1].tests.reverse());reject(r=>r[0].selectedTests=[]);
 reject(r=>r[0].passed=false);reject(r=>r[0].tests[0].passed=false);reject(r=>r[0].releaseWrapper.passed=false);reject(r=>delete r[0].releaseWrapper);
 reject(r=>r[0].codeSha='c'.repeat(40));reject(r=>r[0].inputContext.codeSha='c'.repeat(40));reject(r=>r[0].inputContext.node='v24.0.0');reject(r=>r[0].inputContext.runId='124');reject(r=>r[0].inputContext.runAttempt='2');reject(r=>r[0].inputContext.dependencyDigest='c'.repeat(64));
 reject(r=>r[0].node='v24.0.0');reject(r=>r[0].discoveredNames=r[0].discoveredNames.slice(1));reject(r=>r[0].discoveredTests--);
 reject(r=>r[0].shard.index=6);reject(r=>r[0].shard.count=2);reject(r=>r[0].tests[0].elapsedMs=-1);reject(r=>r[0].startedAt='missing');
 for(const args of [['--shard'],['--shard','0/3'],['--shard','4/3'],['--shard','1/0'],['--shard','1/17'],['--shard','1.5/3'],['--shard','1/3','--shard','2/3']]){assert.throws(()=>helper.parseShard(args));checks++;}
 assert.throws(()=>helper.select(tests,{index:7,count:7}),/empty/);assert.throws(()=>helper.select([...tests,tests[0]],null));checks+=2;
 // Actual context comes from this checkout, GitHub identity and installed lock
 // versions, never from a report supplied to the aggregate command.
 const oldId=process.env.GITHUB_RUN_ID,oldAttempt=process.env.GITHUB_RUN_ATTEMPT,head=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 process.env.GITHUB_RUN_ID='123';process.env.GITHUB_RUN_ATTEMPT='1';
 try{const actual=helper.inputContext(root,head);assert.equal(actual.codeSha,head);assert.equal(actual.node,process.version);assert.equal(actual.runId,'123');assert.match(actual.dependencyDigest,/^[a-f0-9]{64}$/);assert.throws(()=>helper.inputContext(root,'f'.repeat(40)),/HEAD differs/);
 const originalRead=fs.readFileSync;fs.readFileSync=function(file,...args){const value=originalRead.call(this,file,...args);if(typeof file==='string'&&file.endsWith('/node_modules/acorn/package.json'))return Buffer.from(JSON.stringify({...JSON.parse(value),version:'0.0.0'}));return value;};
 try{assert.throws(()=>helper.inputContext(root,head),/dependency version differs/);}finally{fs.readFileSync=originalRead;}
 delete process.env.GITHUB_RUN_ATTEMPT;assert.throws(()=>helper.inputContext(root,head),/run attempt/);checks+=4;}
 finally{if(oldId===undefined)delete process.env.GITHUB_RUN_ID;else process.env.GITHUB_RUN_ID=oldId;if(oldAttempt===undefined)delete process.env.GITHUB_RUN_ATTEMPT;else process.env.GITHUB_RUN_ATTEMPT=oldAttempt;}
 // Pure future-publisher adoption uses raw REST run/jobs plus downloaded files.
 // CI Node deliberately differs from this local runtime: never relabel it.
 const expected={codeSha:context.codeSha,runId:context.runId,runAttempt:context.runAttempt,repository:'example/travel',workflowId:'42',workflowPath:'.github/workflows/website-ci.yml',dependencyDigest:context.dependencyDigest};
 const runUrl='https://github.com/'+expected.repository+'/actions/runs/'+expected.runId,ciNode='v24.22.3';
 const ciReports=structuredClone(reports);for(const report of ciReports){report.node=ciNode;report.inputContext.node=ciNode;}
 const ciContext={...context,node:ciNode},aggregate=helper.aggregateCI(ciReports,{tests,context:ciContext});
 const ok={status:'completed',conclusion:'success'},common=['Run actions/checkout@v4','Run actions/setup-node@v4','Run npm ci --ignore-scripts --no-fund --no-audit'];
 const ci={run:{...ok,id:123,run_attempt:1,head_sha:expected.codeSha,repository:{full_name:expected.repository},workflow_id:42,path:expected.workflowPath,html_url:runUrl},jobs:[],reports:ciReports,downloadedAggregate:aggregate};
 for(let index=1;index<=6;index++){
  const final=index===6,required=final?['Require every shard job','Run actions/download-artifact@v4','Verify complete exact-candidate regression coverage','Retain aggregate regression timings']:['Run node scripts/test-website.cjs --shard '+index+'/5 --timings "$RUNNER_TEMP/website-timings-'+index+'.json"',"Run if git ls-files -- 'dist/index.html' 'dist/*/index.html' 'dist/trips.json' '.private/**' '.env*' | grep -q .; then",'Retain regression timings'];
  ci.jobs.push({...ok,id:100+index,run_id:123,run_attempt:1,head_sha:expected.codeSha,html_url:runUrl+'/job/'+(100+index),name:final?'regression':'regression-shard ('+index+')',steps:[...common,...required].map((name,i)=>({...ok,name,number:i+1}))});
 }
 const adopted=helper.validateCI(ci,{tests,expected});assert.equal(adopted.node,ciNode);assert.equal(adopted.jobCount,6);assert.equal(adopted.tests,6);checks++;
 function rejectCI(mutate,options={tests,expected}){const value=structuredClone(ci);mutate(value);assert.throws(()=>helper.validateCI(value,options));checks++;}
 for(const [key,value] of [['id',124],['run_attempt',2],['head_sha','c'.repeat(40)],['workflow_id',43],['path','.github/workflows/other.yml'],['html_url',runUrl+'/attempts/1'],['status','in_progress'],['conclusion','failure']])rejectCI(v=>v.run[key]=value);
 rejectCI(v=>v.run.repository.full_name='other/travel');rejectCI(v=>v.jobs.pop());rejectCI(v=>v.jobs=[v.jobs[5]]);rejectCI(v=>v.jobs.push(v.jobs[0]));rejectCI(v=>v.jobs[1]=structuredClone(v.jobs[0]));
 for(const [key,value] of [['status','in_progress'],['conclusion','failure'],['run_id',124],['run_attempt',2],['head_sha','c'.repeat(40)],['html_url',runUrl+'/job/999'],['name','other'],['id',undefined]])rejectCI(v=>v.jobs[0][key]=value);
 rejectCI(v=>v.jobs[0].steps.splice(3,1));rejectCI(v=>v.jobs[0].steps.splice(4,1));rejectCI(v=>v.jobs[5].steps.splice(5,1));rejectCI(v=>v.jobs[5].steps.splice(3,1));rejectCI(v=>v.jobs[0].conclusion='skipped');rejectCI(v=>v.jobs[0].steps[3].conclusion='skipped');rejectCI(v=>v.jobs[5].steps[5].status='in_progress');rejectCI(v=>v.jobs[0].steps.push(v.jobs[0].steps[0]));
 rejectCI(v=>v.reports[0].releaseWrapper=null);rejectCI(v=>v.reports[0].tests[0].passed=false);rejectCI(v=>v.reports.pop());rejectCI(v=>v.reports[0].passed=false);rejectCI(v=>v.reports[0].inputContext.runAttempt='2');rejectCI(v=>v.reports[0].inputContext.dependencyDigest='c'.repeat(64));rejectCI(v=>v.reports[0].node='v22.0.0');rejectCI(v=>v.reports[1].node='v24.13.0');rejectCI(v=>v.downloadedAggregate.tests.pop());rejectCI(v=>v.downloadedAggregate.sharding.releaseWrappers.pop());rejectCI(v=>v.downloadedAggregate.passed=false);rejectCI(v=>v.downloadedAggregate.extra='asserted');
 rejectCI(()=>{}, {tests:[...tests,'test-new.cjs'].sort(),expected});rejectCI(()=>{}, {tests,expected:{...expected,dependencyDigest:undefined}});
 const empty=path.join(scratch,'empty-reports');fs.mkdirSync(empty);
 for(const [args,pattern] of [[['--shard','0/5'],/shard/],...['3','4','6'].map(count=>[['--shard','1/'+count],/CI shard count/]),[['--verify-shards',empty],/five named shard reports/]]){
  const file=path.join(scratch,'failed-'+checks+'.json'),result=spawnSync(process.execPath,[path.join(root,'scripts/test-website.cjs'),...args,'--timings',file],{encoding:'utf8'});
  assert.equal(result.status,1);assert.match(result.stderr,pattern);const failed=JSON.parse(fs.readFileSync(file));assert.equal(failed.passed,false);assert.equal(failed.tests.length,0);checks++;
 }
 console.log(JSON.stringify({suite:'regression-shards',checks,actualSyntheticProcesses:25,fixtures:6,executedSyntheticWrappers:5,historicalThreeReportsPreserved:true,fullUnionExactlyOnce:true,remoteActions:0}));
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
