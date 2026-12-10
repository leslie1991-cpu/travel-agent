// Build actual packages: the manual route writer and identity scope belong only
// to the feed owner operation, never to legacy result or family deployments.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),generated=path.join(root,'table-feed/generated/entities'),email='https://www.googleapis.com/auth/userinfo.email';
execFileSync(process.execPath,[path.join(root,'table-feed/build-entities.cjs')],{stdio:'pipe'});
const {packageFeed,packageQuiz,packageFood}=require('../table-feed/package-entities.cjs');
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-route-packages-'));
try{
 for(const kind of ['feed','quiz','dinner','lunch','food']){
  const target=path.join(scratch,kind);
  if(kind==='feed')packageFeed(generated,target);else if(kind==='quiz')packageQuiz(generated,target);else packageFood(generated,target,kind);
  const code=fs.readFileSync(path.join(target,'Code.gs'),'utf8'),manifest=JSON.parse(fs.readFileSync(path.join(target,'appsscript.json'),'utf8'));
  for(const marker of ['var RegistryRouteAuthority_=','function applyTableReviewedMigration_(','REGISTRY_ROUTE_TOKEN','function tableBookingRead_(','TABLE_BOOKING_SOURCE_READ_TOKEN'])assert.equal(code.includes(marker),kind==='feed',kind+' must isolate '+marker);
  assert.equal(manifest.oauthScopes.includes(email),kind==='feed',kind+' identity scope');
  assert.equal(manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets'),kind!=='feed',kind+' retains existing source/write scopes');
  assert.equal(code.includes('NewTripAuthority_'),false,'new-trip credential remains in its separate authenticated project');
 }
 execFileSync(process.execPath,[path.join(root,'itinerary-editor/build.cjs')],{stdio:'pipe'});
 const familyTarget=path.join(scratch,'family');
 require('../itinerary-editor/family-package.cjs').packageFamilyEditor(path.join(root,'itinerary-editor/generated'),familyTarget);
 const familyCode=fs.readFileSync(path.join(familyTarget,'Code.gs'),'utf8');
 for(const marker of ['RegistryRouteAuthority_','applyTableReviewedMigration_','REGISTRY_ROUTE_TOKEN','NewTripAuthority_'])assert.equal(familyCode.includes(marker),false,'family output excludes '+marker);
 console.log('Actual feed/result packages isolate the manual Registry route writer, owner email scope and existing spreadsheet permissions. No Google installation or activation.');
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
