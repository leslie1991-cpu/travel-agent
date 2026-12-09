// Synthetic rows only. Runtime Registry intake must not load website publishing.
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const boundary=spawnSync(process.execPath,['-e',`
 const Module=require('node:module'),load=Module._load;
 Module._load=function(id,parent,...rest){
  if(id.endsWith('import-website-data.cjs'))throw Error('Runtime loaded website publisher');
  return load.call(this,id,parent,...rest);
 };
 require('./website/scripts/registry-trips.cjs');
 require('./website/scripts/managed-registry-source.cjs');
 console.log('registry-source-boundary-ok');
`],{cwd:root,encoding:'utf8'});
assert.equal(boundary.status,0,boundary.stderr);
assert.ok(boundary.stdout.includes('registry-source-boundary-ok'));
const pure=require('../scripts/registry-legacy-rows.cjs'),importer=require('../scripts/import-website-data.cjs');
assert.equal(importer.readRegistry,pure.readRegistry,'Importer retains the exact shared parser export');
assert.equal(importer.readArchive,pure.readArchive,'Importer retains the exact shared parser export');
const headers=['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'];
const archiveHeaders=['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename'];
const rows=[headers,['example','EX','Example','示例','','Asia/Singapore','synthetic-workbook'],['','','','','','','']];
const entries=pure.readRegistry(rows);
assert.deepEqual(entries,[{key:'example',code:'EX',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Singapore',spreadsheet:'synthetic-workbook'}]);
assert.deepEqual(pure.readArchive(undefined,entries),[]);
assert.deepEqual(pure.readArchive([archiveHeaders,['older','OLD','Earlier','之前','','2020-01','older.pdf']],entries),[{key:'older',code:'OLD',name:'Earlier',nameZh:'之前',flag:'',month:'2020-01',filename:'older.pdf'}]);
for(const edit of [r=>r[0].pop(),r=>r[1][0]='assets',r=>r[1][0]='Bad Slug',r=>r[1][3]='',r=>r[1][5]='Invalid/timezone',r=>r[1][6]='bad workbook',r=>r.push([...r[1]]),r=>r.push(['another','EX','Other','其他','','UTC','second-workbook']),r=>r.push(['another','OTHER','Other','其他','','UTC','synthetic-workbook'])]){
 const invalid=structuredClone(rows);edit(invalid);assert.throws(()=>pure.readRegistry(invalid));
}
for(const record of [['example','OLD','Earlier','之前','','2020-01','old.pdf'],['older','EX','Earlier','之前','','2020-01','old.pdf'],['older','OLD','Earlier','之前','','2020-13','old.pdf'],['older','OLD','Earlier','之前','','2020-01','']])assert.throws(()=>pure.readArchive([archiveHeaders,record],entries));
assert.throws(()=>pure.readRegistry([headers]));
console.log('Pure Registry parsers: publisher-free Registry source import, shared importer exports and legacy acceptance/refusal semantics passed.');
