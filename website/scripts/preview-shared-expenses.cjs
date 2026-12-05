// Synthetic review using the shipped application, ledger and stylesheet.
const fs=require('node:fs'),path=require('node:path');
const {snapshot}=require('../tests/fixtures/site.cjs');
const {importTrip,renderPages}=require('./import-website-data.cjs');
function preview(){
 const source=snapshot(),trips=Object.fromEntries(['example','sample'].map(key=>[key,importTrip(source[key],key)]));
 const people=['Alex','Blair','Casey','Devon','Ellis','Frankie'].map((name,i)=>({id:'person-'+i,name:[name,['艾力','柏尔','凯西','德文','艾利','小芳'][i]]}));
 for(const trip of Object.values(trips)){trip.sections.overview.participants=people;trip.sections.overview.sharedExpenses={currency:'SGD'};}
 const registry=source.registry.slice(1).map(([key,code,name,nameZh,flag,timezone])=>({key,code,name,nameZh,flag,timezone,href:key==='example'?'/':'/sample/'}));
 const data={registry,trips,pastTrips:[],updated:new Date().toISOString(),snapshotVersion:'synthetic-expense-review'};
 const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8');
 return [...renderPages(data,template).values()][0].replace('init();\n</script>','init();\nexpenses();\n</script>');
}
if(require.main===module){const output=path.resolve(process.argv[2]||'/private/tmp/emilie-expenses-preview/index.html');if(!output.startsWith('/private/')&&!output.includes('/.private/'))throw Error('Keep previews in private storage');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,preview());console.log(output);}
module.exports={preview};
