const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {check}=require('../scripts/apps-script-syntax.cjs');
for(const source of ['const age=60_000;','const source={};source.value??=[];','const count=10n;','const source={};source.value||=[];'])assert.throws(()=>check(source),/unsupported Apps Script syntax/);
assert.equal(check('const age=60000; const source={};const value=source.value??(source.value=[]);const count=BigInt(10);').includes('60000'),true);
// Check the actual generated bundles, not only a syntax regex or tiny fixture.
const {bundle}=require('../scripts/apps-script-bundle.cjs');
for(const [entry,name,options]of [['entity-table-feed','TableFeed',{discover:true}],['table-feed','TableFeed',{}],['schedule-service','OwnerSchedule',{}],['table-schedule','OwnerSchedule',{}]]){
 const source=bundle(entry,name,options);check(source,name);
 // Execute the actual registry and schema dependency path; syntax alone would
 // miss an explicit inventory omitting a new transitive CommonJS dependency.
 const schemaBundle=source.replace('return require("./'+entry+'.cjs");','return require("./website-schema.cjs");');assert.notEqual(schemaBundle,source);
 const runtime=vm.createContext({});vm.runInContext(schemaBundle,runtime);runtime[name].sectionKeys({overview:{readingBindings:[]}},'example');
}
// Handwritten handlers are parsed by Google alongside their generated bundle.
for(const directory of ['table-feed','quiz-sync','dinner-voting','itinerary-editor'])for(const file of fs.readdirSync(path.resolve(__dirname,'../',directory)).filter(n=>n.endsWith('.gs')))check(fs.readFileSync(path.resolve(__dirname,'../',directory,file),'utf8'),file);
console.log('Apps Script compatibility passed: real generated bundles/handlers parse under ES2020, with numeric separators, logical assignments and BigInt literals rejected. Actual Google execution remains separate.');

