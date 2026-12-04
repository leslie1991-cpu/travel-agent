const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {prepare,verify}=require('../table-feed/package-cutover.cjs');
async function main(){
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-cutover-'));
try{
 const directory=path.join(scratch,'packet'),config={registryId:'synthetic-registry-1234567890',aliases:{quiz:{old:'example'},dinner:{},lunch:{}}};
 const result=prepare(directory,config);assert.equal(result.deployed,false);assert.equal(result.releaseCertified,false);
 assert.deepEqual(result.services,['feed','quiz','food','editor']);
 for(const name of ['compact-feed','quiz-sync','food-sync']){
  const manifest=JSON.parse(fs.readFileSync(path.join(directory,name,'appsscript.json'),'utf8'));
  assert.deepEqual(manifest.webapp,{executeAs:'USER_DEPLOYING',access:'ANYONE_ANONYMOUS'},name+' must keep its public endpoint running as the deploying owner');
 }
 const editorManifest=JSON.parse(fs.readFileSync(path.join(directory,'owner-editor','appsscript.json'),'utf8'));
 assert.deepEqual(editorManifest.webapp,{access:'ANYONE',executeAs:'USER_ACCESSING'},'The separate editor must require Google authentication and run as the accessing user');
 const probeReceipts=['compact-feed','quiz-sync','food-sync'].map(name=>JSON.parse(fs.readFileSync(path.join(directory,name,'upgrade.json'),'utf8')));
 assert.deepEqual(probeReceipts.map(receipt=>receipt.deployment.service),['feed','quiz','food']);
 const inspect=require('../scripts/service-deployment.cjs').inspect;
 const missing=await inspect(directory,{}, {fetchImpl:()=>assert.fail('Missing URLs must not initiate requests')});
 assert.ok(missing.checks.every(check=>check.status==='endpoint_missing'&&!check.verified));assert.equal(missing.writesPerformed,false);assert.equal(missing.releaseCertified,false);
 const noEndpoints=path.join(scratch,'endpoints.json');fs.writeFileSync(noEndpoints,'{}');
 const cli=require('node:child_process').spawnSync(process.execPath,[path.resolve(__dirname,'../scripts/service-deployment.cjs'),'--package',directory,'--endpoints',noEndpoints],{encoding:'utf8'});
 assert.equal(cli.status,1);assert.equal(cli.stderr,'');assert.deepEqual(JSON.parse(cli.stdout),missing,'The actual CLI must verify packages without a circular module failure');
 let requests=0;
 const endpoint='https://script.google.com/macros/s/synthetic-deployment-1234567890/exec';
 const installed=await inspect(directory,{feed:endpoint,quiz:endpoint,food:endpoint},{fetchImpl:async(url,options)=>{assert.equal(options.method,'GET');return{ok:true,text:async()=>JSON.stringify(probeReceipts[requests++].deployment)};}});
 assert.equal(requests,3);assert.ok(installed.checks.every(check=>check.verified));assert.equal(installed.releaseCertified,false,'Installed code alone never certifies a release');
 await assert.rejects(()=>inspect(directory,{feed:endpoint,quiz:'https://example.org/'},{fetchImpl:()=>assert.fail('Validate every target before requesting any')}));
 await assert.rejects(()=>inspect(directory,{editor:endpoint},{fetchImpl:()=>assert.fail('Do not probe the authenticated editor anonymously')}));
 assert.throws(()=>prepare(directory,config),/retained/,'Do not overwrite an earlier handover');
 const manifestFile=path.join(directory,'cutover.json'),originalManifest=fs.readFileSync(manifestFile,'utf8');
 const setup=path.join(directory,'food-sync/Setup.gs'),originalSetup=fs.readFileSync(setup,'utf8');
 fs.copyFileSync(path.join(directory,'quiz-sync/Setup.gs'),setup);
 assert.throws(()=>verify(directory),/bytes changed/,'Detect a wrong copied setup before deployment');
 const altered=JSON.parse(originalManifest);altered.files['food-sync/Setup.gs']=crypto.createHash('sha256').update(fs.readFileSync(setup)).digest('hex');
 fs.writeFileSync(manifestFile,JSON.stringify(altered));
 assert.throws(()=>verify(directory),/Wrong service setup/,'Even a refreshed checksum cannot accept another service profile');
 fs.writeFileSync(setup,originalSetup);fs.writeFileSync(manifestFile,originalManifest);
 const receipt=path.join(directory,'quiz-sync/upgrade.json'),originalReceipt=fs.readFileSync(receipt,'utf8'),stale=JSON.parse(originalReceipt);
 stale.codeSha256='0'.repeat(64);fs.writeFileSync(receipt,JSON.stringify(stale));
 const staleInventory=JSON.parse(originalManifest);staleInventory.files['quiz-sync/upgrade.json']=crypto.createHash('sha256').update(fs.readFileSync(receipt)).digest('hex');
 fs.writeFileSync(manifestFile,JSON.stringify(staleInventory));assert.throws(()=>verify(directory),/Stale upgrade receipt/);
 fs.writeFileSync(receipt,originalReceipt);fs.writeFileSync(manifestFile,originalManifest);
 const hiddenProbe=JSON.parse(originalReceipt);delete hiddenProbe.deployment;fs.writeFileSync(receipt,JSON.stringify(hiddenProbe));
 const hiddenInventory=JSON.parse(originalManifest);hiddenInventory.files['quiz-sync/upgrade.json']=crypto.createHash('sha256').update(fs.readFileSync(receipt)).digest('hex');fs.writeFileSync(manifestFile,JSON.stringify(hiddenInventory));
 assert.throws(()=>verify(directory),/identity/,'A new package cannot hide its deployment stamp by dropping receipt fields');
 fs.writeFileSync(receipt,originalReceipt);fs.writeFileSync(manifestFile,originalManifest);
 assert.equal(verify(directory).verified,true);
 assert.throws(()=>prepare(path.join(scratch,'bad'),{...config,aliases:{quiz:{},dinner:{}}}));
 assert.ok(!fs.existsSync(path.join(scratch,'bad')),'Invalid inputs do not create partial packages');
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
console.log('Coordinated service package passed: four fresh packages with combined food voting including the authenticated editor, wrong-profile and stale-receipt rejection, immutable prior bundles, no deployment claim.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
