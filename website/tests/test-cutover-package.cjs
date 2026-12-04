const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {prepare,verify}=require('../table-feed/package-cutover.cjs');
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-cutover-'));
try{
 const directory=path.join(scratch,'packet'),config={registryId:'synthetic-registry-1234567890',aliases:{quiz:{old:'example'},dinner:{},lunch:{}}};
 const result=prepare(directory,config);assert.equal(result.deployed,false);assert.equal(result.releaseCertified,false);
 assert.deepEqual(result.services,['feed','quiz','food','editor']);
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
 assert.equal(verify(directory).verified,true);
 assert.throws(()=>prepare(path.join(scratch,'bad'),{...config,aliases:{quiz:{},dinner:{}}}));
 assert.ok(!fs.existsSync(path.join(scratch,'bad')),'Invalid inputs do not create partial packages');
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
console.log('Coordinated service package passed: four fresh packages with combined food voting including the authenticated editor, wrong-profile and stale-receipt rejection, immutable prior bundles, no deployment claim.');
