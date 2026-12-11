const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {prepareAppRelease,validateAppRelease,previousRelease,appReleaseFingerprint}=require('../scripts/prepare-app-release.cjs');
const first='a'.repeat(64),next='b'.repeat(64),release=prepareAppRelease({releaseId:first});
assert.equal(release.version,'1.0.0');assert.deepEqual(prepareAppRelease({releaseId:first,previous:release}),release,'Retry retains the identical frozen version');
assert.equal(prepareAppRelease({releaseId:next,previous:release}).version,'1.0.1');
assert.equal(prepareAppRelease({releaseId:next,previous:{...release,version:'1.8.7'},bump:'minor'}).version,'1.9.0');
assert.equal(prepareAppRelease({releaseId:next,previous:{...release,version:'1.8.7'},bump:'major'}).version,'2.0.0');
assert.equal(release.version,'1.0.0','Preparing another release never mutates the predecessor');
for(const version of ['1.0','v1.0.0','01.0.0','1.0.0-beta','9007199254740992.0.0'])assert.throws(()=>validateAppRelease({...release,version}));
assert.throws(()=>prepareAppRelease({releaseId:next,bump:'guess'}));assert.throws(()=>prepareAppRelease({releaseId:next,previous:{...release,version:'1.0.9007199254740991'}}));
const oldBuild={v:1,codeSha:'a'.repeat(40),sourceAuthority:'validated-public-mixed-trip-authorities'};assert.equal(previousRelease(oldBuild),null);assert.deepEqual(previousRelease({...oldBuild,appRelease:release}),release);assert.throws(()=>previousRelease({}));
const one=appReleaseFingerprint({data:{updated:'one'}},oldBuild.codeSha),two=appReleaseFingerprint({data:{updated:'two'}},oldBuild.codeSha);assert.notEqual(one,two,'Data-only artifact refresh also receives its own release');assert.equal(appReleaseFingerprint({data:{updated:'one'}},oldBuild.codeSha),one,'Exact artifact retries retain their fingerprint');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-release-')),file=path.join(dir,'pending.json'),cli=path.join(__dirname,'../scripts/prepare-app-release.cjs');
try{
 const run=id=>cp.spawnSync(process.execPath,[cli,'--release-id',id,'--output',file],{encoding:'utf8'});
 assert.equal(run(first).status,0);const saved=fs.readFileSync(file);assert.equal(run(first).status,0);assert.deepEqual(fs.readFileSync(file),saved);assert.notEqual(run(next).status,0);assert.deepEqual(fs.readFileSync(file),saved,'Conflicting pending artifact cannot overwrite the frozen plan');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
const env={...process.env};delete env.EMILIE_APP_RELEASE_FILE;delete env.EMILIE_APP_RELEASE_PREVIOUS_FILE;delete env.EMILIE_APP_RELEASE_BUMP;delete env.EMILIE_FEED_ENDPOINT;
const unprepared=cp.spawnSync(process.execPath,[path.join(__dirname,'../scripts/build-cloudflare.cjs')],{encoding:'utf8',env});assert.notEqual(unprepared.status,0);assert.ok(unprepared.stdout.includes('checking app release preparation'),'Native production CLI blocks before any source fetch when release preparation is missing');
console.log('ATLAS X.Y.Z release preparation passed: first1.0.0, patch default, explicit minor/major, exact retry reuse, source-refresh identities, strict predecessor/overflow checks and immutable pending plan. No deployment.');
