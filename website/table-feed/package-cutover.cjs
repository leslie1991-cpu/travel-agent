// Prepare three public services and the separate authenticated editor together.
// Never deploy or activate.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {packageFeed,packageQuiz,packageFood}=require('./package-entities.cjs');
const {writeRegistrySetup,registrySetupSource}=require('./package-setup.cjs');
const {packageEditor}=require('../itinerary-editor/package.cjs');
const {check}=require('../scripts/apps-script-syntax.cjs');
const names={feed:'compact-feed',quiz:'quiz-sync',food:'food-sync',editor:'owner-editor'};
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function configuration(value){
 assert.deepEqual(Object.keys(value).sort(),['aliases','registryId']);
 assert.deepEqual(Object.keys(value.aliases).sort(),['dinner','lunch','quiz']);
 for(const kind of ['quiz','dinner','lunch'])registrySetupSource(kind,value.registryId,value.aliases[kind]);
 return value;
}
function filesFor(kind){return kind==='editor'?['Code.gs','appsscript.json','URL-LICENSE.txt','package.json','Editor.html','ImmediateEditor.html']:['Code.gs','appsscript.json','URL-LICENSE.txt','upgrade.json',...(kind==='feed'?[]:['Setup.gs'])];}
function verify(directory){
 const receipt=JSON.parse(fs.readFileSync(path.join(directory,'cutover.json'),'utf8'));
 assert.deepEqual(Object.keys(receipt).sort(),['configuration','files','format','source']);
 assert.ok(['registry-cutover-package-v1','registry-cutover-package-v2'].includes(receipt.format));configuration(receipt.configuration);
 const inventory=receipt.format==='registry-cutover-package-v1'?{feed:'compact-feed',quiz:'quiz-sync',dinner:'dinner-sync',lunch:'lunch-sync',editor:'owner-editor'}:names;
 assert.deepEqual(Object.keys(receipt.source).sort(),['dirty','sha']);
 assert.match(receipt.source.sha,/^[a-f0-9]{40}$/);assert.equal(typeof receipt.source.dirty,'boolean');
 const expected=Object.entries(inventory).flatMap(([kind,name])=>filesFor(kind).map(file=>name+'/'+file)).sort();
 assert.deepEqual(Object.keys(receipt.files).sort(),expected,'Incomplete package inventory');
 for(const relative of expected){
  const file=path.join(directory,relative);
  assert.ok(fs.lstatSync(file).isFile(),'Package requires regular files');
  assert.match(receipt.files[relative],/^[a-f0-9]{64}$/);
  assert.equal(hash(fs.readFileSync(file)),receipt.files[relative],'Package bytes changed');
 }
 for(const [kind,name]of Object.entries(inventory)){
  const folder=path.join(directory,name),source=fs.readFileSync(path.join(folder,'Code.gs'),'utf8');
  check(source,'Cutover '+kind);
  const upgrade=JSON.parse(fs.readFileSync(path.join(folder,kind==='editor'?'package.json':'upgrade.json'),'utf8'));
  assert.equal(upgrade.codeSha256,hash(source),'Stale upgrade receipt');
  const deployment=require('../scripts/service-deployment.cjs');
  if(upgrade.deployment||deployment.hasProbe(source))deployment.verify(source,upgrade.deployment,kind);
  assert.equal(upgrade.format,kind==='editor'?'authenticated-editor-package-v1':kind==='feed'?'entity-feed-upgrade-v1':kind==='quiz'?'entity-quiz-upgrade-v1':'entity-food-upgrade-v1');
  const manifest=JSON.parse(fs.readFileSync(path.join(folder,'appsscript.json'),'utf8'));
  if(kind==='editor'){
   assert.equal(manifest.webapp.executeAs,'USER_ACCESSING','Editor must run as its authenticated user');
   assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/userinfo.email'));
   assert.ok(!manifest.oauthScopes.some(scope=>scope.includes('/auth/drive')),'Editor must not gain private Drive scopes');
   assert.equal(upgrade.compactMode,'time-and-structural-gated');assert.match(source,/function editorStructuralStorage_\(/);
   continue;
  }
  assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/script.scriptapp'));
  if(kind==='feed'){
   assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets.readonly'));
   assert.ok(!manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets'));
   assert.match(source,/function tablePrivateReview_\(/);
   assert.match(source,/function tableScheduleRefresh_\(/);
  }else{
   if(kind!=='quiz')assert.equal(upgrade.meal,kind);
   if(kind==='food'){assert.match(source,/const FOOD_COMBINED_SERVICE=true;/);assert.match(source,/function connectFoodRegistryResults_\(/);}
   assert.equal(fs.readFileSync(path.join(folder,'Setup.gs'),'utf8'),registrySetupSource(kind,receipt.configuration.registryId,kind==='food'?{lunch:receipt.configuration.aliases.lunch,dinner:receipt.configuration.aliases.dinner}:receipt.configuration.aliases[kind]),'Wrong service setup');
  }
 }
 return {verified:true,source:receipt.source,services:Object.keys(inventory),deployed:false,releaseCertified:false};
}
function prepare(directory,config){
 configuration(config);
 assert.ok(!fs.existsSync(directory),'Use a new package directory; existing artifacts must be retained');
 const root=path.resolve(__dirname,'../..');
 const source={sha:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),dirty:!!execFileSync('git',['status','--porcelain','--untracked-files=normal'],{cwd:root,encoding:'utf8'}).trim()};
 execFileSync(process.execPath,[path.join(__dirname,'build-entities.cjs')],{stdio:'pipe'});
 execFileSync(process.execPath,[path.resolve(__dirname,'../itinerary-editor/build.cjs')],{stdio:'pipe'});
 fs.mkdirSync(path.dirname(directory),{recursive:true});
 const stage=fs.mkdtempSync(path.join(path.dirname(directory),'.cutover-'));
 try{
  const generated=path.join(__dirname,'generated/entities');
  for(const [kind,name]of Object.entries(names)){
   const target=path.join(stage,name);
   if(kind==='editor')packageEditor(path.resolve(__dirname,'../itinerary-editor/generated'),target);
   else if(kind==='feed')packageFeed(generated,target);
   else{
    if(kind==='quiz')packageQuiz(generated,target);else packageFood(generated,target,kind);
    writeRegistrySetup(target,kind,config.registryId,kind==='food'?{lunch:config.aliases.lunch,dinner:config.aliases.dinner}:config.aliases[kind]);
   }
  }
  const files={};
  for(const [kind,name]of Object.entries(names))for(const file of filesFor(kind)){
   const relative=name+'/'+file;files[relative]=hash(fs.readFileSync(path.join(stage,relative)));
  }
  fs.writeFileSync(path.join(stage,'cutover.json'),JSON.stringify({format:'registry-cutover-package-v2',source,configuration:config,files},null,2)+'\n');
  const result=verify(stage);fs.renameSync(stage,directory);return result;
 }finally{if(fs.existsSync(stage))fs.rmSync(stage,{recursive:true,force:true});}
}
if(require.main===module){
 try{
  const args=process.argv.slice(2);let result;
  if(args.length===2&&args[0]==='--verify')result=verify(path.resolve(args[1]));
  else{
   assert.ok(args.length===4&&args[0]==='--config'&&args[2]==='--output','Usage: --config <private-config.json> --output <new-private-directory>, or --verify <directory>');
   result=prepare(path.resolve(args[3]),JSON.parse(fs.readFileSync(args[1],'utf8')));
  }
  console.log(JSON.stringify(result));
 }catch{console.error('Cutover package failed validation; no Google changes were performed.');process.exitCode=1;}
}
module.exports={prepare,verify};