// The one-file upgrade ships all handlers once and never overwrites owner setup.
const os=require('node:os'),crypto=require('node:crypto'),{packageFeed,packageQuiz,packageFood}=require('../table-feed/package-entities.cjs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-feed-package-'));
try{
 const generated=path.join(temp,'generated'),target=path.join(temp,'upgrade');fs.mkdirSync(generated);fs.mkdirSync(target);
 fs.writeFileSync(path.join(generated,'Validators.gs'),bundle('entity-table-feed','TableFeed',{discover:true}));
 for(const [from,to]of [['EntitySources.gs','TableSources.gs'],['BookingAuthority.gs','BookingAuthority.gs'],['Code.gs','Code.gs'],['SiteCatalog.gs','SiteCatalog.gs'],['PublicDrafts.gs','PublicDrafts.gs'],['RegistryAuthority.gs','RegistryAuthority.gs'],['RegistryRouteAuthority.gs','RegistryRouteAuthority.gs'],['EntityRegistration.gs','Registration.gs'],['SourceMigration.gs','SourceMigration.gs'],['ScheduleTransitions.gs','ScheduleTransitions.gs']])fs.copyFileSync(path.resolve(__dirname,'../table-feed',from),path.join(generated,to));
 fs.copyFileSync(path.resolve(__dirname,'../table-feed/appsscript.json'),path.join(generated,'appsscript.json'));fs.writeFileSync(path.join(generated,'URL-LICENSE.txt'),'Synthetic test license');
 fs.writeFileSync(path.join(target,'Setup.gs'),'Owner setup remains unchanged');fs.writeFileSync(path.join(target,'baseline.json'),'Private baseline remains unchanged');
 const receipt=packageFeed(generated,target),source=fs.readFileSync(path.join(target,'Code.gs'),'utf8');
 assert.equal((source.match(/function doGet\(/g)||[]).length,1);
 assert.match(source,/function tableBookingRead_\(/);assert.match(source,/TABLE_BOOKING_SOURCE_READ_TOKEN/);
 assert.match(source,/function tableRegistryAuthorityTrip_\(/);assert.match(source,/var TableRegistryAuthority_/);
 assert.match(source,/function installTripRegistration\(/);assert.match(source,/function tableServiceCapability_\(/);
 assert.match(source,/function tableReviewedMigration_\(/);assert.doesNotMatch(source,/function tableInstalledMigration_\(/,'No approval is installed by default');
 assert.match(source,/private-source-reviews-v1/);assert.match(source,/function tablePrivateReview_\(/,'Reusable review discovery is included without embedding a revision');
 assert.equal(receipt.codeSha256,crypto.createHash('sha256').update(source).digest('hex'));
 assert.equal(fs.readFileSync(path.join(target,'Setup.gs'),'utf8'),'Owner setup remains unchanged');assert.equal(fs.readFileSync(path.join(target,'baseline.json'),'utf8'),'Private baseline remains unchanged');
 assert.doesNotMatch(source,/PASTE_PRIVATE_FOLDER_ID|EMILIE_JAPAN_BASELINE_ID/,'Upgrade cannot include private initialization settings');
 const before='a'.repeat(64),after='b'.repeat(64),review={version:1,trip:'example',beforeManifest:'c'.repeat(64),afterManifest:'d'.repeat(64),beforeDigest:before,afterDigest:after,approval:{beforeDigest:before,afterDigest:after,approvedBy:'Synthetic editor',approvedAt:'2026-12-04T01:00:00Z',changes:[]}};
 const reviewedTarget=path.join(temp,'reviewed'),reviewedReceipt=packageFeed(generated,reviewedTarget,{migrationReview:review}),reviewedSource=fs.readFileSync(path.join(reviewedTarget,'Code.gs'),'utf8');
 assert.equal((reviewedSource.match(/function tableInstalledMigration_\(/g)||[]).length,1);
 assert.match(reviewedSource,/reviewed-source-migration-v1/);check(reviewedSource,'Explicitly reviewed feed');
 assert.equal(reviewedReceipt.codeSha256,crypto.createHash('sha256').update(reviewedSource).digest('hex'));
 assert.throws(()=>packageFeed(generated,reviewedTarget,{migrationReview:{...review,approval:null}}),/Invalid migration approval fields/);
 assert.equal(fs.readFileSync(path.join(reviewedTarget,'Code.gs'),'utf8'),reviewedSource,'Invalid review must retain the usable package');
 const quizGenerated=path.join(generated,'quiz'),quizTarget=path.join(temp,'quiz-upgrade');fs.mkdirSync(quizGenerated);
 for(const file of ['Validators.gs','RegistryAuthority.gs','TableSources.gs','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,file),path.join(quizGenerated,file));
 for(const file of ['EntityCatalogs.gs','QuizSetup.gs','ResultRegistration.gs','ScheduleTransitions.gs'])fs.copyFileSync(path.resolve(__dirname,'../table-feed',file),path.join(quizGenerated,file));
 for(const file of ['Code.gs','appsscript.json'])fs.copyFileSync(path.resolve(__dirname,'../quiz-sync',file),path.join(quizGenerated,file));
 const quizReceipt=packageQuiz(generated,quizTarget),quizSource=fs.readFileSync(path.join(quizTarget,'Code.gs'),'utf8');
 assert.doesNotMatch(quizSource,/function tableBookingRead_\(|TABLE_BOOKING_SOURCE_READ_TOKEN/);
 assert.match(quizSource,/function tableRegistryAuthorityTrip_\(/);assert.match(quizSource,/var TableRegistryAuthority_/);
 assert.equal((quizSource.match(/function doGet\(/g)||[]).length,1);assert.equal((quizSource.match(/function doPost\(/g)||[]).length,1);assert.doesNotMatch(quizSource,/function installTripRegistration\(/);assert.match(quizSource,/function configureTableQuiz_\(/);assert.match(quizSource,/function qTripIdentity\(/);
 for(const meal of ['lunch','dinner']){
  const mealGenerated=path.join(generated,meal),mealTarget=path.join(temp,meal+'-upgrade');fs.mkdirSync(mealGenerated);
  for(const file of ['Validators.gs','RegistryAuthority.gs','TableSources.gs','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,file),path.join(mealGenerated,file));
  for(const file of ['EntityCatalogs.gs','FoodSetup.gs','ResultRegistration.gs','ScheduleTransitions.gs'])fs.copyFileSync(path.resolve(__dirname,'../table-feed',file),path.join(mealGenerated,file));
  for(const file of ['Code.gs','appsscript.json'])fs.copyFileSync(path.resolve(__dirname,'../dinner-voting',file),path.join(mealGenerated,file));
  const mealReceipt=packageFood(generated,mealTarget,meal),mealSource=fs.readFileSync(path.join(mealTarget,'Code.gs'),'utf8');
  assert.doesNotMatch(mealSource,/function tableBookingRead_\(|TABLE_BOOKING_SOURCE_READ_TOKEN/);
  assert.match(mealSource,/function tableRegistryAuthorityTrip_\(/);assert.match(mealSource,/var TableRegistryAuthority_/);
  assert.equal(mealReceipt.meal,meal);assert.equal(mealReceipt.codeSha256,crypto.createHash('sha256').update(mealSource).digest('hex'));
  assert.equal((mealSource.match(/function doGet\(/g)||[]).length,1);assert.equal((mealSource.match(/function doPost\(/g)||[]).length,1);assert.match(mealSource,/function configureTableFood_\(/);assert.match(mealSource,/function dTripIdentity\(/);assert.doesNotMatch(mealSource,/function qSave\(|function tableReviewedMigration_\(/);
 }
 assert.throws(()=>packageFood(generated,path.join(temp,'invalid-food'),'other'),/Invalid food-service profile/);
 assert.equal(quizReceipt.codeSha256,crypto.createHash('sha256').update(quizSource).digest('hex'));
 fs.appendFileSync(path.join(generated,'Code.gs'),'\nconst incompatible=1_000;');assert.throws(()=>packageFeed(generated,target),/unsupported Apps Script syntax/);
 assert.equal(fs.readFileSync(path.join(target,'Code.gs'),'utf8'),source,'Reject syntax before replacing the usable package');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
console.log('Combined feed upgrade package passed syntax, complete handlers, digest and preservation of owner setup/baselines.');
