// Read-only package identity checks. A matching response establishes installed
// package identity, never authorization, working saves or release readiness.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const marker='\n// Emilie service deployment probe v1\n';
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const profiles={feed:{protocols:[1],meals:[]},quiz:{protocols:[1,2],meals:[]},food:{protocols:[1,2],meals:['lunch','dinner']},lunch:{protocols:[1,2],meals:['lunch']},dinner:{protocols:[1,2],meals:['dinner']}};
function descriptor(service,artifact){
 assert.ok(Object.hasOwn(profiles,service),'Unknown deployment service');assert.match(artifact??'',/^[a-f0-9]{64}$/);
 return {v:1,ok:true,service,artifact,sourceFormat:'normalized-entity-tables-v1',...profiles[service]};
}
function probeSource(value){
 return marker+'function emilieDeploymentProbe_(event){\n'+
 ' const p=event&&event.parameter,all=event&&event.parameters;\n'+
 ' const valid=p&&Object.keys(p).length===1&&p.deployment==="1"&&(!all||Object.keys(all).length===1&&Array.isArray(all.deployment)&&all.deployment.length===1&&all.deployment[0]==="1");\n'+
 ' return ContentService.createTextOutput(JSON.stringify(valid?'+JSON.stringify(value)+':{v:1,ok:false,error:"invalid_request"})).setMimeType(ContentService.MimeType.JSON);\n}\n';
}
function stamp(source,service){
 assert.ok(!source.includes(marker),'Package already stamped');
 assert.match(source,/typeof emilieDeploymentProbe_==='function'/,'HTTP handler must explicitly support the probe');
 const deployment=descriptor(service,hash(source));return {source:source+probeSource(deployment),deployment};
}
function verify(source,deployment,service){
 const start=source.indexOf(marker);assert.ok(start>=0&&start===source.lastIndexOf(marker),'Missing or duplicate deployment identity');
 const expected=descriptor(service,hash(source.slice(0,start)));
 assert.deepEqual(deployment,expected,'Deployment receipt does not match package identity');
 assert.equal(source.slice(start),probeSource(expected),'Deployment probe differs from its package');return expected;
}
function endpoint(value){
 const u=new URL(value);assert.ok(u.protocol==='https:'&&u.hostname==='script.google.com'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(u.pathname),'Expected stable Google Apps Script /exec URL');return u;
}
async function probe(expected,url,{fetchImpl=globalThis.fetch,timeoutMs=15000}={}){
 descriptor(expected.service,expected.artifact); // Never send trip/source data.
 const target=endpoint(url);target.searchParams.set('deployment','1');
 try{
  const response=await fetchImpl(target.href,{method:'GET',signal:AbortSignal.timeout(timeoutMs),headers:{accept:'application/json'}});
  if(!response.ok)return {service:expected.service,status:'http_error',verified:false};
  // Google normally redirects to googleusercontent. HTML/login and legacy JSON
  // are failures, not evidence that the owner pasted the right deployment.
  const body=await response.text();if(body.length>16384)return {service:expected.service,status:'unexpected_response',verified:false};
  let actual;try{actual=JSON.parse(body);}catch{return {service:expected.service,status:'non_json_response',verified:false};}
  try{assert.deepEqual(actual,expected);}catch{return {service:expected.service,status:actual?.ok===false?'unsupported_probe':'package_mismatch',verified:false};}
  return {service:expected.service,status:'package_matches',verified:true};
 }catch{return {service:expected.service,status:'request_failed',verified:false};}
}
async function inspect(directory,endpoints,options){
 const fs=require('node:fs'),path=require('node:path');require('../table-feed/package-cutover.cjs').verify(directory);
 assert.equal(JSON.parse(fs.readFileSync(path.join(directory,'cutover.json'),'utf8')).format,'registry-cutover-package-v2','Deployment preflight needs a combined-food v2 bundle; old packages remain immutable');
 assert.ok(endpoints&&typeof endpoints==='object'&&!Array.isArray(endpoints)&&Object.keys(endpoints).every(key=>['feed','quiz','food'].includes(key)),'Only public service endpoints may be probed');
 // Validate all inputs before making any network request.
 for(const value of Object.values(endpoints))endpoint(value);
 const names={feed:'compact-feed',quiz:'quiz-sync',food:'food-sync'},checks=[];
 for(const[service,name]of Object.entries(names)){
  const receipt=JSON.parse(fs.readFileSync(path.join(directory,name,'upgrade.json'),'utf8'));
  if(!receipt.deployment){checks.push({service,status:'package_has_no_probe',verified:false});continue;}
  checks.push(Object.hasOwn(endpoints,service)?probe(receipt.deployment,endpoints[service],options):{service,status:'endpoint_missing',verified:false});
 }
 return {checks:await Promise.all(checks),writesPerformed:false,releaseCertified:false,remaining:['Authenticated editor identity and save/read-back','Actual service saves/read-back, offline/conflict and two-browser checks','Fresh schema/privacy/preservation and host/browser release checks']};
}
module.exports={stamp,verify,probe,inspect,endpoint,hasProbe:source=>source.includes(marker)};
if(require.main===module){
 const args=process.argv.slice(2);assert.ok(args.length===4&&args[0]==='--package'&&args[2]==='--endpoints','Usage: --package <private-bundle> --endpoints <private-public-endpoints.json>');
 const fs=require('node:fs');inspect(args[1],JSON.parse(fs.readFileSync(args[3],'utf8'))).then(result=>{console.log(JSON.stringify(result,null,2));if(result.checks.some(check=>!check.verified))process.exitCode=1;}).catch(()=>{console.error('Deployment preflight failed; no writes performed.');process.exitCode=1;});
}
