// One-file upgrade for an existing feed. No setup, source data or saved state.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {check}=require('../scripts/apps-script-syntax.cjs');
function packageFeed(generated,directory,{migrationReview}={}){
 const files=['Validators.gs','TableSources.gs','Code.gs','Registration.gs','SourceMigration.gs'];
 let source=files.map(file=>fs.readFileSync(path.join(generated,file),'utf8')).join('\n\n');
 if(migrationReview){
  const review=migrationReview,keys=['version','trip','beforeManifest','afterManifest','beforeDigest','afterDigest','approval'];
  if(Object.keys(review).sort().join()!==keys.sort().join()||review.version!==1||!/^[a-z][a-z0-9-]{0,79}$/.test(review.trip)||!['beforeManifest','afterManifest','beforeDigest','afterDigest'].every(key=>/^[a-f0-9]{64}$/.test(review[key]??''))||!review.approval||review.approval.beforeDigest!==review.beforeDigest||review.approval.afterDigest!==review.afterDigest)throw Error('Invalid explicit migration review');
  source+='\n\n// Owner-installed exact source revision; contains no trip content.\nfunction tableInstalledMigration_(trip){const review='+JSON.stringify(review).replace(/</g,'\\u003c')+';return trip===review.trip?review:null;}\n';
 }
 check(source,'Combined entity feed');
 const manifest=JSON.parse(fs.readFileSync(path.join(generated,'appsscript.json'),'utf8'));
 if(!manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets.readonly')||manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets'))throw Error('Unexpected feed spreadsheet permissions');
 fs.mkdirSync(directory,{recursive:true});
 fs.writeFileSync(path.join(directory,'Code.gs'),source);
 for(const file of ['appsscript.json','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,file),path.join(directory,file));
 const receipt={format:'entity-feed-upgrade-v1',codeSha256:crypto.createHash('sha256').update(source).digest('hex'),capability:'sheet-services-v1'};
 fs.writeFileSync(path.join(directory,'upgrade.json'),JSON.stringify(receipt,null,2)+'\n');
 return receipt;
}
function packageQuiz(generated,directory){
 const files=['Validators.gs','TableSources.gs','EntityCatalogs.gs','Code.gs','QuizSetup.gs'];
 const source=files.map(file=>fs.readFileSync(path.join(generated,'quiz',file),'utf8')).join('\n\n');
 check(source,'Combined table quiz');
 fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(path.join(directory,'Code.gs'),source);
 for(const file of ['appsscript.json','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,'quiz',file),path.join(directory,file));
 const receipt={format:'entity-quiz-upgrade-v1',codeSha256:crypto.createHash('sha256').update(source).digest('hex')};
 fs.writeFileSync(path.join(directory,'upgrade.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
if(require.main===module){
 const args=process.argv.slice(2),quiz=args[0]==='--quiz';if(quiz)args.shift();
 if(args.length!==2||args[0]!=='--output')throw Error('Usage: node website/table-feed/package-entities.cjs [--quiz] --output <private-directory>');
 console.log(JSON.stringify((quiz?packageQuiz:packageFeed)(path.join(__dirname,'generated/entities'),path.resolve(args[1]))));
}
module.exports={packageFeed,packageQuiz};
