const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {buildFamily}=require('../shared-expenses/build-family.cjs');
const target=fs.mkdtempSync(path.join(os.tmpdir(),'expense-family-package-'));
try{
 buildFamily(target);
 assert.deepEqual(fs.readdirSync(target).sort(),['Code.gs','FamilyExpenses.gs','Helpers.gs','Ledger.gs','SheetStorage.gs','appsscript.json']);
 const manifest=JSON.parse(fs.readFileSync(path.join(target,'appsscript.json')));
 assert.deepEqual(manifest.oauthScopes,['https://www.googleapis.com/auth/spreadsheets']);
 assert.deepEqual(manifest.webapp,{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'});
 const source=fs.readdirSync(target).filter(file=>file.endsWith('.gs')).map(file=>fs.readFileSync(path.join(target,file),'utf8')).join('\n');
 assert.doesNotMatch(source,/DriveApp|Session\.|getActiveUser|getEffectiveUser|HtmlService|saveExpenseLedger|importExpenseLedger|UrlFetchApp/);
 const context=vm.createContext({Intl:{NumberFormat:Intl.NumberFormat,DateTimeFormat:Intl.DateTimeFormat,supportedValuesOf:undefined}});
 vm.runInContext(source,context);
 const event={parameter:{v:'1',trip:'example'}};
 context.expenseFamilyGet_=value=>({get:value});context.expenseFamilyPost_=value=>({post:value});
 assert.equal(context.doGet(event).get,event);assert.equal(context.doPost(event).post,event);
 const state=context.ExpenseLedger.initial('example',[{id:'alex',name:['Alex','Alex']}]);
 assert.equal(state.tripId,'example');assert.equal(context.expenseTextSize_('界'),3);
 assert.throws(()=>context.expenseObject_({untrusted:true},[]),/access/);
 console.log('Family expense package: anonymous Sheets-only manifest, exact dispatch and generated engine/helpers passed.');
}finally{fs.rmSync(target,{recursive:true,force:true});}
