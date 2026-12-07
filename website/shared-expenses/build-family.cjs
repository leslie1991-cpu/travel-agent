// Separate anonymous family-link service. No legacy Google identity RPCs ship.
const fs=require('node:fs'),path=require('node:path');
const {check}=require('../scripts/apps-script-syntax.cjs');
const {ledgerSource}=require('./build.cjs');
const acorn=require(require.resolve('acorn',{paths:[path.resolve(__dirname,'../itinerary-editor')]}));
function buildFamily(destination=path.join(__dirname,'generated-family')){
 const source=fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8');
 const required=['expenseDenied_','expenseObject_','expenseTextSize_'];
 const nodes=acorn.parse(source,{ecmaVersion:2020}).body.filter(node=>node.type==='FunctionDeclaration'&&required.includes(node.id.name));
 if(nodes.length!==required.length)throw Error('Expense helper source changed');
 const helpers=nodes.map(node=>source.slice(node.start,node.end)).join('\n');
 const files={
  'Ledger.gs':ledgerSource(),
  'Helpers.gs':helpers,
  'SheetStorage.gs':fs.readFileSync(path.join(__dirname,'SheetStorage.gs'),'utf8'),
  'FamilyExpenses.gs':fs.readFileSync(path.join(__dirname,'FamilyExpenses.gs'),'utf8'),
  'Code.gs':'function doGet(e){return expenseFamilyGet_(e);}\nfunction doPost(e){return expenseFamilyPost_(e);}\n',
  'appsscript.json':JSON.stringify({timeZone:'Asia/Singapore',exceptionLogging:'NONE',runtimeVersion:'V8',oauthScopes:['https://www.googleapis.com/auth/spreadsheets'],webapp:{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'}},null,2)+'\n'
 };
 for(const [name,content]of Object.entries(files))if(name.endsWith('.gs'))check(content,'Family package '+name);
 fs.mkdirSync(destination,{recursive:true});
 for(const [name,content]of Object.entries(files))fs.writeFileSync(path.join(destination,name),content);
 return destination;
}
if(require.main===module)console.log('Built family-link expense package at '+buildFamily()+'. No deployment or trip Sheet writes performed.');
module.exports={buildFamily};
