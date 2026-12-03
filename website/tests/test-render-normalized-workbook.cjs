const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const reader=require('../scripts/workbook-normalized-reader.cjs');
const preview=require('../scripts/render-normalized-workbook.cjs');
const {tripRows}=require('./fixtures/site.cjs');
const root=path.resolve(__dirname,'..'),privateRoot=path.join(root,'.private');fs.mkdirSync(privateRoot,{recursive:true});
const scratch=fs.mkdtempSync(path.join(privateRoot,'normalized-preview-test-'));
try{
 const rows=tripRows(0),families=reader.defaultFamilies(),stages=Object.fromEntries(Object.entries(families).filter(([name])=>name!=='quizzes').map(([name,module])=>[name,module.prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages);
 const packet={...prepared,registry:[{key:'example',code:'EX1',name:'Example trip',nameZh:'示例旅程',timezone:'Asia/Singapore',flag:'',href:'/example/',private:'must not export'}],linkedFinance:JSON.parse(rows.find(row=>row[11]==='finances')[12])};
 const source=path.join(scratch,'source.json'),output=path.join(scratch,'rendered');fs.writeFileSync(source,JSON.stringify(packet));
 const result=spawnSync(process.execPath,[path.join(root,'scripts/render-normalized-workbook.cjs'),'--source',source,'--output',output],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);
 const audit=JSON.parse(result.stdout);assert.equal(audit.legacyRowsRead,false);assert.equal(audit.tableCount,Object.keys(packet.tables).length);
 const html=fs.readFileSync(path.join(output,'example/index.html'),'utf8'),json=JSON.parse(fs.readFileSync(path.join(output,'trips.json'),'utf8'));
 assert.ok(html.includes('Example trip'));assert.equal(json.registry.length,1);assert.ok(!('private' in json.registry[0]));
 for(const secret of ['private-metadata-fare','private-metadata-payment','private-voucher.pdf','PRIVATE-RECEIPT','must not export'])assert.ok(!html.includes(secret)&&!JSON.stringify(json).includes(secret));
 assert.equal(fs.readFileSync(source,'utf8'),JSON.stringify(packet),'Source packet remains unchanged');
 const edited=structuredClone(packet);edited.tables.Plan[1][edited.tables.Plan[0].indexOf('Note')]='Changed normalized source note';preview.render(edited,{output:path.join(scratch,'edited')});assert.ok(fs.readFileSync(path.join(scratch,'edited/example/index.html'),'utf8').includes('Changed normalized source note'));
 assert.throws(()=>preview.render(packet,{output:path.join(root,'dist')}),/private/);
 assert.throws(()=>preview.render({...packet,registry:[{...packet.registry[0],href:'/../escape/'}]},{output:path.join(scratch,'unsafe')}),/Unsafe preview route/);
 const missing=structuredClone(packet);delete missing.tables.Plan;assert.throws(()=>preview.render(missing,{output:path.join(scratch,'missing')}),/Missing normalized table/);assert.ok(!fs.existsSync(path.join(scratch,'missing')),'Invalid source writes no output');
 const link=path.join(scratch,'link');fs.symlinkSync(path.join(root,'dist'),link,'dir');assert.throws(()=>preview.render(packet,{output:path.join(link,'outside')}),/symlink/);
 const bad=spawnSync(process.execPath,[path.join(root,'scripts/render-normalized-workbook.cjs'),'--source',source,'--output',scratch],{encoding:'utf8'});assert.notEqual(bad.status,0);assert.ok(!bad.stderr.includes('Example trip'));
 console.log('Normalized private preview passed: generic renderer, dynamic table edits, source immutability, public export, value-free audit, strict source/path rejection and no legacy fallback.');
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
