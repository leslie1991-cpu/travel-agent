// Separate optional package. Does not alter the v1 demo package or deploy it.
const fs=require('node:fs'),path=require('node:path');
const directory=path.join(__dirname,'generated/entities');fs.mkdirSync(directory,{recursive:true});
fs.writeFileSync(path.join(directory,'Validators.gs'),require('../scripts/apps-script-bundle.cjs').bundle('entity-table-feed','TableFeed',{discover:true}));
for(const file of ['BookingAuthority.gs','Code.gs','SiteCatalog.gs','PublicDrafts.gs','RegistryAuthority.gs','RegistryRouteAuthority.gs','appsscript.json'])fs.copyFileSync(path.join(__dirname,file),path.join(directory,file));
fs.copyFileSync(path.join(__dirname,'EntitySources.gs'),path.join(directory,'TableSources.gs'));
fs.copyFileSync(path.join(__dirname,'EntityRegistration.gs'),path.join(directory,'Registration.gs'));
fs.copyFileSync(path.join(__dirname,'SourceMigration.gs'),path.join(directory,'SourceMigration.gs'));
fs.copyFileSync(path.join(__dirname,'ScheduleTransitions.gs'),path.join(directory,'ScheduleTransitions.gs'));
const feedManifest=JSON.parse(fs.readFileSync(path.join(directory,'appsscript.json')));
feedManifest.oauthScopes.push('https://www.googleapis.com/auth/script.scriptapp','https://www.googleapis.com/auth/userinfo.email');
fs.writeFileSync(path.join(directory,'appsscript.json'),JSON.stringify(feedManifest,null,2)+'\n');
fs.copyFileSync(require.resolve('core-js-pure/LICENSE',{paths:[path.resolve(__dirname,'../itinerary-editor')]}),path.join(directory,'URL-LICENSE.txt'));
for(const [name,source]of [['quiz','quiz-sync'],['dinner','dinner-voting'],['lunch','dinner-voting'],['food','dinner-voting']]){
 const target=path.join(directory,name);fs.mkdirSync(target,{recursive:true});fs.copyFileSync(path.join(__dirname,'RegistryAuthority.gs'),path.join(target,'RegistryAuthority.gs'));fs.copyFileSync(path.join(__dirname,'EntityCatalogs.gs'),path.join(target,'EntityCatalogs.gs'));for(const file of ['Code.gs','appsscript.json'])fs.copyFileSync(path.resolve(__dirname,'../'+source,file),path.join(target,file));
 if(name==='food')fs.appendFileSync(path.join(target,'Code.gs'),'\nconst FOOD_COMBINED_SERVICE=true;\n');
 fs.copyFileSync(path.join(__dirname,'ResultRegistration.gs'),path.join(target,'ResultRegistration.gs'));
 fs.copyFileSync(path.join(__dirname,'ScheduleTransitions.gs'),path.join(target,'ScheduleTransitions.gs'));
 if(name==='quiz')fs.copyFileSync(path.join(__dirname,'QuizSetup.gs'),path.join(target,'QuizSetup.gs'));
 else fs.copyFileSync(path.join(__dirname,'FoodSetup.gs'),path.join(target,'FoodSetup.gs'));
 const manifest=JSON.parse(fs.readFileSync(path.join(target,'appsscript.json'),'utf8'));manifest.oauthScopes.push('https://www.googleapis.com/auth/script.scriptapp');manifest.dependencies={enabledAdvancedServices:[{userSymbol:'Sheets',version:'v4',serviceId:'sheets'}]};fs.writeFileSync(path.join(target,'appsscript.json'),JSON.stringify(manifest,null,2)+'\n');for(const file of ['TableSources.gs','Validators.gs','URL-LICENSE.txt'])fs.copyFileSync(path.join(directory,file),path.join(target,file));
}
console.log('Built optional normalized entity feed and isolated result adapters. Configuration/activation and deployment remain pending.');
