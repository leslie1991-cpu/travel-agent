// Public discovery only. No users, source documents, routing or state identifiers.
const assert=require('node:assert/strict');
const registry=require('./registry-trips.cjs');
const {readRegistry,readArchive}=require('./import-website-data.cjs');
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value);
function safeFilename(filename){
 assert.ok(typeof filename==='string'&&filename.length>0&&filename.length<=255&&!/[\\/\x00-\x1f\x7f]/.test(filename)&&!filename.includes('..')&&!/[:%?#]/.test(filename),'Unsafe archive filename');
}
function exact(value,keys){assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()===keys.slice().sort().join(),'Unknown catalog fields');}
function validateCatalog(reply){
 exact(reply,['v','ok','checkedAt','registry','pastTrips',...(own(reply,'drafts')?['drafts']:[])]);assert.equal(reply.v,1);assert.equal(reply.ok,true);
 assert.ok(typeof reply.checkedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(reply.checkedAt)&&Number.isFinite(Date.parse(reply.checkedAt)),'Invalid catalog read time');
 assert.ok(Array.isArray(reply.registry)&&reply.registry.length>0&&reply.registry.length<=5000&&Array.isArray(reply.pastTrips)&&reply.pastTrips.length<=5000,'Invalid catalog entries');
 const strings=(entry,keys)=>{for(const key of keys)assert.ok(typeof entry[key]==='string'&&entry[key].length<=1000&&!/[\x00-\x1f\x7f]/.test(entry[key]),'Invalid catalog metadata');};
 const drafts=own(reply,'drafts')?reply.drafts:[];
 assert.ok(Array.isArray(drafts)&&reply.registry.length+drafts.length<=5000,'Invalid draft catalog entries');
 const registryRows=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],...[...reply.registry,...drafts].map((entry,index)=>{
  exact(entry,['key','code','name','nameZh','flag','timezone','href']);strings(entry,['key','code','name','nameZh','flag','timezone','href']);
  assert.notEqual(entry.key,'demo','Demo is not public trip discovery');assert.equal(entry.href,index?'/'+entry.key+'/':'/','Invalid catalog route');
  return [entry.key,entry.code,entry.name,entry.nameZh,entry.flag,entry.timezone,'catalog-validation-'+index];
 })];
 const entries=readRegistry(registryRows);
 const archiveRows=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename'],...reply.pastTrips.map(entry=>{
  exact(entry,['key','code','name','nameZh','flag','month','filename']);strings(entry,['key','code','name','nameZh','flag','month','filename']);safeFilename(entry.filename);
  return [entry.key,entry.code,entry.name,entry.nameZh,entry.flag,entry.month,entry.filename];
 })];
 readArchive(archiveRows,entries);return reply;
}
function project({rows,configs,files,registryId,checkedAt,publicDrafts=[]}){
 assert.ok(id(registryId),'Invalid shared Registry');
 assert.ok(typeof checkedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(checkedAt)&&Number.isFinite(Date.parse(checkedAt)),'Invalid catalog read time');
 for(const value of [configs,files])assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length<=5000,'Invalid catalog registration');
 const records=registry.read(registry.canonicalRows(rows),{now:Date.parse(checkedAt)});
 const activeTrips=[];
 for(const record of records){
  if(record.recordType!=='trip'||record.key==='demo')continue;
  const configured=own(configs,record.key),initialized=own(files,record.key);
  if(!configured&&!initialized)continue;
  assert.ok(configured&&initialized,'Incomplete trip registration');
  const config=configs[record.key];
  assert.ok(config&&config.sourceFormat==='normalized-entity-tables-v1'&&config.registry===registryId&&config.workbook===record.spreadsheet&&id(files[record.key]),'Conflicting trip registration');
  const {key,code,name,nameZh,flag,timezone}=record;
  activeTrips.push({key,code,name,nameZh,flag,timezone,href:activeTrips.length?'/'+key+'/':'/'});
 }
 assert.ok(activeTrips.length,'No registered public trips');
 const pastTrips=records.filter(record=>record.recordType==='archive').map(record=>{
  const {key,code,name,nameZh,flag,month,filename}=record;
  // Filenames are display metadata, never a URL or a path into source storage.
  safeFilename(filename);
  return {key,code,name,nameZh,flag,month,filename};
 });
 assert.ok(Array.isArray(publicDrafts),'Invalid public draft allowlist');
 const drafts=publicDrafts.length?require('./public-draft-trip.cjs').catalog(rows,{allowed:publicDrafts,now:Date.parse(checkedAt)}):[];
 return validateCatalog({v:1,ok:true,checkedAt,registry:activeTrips,pastTrips,...(drafts.length?{drafts}:{})});
}
module.exports={project,validateCatalog};
