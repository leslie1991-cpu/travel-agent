const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const deployment=require('../scripts/service-deployment.cjs');
const endpoint='https://script.google.com/macros/s/synthetic-deployment-1234567890/exec';
async function main(){
 for(const[service,file]of [['feed','table-feed'],['quiz','quiz-sync'],['food','dinner-voting'],['lunch','dinner-voting'],['dinner','dinner-voting']]){
  const base=fs.readFileSync(path.resolve(__dirname,'../'+file+'/Code.gs'),'utf8'),stamped=deployment.stamp(base,service);
  deployment.verify(stamped.source,stamped.deployment,service);
  assert.throws(()=>deployment.verify(stamped.source+'\n',stamped.deployment,service),/differs/);
  assert.throws(()=>deployment.verify('// altered\n'+stamped.source,stamped.deployment,service),/identity/);
  assert.throws(()=>deployment.stamp(stamped.source,service),/already stamped/);
  assert.throws(()=>deployment.verify(stamped.source,{...stamped.deployment,artifact:'0'.repeat(64)},service),/identity/);
  const forbid=new Proxy({},{get(){throw Error('Probe must not access Google services');}});
  const context=vm.createContext({ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(){return this;}})},PropertiesService:forbid,SpreadsheetApp:forbid,DriveApp:forbid,LockService:forbid,Sheets:forbid,ScriptApp:forbid});
  vm.runInContext(stamped.source,context);
  const read=event=>JSON.parse(context.doGet(event).text);
  assert.deepEqual(read({parameter:{deployment:'1'}}),stamped.deployment);
  assert.deepEqual(read({parameter:{deployment:'1'},parameters:{deployment:['1']}}),stamped.deployment);
  for(const event of [{parameter:{deployment:'0'}},{parameter:{deployment:'1',trip:'unexpected'}},{parameter:{deployment:'1'},parameters:{deployment:['1','1']}},{parameter:{deployment:'1'},parameters:{deployment:['1'],other:['x']}}])assert.deepEqual(read(event),{v:1,ok:false,error:'invalid_request'});
  assert.ok(!JSON.stringify(stamped.deployment).match(/registry|workbook|player|booking|email|token|permission|enabled/i),'Probe exposes code identity only');
  let sent;
  const fetchImpl=async(url,options)=>{sent={url,options};return {ok:true,text:async()=>JSON.stringify(stamped.deployment)};};
  assert.equal((await deployment.probe(stamped.deployment,endpoint,{fetchImpl})).verified,true);
  assert.equal(sent.url,endpoint+'?deployment=1');assert.equal(sent.options.method,'GET');assert.equal(sent.options.body,undefined);
  for(const[response,status]of [[{v:1,ok:false,error:'invalid_request'},'unsupported_probe'],[{...stamped.deployment,artifact:'0'.repeat(64)},'package_mismatch'],[{...stamped.deployment,extra:'unexpected'},'package_mismatch']])assert.equal((await deployment.probe(stamped.deployment,endpoint,{fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify(response)})})).status,status);
  assert.equal((await deployment.probe(stamped.deployment,endpoint,{fetchImpl:async()=>({ok:true,text:async()=>'<html>Google sign in</html>'})})).status,'non_json_response');
  assert.equal((await deployment.probe(stamped.deployment,endpoint,{fetchImpl:async()=>({ok:true,text:async()=>'x'.repeat(17000)})})).status,'unexpected_response');
  assert.equal((await deployment.probe(stamped.deployment,endpoint,{fetchImpl:async()=>({ok:false})})).status,'http_error');
  assert.equal((await deployment.probe(stamped.deployment,endpoint,{fetchImpl:async()=>{throw Error('private network details');}})).status,'request_failed');
  for(const bad of ['http://script.google.com/macros/s/synthetic-deployment-1234567890/exec',endpoint+'?trip=unexpected',endpoint+'#fragment',endpoint.replace('script.google.com','example.org'),endpoint.replace('/exec','/dev')])await assert.rejects(()=>deployment.probe(stamped.deployment,bad,{fetchImpl:()=>assert.fail('Invalid target must not be requested')}));
 }
 console.log('Deployment identity probes passed: all five public package profiles, exact byte-bound stamps, strict/no-source/no-Google-access GETs, old or wrong deployment and login detection, stable URL validation and no write/readiness claims.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
