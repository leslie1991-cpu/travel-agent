const fs=require('node:fs'),path=require('node:path');
const {check}=require('../scripts/apps-script-syntax.cjs');
const root=path.resolve(__dirname,'..');

function ledgerSource(){
 const engine=fs.readFileSync(path.join(root,'src/shared-expenses.js'),'utf8').replace(/\nif\(typeof module!==[\s\S]*$/,'');
 const engineBundle='// Generated from src/shared-expenses.js; do not edit.\nvar ExpenseLedger=(function(){\nconst structuredClone=value=>JSON.parse(JSON.stringify(value));\n'+engine+'\nreturn createExpenseLedger();\n})();\n';
 check(engineBundle,'Shared expense ledger');
 return engineBundle;
}
function build(destination=path.join(__dirname,'generated')){
 const engineBundle=ledgerSource();
 const rates=fs.readFileSync(path.join(root,'src/expense-rates.js'),'utf8').replace(/\nif\(typeof module!==[\s\S]*$/,'');
 const ratesBundle='// Generated from src/expense-rates.js; do not edit.\nvar ExpenseRates=(function(){\n'+rates+'\nreturn createExpenseRates();\n})();\n';
 check(ratesBundle,'Card-network expense rates');
 const ratesService=check(fs.readFileSync(path.join(__dirname,'ExpenseRates.gs'),'utf8'),'Authenticated expense rates service');
 const service=check(fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8'),'Authenticated expense service');
 const index=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
 const css=index.match(/<style>([\s\S]*?)<\/style>/)?.[1];
 if(!css||!css.includes('/* Shared expenses */')||!css.includes('/* End shared expenses */'))throw Error('Shared expense styles are unavailable');
 const ui=fs.readFileSync(path.join(root,'src/shared-expenses-ui.js'),'utf8');
 const browserEngine=fs.readFileSync(path.join(root,'src/shared-expenses.js'),'utf8');
 const browserRates=fs.readFileSync(path.join(root,'src/expense-rates.js'),'utf8');
 const script=source=>source.replace(/<\/script/gi,'<\\/script');
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shared expenses · Emilie Travel</title><style>'+css+'</style></head><body><main><header><h1>Emilie Travel</h1><div class="expense-actions"><button type="button" id="expense-language">中文</button><button type="button" id="expense-theme">Dark mode</button></div></header><div id="expense-root"></div></main><script id="expense-context" type="application/json"><?!= expenseContext ?></script><script>'+script(browserEngine)+'\n'+script(browserRates)+'\n'+script(ui)+'\n'+script(client.toString())+'\nclient();</script></body></html>';
 fs.mkdirSync(destination,{recursive:true});
 for(const [name,content]of [['Ledger.gs',engineBundle],['Rates.gs',ratesBundle],['ExpenseRates.gs',ratesService],['Code.gs',service],['SheetStorage.gs',check(fs.readFileSync(path.join(__dirname,'SheetStorage.gs'),'utf8'),'Expense Sheet storage')],['Expenses.html',html],['appsscript.json',fs.readFileSync(path.join(__dirname,'appsscript.json'),'utf8')]])fs.writeFileSync(path.join(destination,name),content);
 return destination;
}
function client(){
 const context=JSON.parse(document.getElementById('expense-context').textContent),root=document.getElementById('expense-root');
 let language='en',dark=false;
 const local=(en,zh)=>language==='en'?en:zh;
 const call=(name,...args)=>new Promise((resolve,reject)=>google.script.run.withSuccessHandler(resolve).withFailureHandler(error=>{const match=String(error&&error.message||'').match(/(?:^|\b)(access|ledger|busy|save_unknown|rate_pending|rate_quote|fx|invalid|amount|currency|description|participants|percent|exact|shares|split|group|name|date|refund|payment|stale|conflict|group_locked|group_history|limit)(?:\b|$)/);reject(Error(match?match[1]:'service'));})[name](...args));
 const controller=createExpenseUI({root,tripId:context.tripId,currency:context.currency,people:[],local,readOnly:context.role==='viewer',organizer:context.role==='organizer',adapter:{load:()=>call('getExpenseLedger',context.tripId),save:request=>call('saveExpenseLedger',context.tripId,request),rates:(currency,date,provider)=>call('getExpenseRates',context.tripId,currency,date,provider),importRates:context.role==='organizer'?quotes=>call('importExpenseRates',context.tripId,quotes):undefined}});
 document.getElementById('expense-language').addEventListener('click',()=>{language=language==='en'?'zh':'en';document.documentElement.lang=language==='en'?'en':'zh-Hans';document.getElementById('expense-language').textContent=local('中文','EN');document.getElementById('expense-theme').textContent=dark?local('Light mode','浅色模式'):local('Dark mode','深色模式');controller.refresh();});
 document.getElementById('expense-theme').addEventListener('click',()=>{dark=!dark;document.documentElement.dataset.theme=dark?'dark':'light';document.getElementById('expense-theme').textContent=dark?local('Light mode','浅色模式'):local('Dark mode','深色模式');});
}
if(require.main===module)console.log('Built authenticated shared expense package at '+build()+'. No deployment or financial writes performed.');
module.exports={build,ledgerSource};
