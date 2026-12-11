// Plan the user-facing version before freezing a production artifact. No deployment.
const assert=require('node:assert/strict'),fs=require('node:fs');
const defaults=require('../app-release.json');
const {digest}=require('./itinerary-diff.cjs');
function parts(version){
 assert.equal(typeof version,'string','Missing app release version');
 assert.match(version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,'Expected X.Y.Z app release version');
 const value=version.split('.').map(Number);assert.ok(value.every(Number.isSafeInteger),'App release version exceeds safe range');return value;
}
function validateAppRelease(value){
 assert.ok(value&&Object.keys(value).sort().join()==='app,releaseId,v,version'&&value.v===1&&value.app==='ATLAS','Invalid app release receipt');
 parts(value.version);assert.match(value.releaseId??'',/^[a-f0-9]{64}$/,'Invalid app release artifact identity');return value;
}
function appReleaseFingerprint({data,scheduleOptions={v:1,trips:{}}},codeSha){
 assert.match(codeSha??'',/^[a-f0-9]{40}$/,'Invalid release code identity');
 return digest({codeSha,publicSnapshotDigest:digest(data),scheduleOptionsDigest:digest(scheduleOptions)});
}
function prepareAppRelease({releaseId,previous=null,bump=defaults.defaultBump}){
 assert.match(releaseId??'',/^[a-f0-9]{64}$/,'Invalid app release artifact identity');
 assert.ok(['patch','minor','major'].includes(bump),'Release bump must be patch, minor or major');
 if(previous){validateAppRelease(previous);if(previous.releaseId===releaseId)return {...previous};}
 let version=defaults.version;parts(version);
 if(previous){const value=parts(previous.version),index={major:0,minor:1,patch:2}[bump];value[index]++;for(let i=index+1;i<3;i++)value[i]=0;assert.ok(value.every(Number.isSafeInteger),'App release version exceeds safe range');version=value.join('.');}
 return {v:1,app:'ATLAS',version,releaseId};
}
function previousRelease(value){
 if(value?.app==='ATLAS')return validateAppRelease(value);
 assert.ok(value?.v===1&&/^[a-f0-9]{40}$/.test(value.codeSha??'')&&['validated-public-google-feed','validated-public-mixed-trip-authorities'].includes(value.sourceAuthority),'Expected verified predecessor build-info or app release receipt');
 return value.appRelease?validateAppRelease(value.appRelease):null;
}
if(require.main===module){
 try{
  const args={};for(let i=2;i<process.argv.length;i+=2){const key=process.argv[i];assert.ok(['--release-id','--previous','--bump','--output'].includes(key)&&process.argv[i+1]&&!Object.hasOwn(args,key),'Expected unique --release-id, --previous, --bump and --output arguments');args[key]=process.argv[i+1];}
  const previous=args['--previous']?previousRelease(JSON.parse(fs.readFileSync(args['--previous'],'utf8'))):null;
  const release=prepareAppRelease({releaseId:args['--release-id'],previous,...(args['--bump']?{bump:args['--bump']}:{})}),bytes=JSON.stringify(release,null,2)+'\n';
  if(args['--output']){if(fs.existsSync(args['--output']))assert.deepEqual(JSON.parse(fs.readFileSync(args['--output'],'utf8')),release,'Pending release file differs; retain it and reconcile before retry');else fs.writeFileSync(args['--output'],bytes,{flag:'wx',mode:0o600});}
  process.stdout.write(bytes);
 }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={prepareAppRelease,validateAppRelease,previousRelease,appReleaseFingerprint};
