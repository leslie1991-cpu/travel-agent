// Synthetic local child-process tests only; no CI dispatch or remote actions.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync,spawnSync}=require('node:child_process');
const helper=require('../scripts/regression-shards.cjs'),{runRegressionTest}=require('../scripts/test-website.cjs');
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-shards-')),root=path.resolve(__dirname,'..'),tests=Array.from({length:6},(_,i)=>'test-fixture-'+i+'.cjs');
const context={codeSha:'a'.repeat(40),node:process.version,runId:'123',runAttempt:'1',dependencyDigest:'b'.repeat(64)},reports=[];let checks=0;
function reject(mutate){const value=structuredClone(reports);mutate(value);assert.throws(()=>helper.aggregate(value,{tests,context}));checks++;}
try{
 const directory=path.join(scratch,'tests');fs.mkdirSync(directory);
 for(const name of tests)fs.writeFileSync(path.join(directory,name),"const fs=require('node:fs');fs.writeFileSync("+JSON.stringify(path.join(scratch,name+'.done'))+",'executed',{flag:'wx'});\n");
 assert.deepEqual(helper.discover(scratch),tests);assert.deepEqual(helper.select(tests,null),tests);
 const punctuation=['test-a-b.cjs','test-a.cjs','test-z.cjs'];assert.deepEqual(helper.select(punctuation,null),punctuation);
 for(let index=1;index<=3;index++){
  const shard=helper.parseShard(['--shard',index+'/3']),selected=helper.select(tests,shard),started=performance.now(),completed=[];
  for(const name of selected){const start=performance.now();runRegressionTest(path.join(directory,name),{quiet:true,index:completed.length+1,total:selected.length});completed.push({test:name,passed:true,elapsedMs:performance.now()-start});}
  // The synthetic wrapper actually checks this shard's executed fixture markers.
  const wrapper=path.join(scratch,'wrapper-'+index+'.cjs');fs.writeFileSync(wrapper,"const assert=require('node:assert/strict'),fs=require('node:fs');for(const file of "+JSON.stringify(selected.map(name=>path.join(scratch,name+'.done')))+")assert.equal(fs.readFileSync(file,'utf8'),'executed');\n");
  const wrapperStart=performance.now();runRegressionTest(wrapper,{quiet:true,index:1,total:1});
  reports.push({v:1,startedAt:new Date().toISOString(),node:context.node,codeSha:context.codeSha,mode:'regression',passed:true,discoveredTests:tests.length,discoveredNames:tests,selectedTests:selected,inputContext:context,shard,tests:completed,releaseWrapper:{passed:true,elapsedMs:performance.now()-wrapperStart},elapsedMs:performance.now()-started});
 }
 const result=helper.aggregate(reports,{tests,context});assert.equal(result.passed,true);assert.equal(result.tests.length,6);assert.deepEqual(result.tests.map(test=>test.test),tests);assert.equal(fs.readdirSync(scratch).filter(name=>name.endsWith('.done')).length,6);assert.equal(result.sharding.releaseWrappers.length,3);checks++;
 reject(r=>r.pop());reject(r=>r.push(r[0]));reject(r=>r[1]=structuredClone(r[0]));
 reject(r=>r[0].tests.pop());reject(r=>r[0].tests.push(r[0].tests[0]));reject(r=>r[0].tests.reverse());reject(r=>r[0].selectedTests=[]);
 reject(r=>r[0].passed=false);reject(r=>r[0].tests[0].passed=false);reject(r=>r[0].releaseWrapper.passed=false);reject(r=>delete r[0].releaseWrapper);
 reject(r=>r[0].codeSha='c'.repeat(40));reject(r=>r[0].inputContext.codeSha='c'.repeat(40));reject(r=>r[0].inputContext.node='v24.0.0');reject(r=>r[0].inputContext.runId='124');reject(r=>r[0].inputContext.runAttempt='2');reject(r=>r[0].inputContext.dependencyDigest='c'.repeat(64));
 reject(r=>r[0].node='v24.0.0');reject(r=>r[0].discoveredNames=r[0].discoveredNames.slice(1));reject(r=>r[0].discoveredTests--);
 reject(r=>r[0].shard.index=4);reject(r=>r[0].shard.count=2);reject(r=>r[0].tests[0].elapsedMs=-1);reject(r=>r[0].startedAt='missing');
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
 const empty=path.join(scratch,'empty-reports');fs.mkdirSync(empty);
 for(const [args,pattern] of [[['--shard','0/3'],/shard/],[['--verify-shards',empty],/three shard reports/]]){
  const file=path.join(scratch,'failed-'+checks+'.json'),result=spawnSync(process.execPath,[path.join(root,'scripts/test-website.cjs'),...args,'--timings',file],{encoding:'utf8'});
  assert.equal(result.status,1);assert.match(result.stderr,pattern);const failed=JSON.parse(fs.readFileSync(file));assert.equal(failed.passed,false);assert.equal(failed.tests.length,0);checks++;
 }
 console.log(JSON.stringify({suite:'regression-shards',checks,actualSyntheticProcesses:11,fixtures:6,fullUnionExactlyOnce:true,remoteActions:0}));
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
