const fs=require('node:fs'),path=require('node:path');
const directory=path.join(__dirname,'generated');fs.mkdirSync(directory,{recursive:true});
fs.writeFileSync(path.join(directory,'Validators.gs'),require('../scripts/apps-script-bundle.cjs').bundle('table-feed','TableFeed'));
for(const file of ['Code.gs','TableSources.gs','appsscript.json'])fs.copyFileSync(path.join(__dirname,file),path.join(directory,file));
fs.copyFileSync(require.resolve('core-js-pure/LICENSE',{paths:[path.resolve(__dirname,'../itinerary-editor')]}),path.join(directory,'URL-LICENSE.txt'));
// Results services remain separate projects with their original narrow writers.
for(const [name,source]of [['quiz','quiz-sync'],['dinner','dinner-voting'],['lunch','dinner-voting'],['food','dinner-voting']]){
 const target=path.join(directory,name);fs.mkdirSync(target,{recursive:true});
 for(const file of ['Code.gs','appsscript.json'])fs.copyFileSync(path.resolve(__dirname,'../'+source,file),path.join(target,file));
 if(name==='food')fs.appendFileSync(path.join(target,'Code.gs'),'\nconst FOOD_COMBINED_SERVICE=true;\n');
 const manifest=JSON.parse(fs.readFileSync(path.join(target,'appsscript.json'),'utf8'));manifest.dependencies={enabledAdvancedServices:[{userSymbol:'Sheets',version:'v4',serviceId:'sheets'}]};fs.writeFileSync(path.join(target,'appsscript.json'),JSON.stringify(manifest,null,2)+'\n');
 for(const file of ['TableSources.gs','Validators.gs','URL-LICENSE.txt'])fs.copyFileSync(path.join(directory,file),path.join(target,file));
}
console.log('Built table-format feed and quiz and combined food adapters (with legacy single-meal profiles); no deployment or source activation.');
