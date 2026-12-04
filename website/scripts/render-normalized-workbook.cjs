// Private local preview of an explicitly supplied normalized source packet.
// This command performs no network reads, source writes, deployment or fallback.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const reader=require('./workbook-normalized-reader.cjs');
const {renderPages}=require('./import-website-data.cjs');
const {digest}=require('./itinerary-diff.cjs');
const root=path.resolve(__dirname,'..'),privateRoot=path.join(root,'.private');
function privatePath(value){
 const absolute=path.resolve(value),relative=path.relative(privateRoot,absolute);
 assert.ok(relative&&!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative),'Preview paths must be below website/.private');
 let ancestor=absolute;while(!fs.existsSync(ancestor))ancestor=path.dirname(ancestor);
 const actual=fs.realpathSync(ancestor),base=fs.realpathSync(privateRoot),inside=path.relative(base,actual);
 assert.ok(!inside.startsWith('..'+path.sep)&&inside!=='..'&&!path.isAbsolute(inside),'Preview path crosses a private-directory symlink');
 return absolute;
}
function registryEntries(value,trip){
 let entries=value;
 if(Array.isArray(value?.[0])){const contract=require('./registry-trips.cjs');entries=contract.read(contract.canonicalRows(value));}
 assert.ok(Array.isArray(entries),'Missing preview Registry');
 const selected=entries.filter(entry=>entry&&entry.key===trip);assert.equal(selected.length,1,'Preview Registry must contain the selected trip exactly once');
 const record=selected[0];for(const field of ['code','name','nameZh','timezone'])assert.ok(typeof record[field]==='string'&&record[field].trim(),'Incomplete preview Registry');
 new Intl.DateTimeFormat('en',{timeZone:record.timezone});
 const href=record.href??'/'+trip+'/';assert.ok(typeof href==='string'&&/^\/(?:[a-z][a-z0-9-]*\/)*$/.test(href),'Unsafe preview route');
 return [{key:trip,code:record.code,name:record.name,nameZh:record.nameZh,flag:record.flag??'',timezone:record.timezone,href}];
}
function render(packet,{output,template=fs.readFileSync(path.join(root,'src/index.html'),'utf8')}={}){
 assert.ok(packet&&typeof packet==='object'&&!Array.isArray(packet)&&Object.keys(packet).every(key=>['manifest','tables','sharedProfiles','linkedFinance','registry','trip'].includes(key)),'Unexpected normalized preview packet');
 const destination=privatePath(output),manifest=Array.isArray(packet.manifest)?reader.readManifest(packet.manifest):packet.manifest;
 if(packet.trip!==undefined)assert.equal(packet.trip,manifest.trip,'Preview trip mismatch');
 const result=reader.compile(manifest,packet.tables,{sharedProfiles:packet.sharedProfiles,linkedFinance:packet.linkedFinance});
 const registry=registryEntries(packet.registry,manifest.trip),data={...result.public,registry};
 const files=new Map();for(const [file,html]of renderPages(data,template)){
  const relative=path.relative(path.join(root,'dist'),file);assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'Unsafe rendered preview path');files.set(path.join(destination,relative),html);
 }
 files.set(path.join(destination,'trips.json'),JSON.stringify(data)+'\n');
 // No source values, private paths, profiles, URLs or manifest are written here.
 const audit={version:1,format:manifest.format,legacyRowsRead:false,tableCount:Object.keys(packet.tables).length,sourceDigest:result.sourceDigest,publicDigest:result.publicDigest,renderDigest:digest(data),sharedAssetProjectionChangeCount:result.sharedAssetProjectionChanges.length,htmlPageCount:registry.length};
 files.set(path.join(destination,'normalized-preview-audit.json'),JSON.stringify(audit,null,2)+'\n');
 // Validate every final destination before writing anything; refuse symlink files.
 for(const file of files.keys()){privatePath(file);if(fs.existsSync(file))assert.ok(fs.lstatSync(file).isFile()&&!fs.lstatSync(file).isSymbolicLink(),'Preview target must be a regular file');}
 for(const[file,content]of files){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content,{mode:0o600});}
 return audit;
}
function main(args=process.argv.slice(2)){
 assert.equal(args.length,4,'Usage: --source <private JSON packet> --output <private directory>');const options={};for(let i=0;i<args.length;i+=2){assert.ok(['--source','--output'].includes(args[i])&&!options[args[i]],'Unexpected preview argument');options[args[i]]=args[i+1];}
 assert.ok(options['--source']&&options['--output'],'Source and output are required');const source=privatePath(options['--source']),output=privatePath(options['--output']);
 assert.ok(source!==output&&!source.startsWith(output+path.sep),'Output must not contain the source packet');
 assert.ok(fs.statSync(source).size<=50*1024*1024,'Oversized preview packet');let packet;try{packet=JSON.parse(fs.readFileSync(source,'utf8'));}catch{throw Error('Malformed preview packet; source values were not logged');}
 const audit=render(packet,{output});process.stdout.write(JSON.stringify(audit)+'\n');return audit;
}
if(require.main===module){try{main();}catch{console.error('Normalized preview failed; source values were not logged. Inspect the source packet and run schema checks.');process.exitCode=1;}}
module.exports={render,main,registryEntries};
