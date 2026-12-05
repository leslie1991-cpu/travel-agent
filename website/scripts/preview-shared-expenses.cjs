// Synthetic review using the shipped application, ledger and stylesheet.
const fs=require('node:fs'),path=require('node:path');
const {snapshot}=require('../tests/fixtures/site.cjs');
const {importTrip,renderPages}=require('./import-website-data.cjs');
function preview({groups=false}={}){
 const source=snapshot(),trips=Object.fromEntries(['example','sample'].map(key=>[key,importTrip(source[key],key)]));
 const people=['Alex','Blair','Casey','Devon','Ellis','Frankie'].map((name,i)=>({id:'person-'+i,name:[name,['艾力','柏尔','凯西','德文','艾利','小芳'][i]]}));
 for(const trip of Object.values(trips)){trip.sections.overview.participants=people;trip.sections.overview.sharedExpenses={currency:'SGD'};}
 const registry=source.registry.slice(1).map(([key,code,name,nameZh,flag,timezone])=>({key,code,name,nameZh,flag,timezone,href:key==='example'?'/':'/sample/'}));
 const data={registry,trips,pastTrips:[],updated:new Date().toISOString(),snapshotVersion:'synthetic-expense-review'};
 const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8');
 const bootstrap=groups?`try{const api=globalThis.EmilieExpenses,key='emilie-expenses:v1:example',people=${JSON.stringify(people)},raw=localStorage.getItem(key);let state=raw?api.validate(JSON.parse(raw)):api.initial('example',people);if(!state.payments.some(p=>!p.reversed)&&state.accounts.every(a=>state.people.filter(p=>p.accountId===a.id).length<2)){for(const group of [{id:'demo-family-a',name:['Family A','家庭 A'],members:people.slice(0,4).map(p=>p.id),contactId:people[0].id},{id:'demo-couple',name:['Couple','情侣'],members:people.slice(4).map(p=>p.id),contactId:people[4].id}])state=api.apply(state,{id:crypto.randomUUID(),revision:state.revision,type:'group',payload:group});localStorage.setItem(key,JSON.stringify(state));}}catch{}\n`:'';
 return [...renderPages(data,template).values()][0].replace('init();\n</script>',()=>bootstrap+'init();\nexpenses();\n</script>');
}
if(require.main===module){const output=path.resolve(process.argv[2]||'/private/tmp/emilie-expenses-preview/index.html');if(!output.startsWith('/private/')&&!output.includes('/.private/'))throw Error('Keep previews in private storage');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,preview({groups:true}));console.log(output);}
module.exports={preview};
