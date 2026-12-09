// One-file upgrade for an existing feed. No setup, source data or saved state.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {check}=require('../scripts/apps-script-syntax.cjs');
function packageFeed(generated,directory,{migrationReview}={}){
 const files=['Validators.gs','BookingAuthority.gs','RegistryAuthority.gs','RegistryRouteAuthority.gs','TableSources.gs','Code.gs','SiteCatalog.gs','PublicDrafts.gs','Registration.gs','SourceMigration.gs','ScheduleTransitions.gs'];
 let source=files.map(file=>fs.readFileSync(path.join(generated,file),'utf8')).join('\n\n');
 if(migrationReview){
  const review=require('../scripts/entity-table-feed.cjs').validateMigrationReview(migrationReview);
  source+='\n\n// Owner-installed exact source revision; contains no trip content.\nfunction tableInstalledMigration_(trip){const review='+JSON.stringify(review).replace(/</g,'\\u003c')+';return trip===review.trip?review:null;}\n';
 }
 const stamped=require('../scripts/service-deployment.cjs').stamp(source,'feed');source=stamped.source;
 check(source,'Combined entity feed');
 const manifest=JSON.parse(fs.readFileSync(path.join(generated,'appsscript.json'),'utf8'));
 if(!manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets.readonly')||manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets'))throw Error('Unexpected feed spreadsheet permissions');
 fs.mkdirSync(directory,{recursive:true});
 fs.writeFileSync(path.join(directory,'Code.gs'),source);
 for(const file of ['appsscript.json','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,file),path.join(directory,file));
 const receipt={format:'entity-feed-upgrade-v1',codeSha256:crypto.createHash('sha256').update(source).digest('hex'),capability:'sheet-services-v1',deployment:stamped.deployment};
 fs.writeFileSync(path.join(directory,'upgrade.json'),JSON.stringify(receipt,null,2)+'\n');
 return receipt;
}
function packageQuiz(generated,directory){
 const files=['Validators.gs','RegistryAuthority.gs','TableSources.gs','EntityCatalogs.gs','Code.gs','QuizSetup.gs','ResultRegistration.gs','ScheduleTransitions.gs'];
 const stamped=require('../scripts/service-deployment.cjs').stamp(files.map(file=>fs.readFileSync(path.join(generated,'quiz',file),'utf8')).join('\n\n'),'quiz'),source=stamped.source;
 check(source,'Combined table quiz');
 fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(path.join(directory,'Code.gs'),source);
 for(const file of ['appsscript.json','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,'quiz',file),path.join(directory,file));
 const receipt={format:'entity-quiz-upgrade-v1',codeSha256:crypto.createHash('sha256').update(source).digest('hex'),deployment:stamped.deployment};
 fs.writeFileSync(path.join(directory,'upgrade.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
function packageFood(generated,directory,meal){
 if(!['lunch','dinner','food'].includes(meal))throw Error('Invalid food-service profile');
 const files=['Validators.gs','RegistryAuthority.gs','TableSources.gs','EntityCatalogs.gs','Code.gs','FoodSetup.gs','ResultRegistration.gs','ScheduleTransitions.gs'];
 const stamped=require('../scripts/service-deployment.cjs').stamp(files.map(file=>fs.readFileSync(path.join(generated,meal,file),'utf8')).join('\n\n'),meal),source=stamped.source;
 check(source,'Combined table '+meal);
 fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(path.join(directory,'Code.gs'),source);
 for(const file of ['appsscript.json','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,meal,file),path.join(directory,file));
 const receipt={format:'entity-food-upgrade-v1',meal,codeSha256:crypto.createHash('sha256').update(source).digest('hex'),deployment:stamped.deployment};
 fs.writeFileSync(path.join(directory,'upgrade.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
if(require.main===module){
 const args=process.argv.slice(2),kind=['--quiz','--lunch','--dinner','--food'].includes(args[0])?args.shift().slice(2):'feed';
 if(args.length!==2||args[0]!=='--output')throw Error('Usage: node website/table-feed/package-entities.cjs [--quiz|--lunch|--dinner|--food] --output <private-directory>');
 const generated=path.join(__dirname,'generated/entities'),target=path.resolve(args[1]);
 console.log(JSON.stringify(kind==='quiz'?packageQuiz(generated,target):kind==='feed'?packageFeed(generated,target):packageFood(generated,target,kind)));
}
module.exports={packageFeed,packageQuiz,packageFood};
