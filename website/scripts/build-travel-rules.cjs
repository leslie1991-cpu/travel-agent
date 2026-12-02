// Derived instruction package. GitHub files remain authoritative; no plugin mutation.
const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const files=['AGENTS.md','GPT_Instructions.txt','Travel_Spreadsheet_Operating_Rules.md','website/STYLE-GUIDE.md','docs/travel-rules-sync.md'];
const hash=value=>createHash('sha256').update(value).digest('hex');
function build(root,revision){
 assert.match(revision,/^[a-f0-9]{40}$/,'Exact reviewed Git commit required');
 const entries=files.map(file=>{const text=execFileSync('git',['show',revision+':'+file],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});return {file,text,sha256:hash(text),bytes:Buffer.byteLength(text)};});
 const manifest={v:1,repository:'leslie1991-cpu/travel-agent',revision,files:entries.map(({text,...entry})=>entry),externalPluginSync:'pending-unverified'};
 const bundle=entries.map(entry=>'<!-- canonical: '+entry.file+'; sha256: '+entry.sha256+' -->\n'+entry.text).join('\n\n');
 return {manifest,bundle,bundleSha256:hash(bundle),bytes:Buffer.byteLength(bundle)};
}
function verify(pkg,root){
 const actual=build(root,pkg.manifest.revision);
 assert.deepEqual(pkg,actual,'Canonical instruction package drifted; rebuild from the reviewed source');
 return true;
}
module.exports={build,verify,files};
