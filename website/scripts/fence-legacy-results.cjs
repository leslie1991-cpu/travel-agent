// Pure package transformation. Upload/version/deployment remains owner-controlled.
const assert=require('node:assert/strict'),path=require('node:path');
const acorn=require(require.resolve('acorn',{paths:[path.resolve(__dirname,'../itinerary-editor')]}));
const {check}=require('./apps-script-syntax.cjs');
const marker='// D1 result authority fence v1';
function fenceLegacy(files,protocol){
 assert.ok(Array.isArray(files)&&[1,2].includes(protocol),'Expected an Apps Script package and result protocol');
 const result=JSON.parse(JSON.stringify(files)),handlers=[];
 for(const file of result){if(file.type!=='SERVER_JS')continue;check(file.source,file.name);assert.ok(!file.source.includes(marker),'Package is already fenced');const parsed=acorn.parse(file.source,{ecmaVersion:2020});for(const node of parsed.body)if(node.type==='FunctionDeclaration'&&['doGet','doPost'].includes(node.id.name))handlers.push({file,node});}
 for(const name of ['doGet','doPost'])assert.equal(handlers.filter(({node})=>node.id.name===name).length,1,'Expected one '+name+' handler');
 // Apply edits from the end of each file so earlier source positions stay valid.
 for(const {file,node}of handlers.sort((a,b)=>b.node.body.start-a.node.body.start)){
  let guard;
  if(node.id.name==='doPost')guard=marker+'\nreturn ContentService.createTextOutput(JSON.stringify({v:'+protocol+',ok:false,error:"storage_moved"})).setMimeType(ContentService.MimeType.JSON);\n';
  else{
   assert.equal(node.params.length,1,'GET handler needs one event parameter');const event=node.params[0];assert.equal(event.type,'Identifier');
   guard=marker+'\nif('+event.name+'&&'+event.name+'.parameter&&'+event.name+'.parameter.d1fence==="1"){var d1lock=LockService.getScriptLock();if(!d1lock.tryLock(10000))return ContentService.createTextOutput(JSON.stringify({v:1,ok:false,error:"busy"})).setMimeType(ContentService.MimeType.JSON);try{return ContentService.createTextOutput(JSON.stringify({v:1,ok:true,fenced:true,protocol:'+protocol+',barrierAt:new Date().toISOString()})).setMimeType(ContentService.MimeType.JSON);}finally{d1lock.releaseLock();}}\n';
   // The original identity describes the writable package, not this fenced deployment.
   guard+='if('+event.name+'&&'+event.name+'.parameter&&'+event.name+'.parameter.deployment==="1")return ContentService.createTextOutput(JSON.stringify({v:'+protocol+',ok:false,error:"storage_moved",fenced:true,protocol:'+protocol+'})).setMimeType(ContentService.MimeType.JSON);\n';
  }
  file.source=file.source.slice(0,node.body.start+1)+'\n'+guard+file.source.slice(node.body.start+1);check(file.source,file.name+' fenced');
 }
 return result;
}
module.exports={fenceLegacy};
