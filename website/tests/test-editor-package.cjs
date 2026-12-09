const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {packageEditor}=require('../itinerary-editor/package.cjs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-editor-package-'));
try{
 execFileSync(process.execPath,[path.resolve(__dirname,'../itinerary-editor/build.cjs')],{stdio:'pipe'});
 const generated=path.resolve(__dirname,'../itinerary-editor/generated'),receipt=packageEditor(generated,temp),source=fs.readFileSync(path.join(temp,'Code.gs'),'utf8');
 assert.equal(receipt.codeSha256,crypto.createHash('sha256').update(source).digest('hex'));assert.equal(receipt.compactMode,'time-and-structural-gated');
 assert.equal((source.match(/function doGet\(/g)||[]).length,1);assert.equal((source.match(/function doPost\(/g)||[]).length,1);assert.match(source,/function prepareDemoEnrollment\(/);assert.doesNotMatch(source,/function editorEnrollmentConfig_\(/);
 assert.match(source,/function entityTableRead_\(/);assert.match(source,/function saveImmediateEditor\(/);assert.match(source,/var EntityTimeSchedule/);
 assert.match(source,/var NewTripAuthority_/);assert.match(source,/REGISTRY_OWNER_TOKEN/);
 const manifest=JSON.parse(fs.readFileSync(path.join(temp,'appsscript.json')));assert.equal(manifest.webapp.executeAs,'USER_ACCESSING');assert.ok(!manifest.oauthScopes.some(scope=>scope.includes('/auth/drive')));
 for(const name of ['Editor.html','ImmediateEditor.html'])assert.equal(fs.readFileSync(path.join(temp,name),'utf8'),fs.readFileSync(path.join(generated,name),'utf8'),'Packaging does not change the approved editor UI');
 assert.ok(!fs.existsSync(path.join(temp,'Setup.gs'))&&!fs.existsSync(path.join(temp,'baseline.json')),'No private settings or initialization state in generated package');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
console.log('Authenticated editor package passed: complete single handler/bundles/readers, exact hash, unchanged UI, user-executed identity manifest and no private setup/state or Drive scope. Deployment remains separate.');
