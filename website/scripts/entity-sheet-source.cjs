// Read-only routing for real-trip entity tables. No old-content fallback.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const format='normalized-entity-tables-v1';
const exact=(value,keys)=>assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()===keys.slice().sort().join(),'Unexpected entity source configuration');
const title=value=>typeof value==='string'&&value.length>0&&value.length<=100&&!/[\[\]*?:/\\\x00-\x1f]/.test(value);
const range=(name,cells)=>"'"+name.replaceAll("'","''")+"'"+(cells?"!"+cells:"");
const column=n=>{let s='';for(;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
function config(value,workbook,registry){
 exact(value,['sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance']);
 assert.equal(value.sourceFormat,format,'Unsupported trip source format');assert.equal(value.workbook,workbook,'Entity workbook differs from Registry');assert.equal(value.registry,registry,'Entity shared Registry differs');
 assert.ok(title(value.manifestSheet)&&typeof value.tablePrefix==='string'&&value.tablePrefix.length<=50&&!/[\[\]*?:/\\\x00-\x1f]/.test(value.tablePrefix),'Invalid entity table names');assert.match(value.manifestDigest,/^[a-f0-9]{64}$/,'Reviewed entity layout digest required');
 if(value.finance!==null){exact(value.finance,['sheet','cell']);assert.ok(title(value.finance.sheet)&&/^[A-Z]{1,3}[1-9]\d*$/.test(value.finance.cell),'Invalid finance binding');}
 return value;
}
function compile(packet){
 exact(packet,['sourceFormat','manifest','tables','sharedProfiles','linkedFinance',...(packet.scheduling===undefined?[]:['scheduling'])]);assert.equal(packet.sourceFormat,format,'Unsupported entity packet');
 if(packet.scheduling!==undefined)require('./entity-schedule-authority.cjs').validate(packet.scheduling,packet.manifest);
 if(!packet.manifest.finance)assert.equal(packet.linkedFinance,null,'Unexpected finance input');
 return require('./workbook-normalized-reader.cjs').compile(packet.manifest,packet.tables,{sharedProfiles:packet.sharedProfiles,...(packet.manifest.finance?{linkedFinance:packet.linkedFinance}:{})});
}
async function load(route,{getRows,getRanges,getMetadata,trip,schedulingEditors,familyEditorHistoryTrips=[]}){
 const reader=require('./workbook-normalized-reader.cjs'),manifestTable=await getRows(route.workbook,range(route.manifestSheet),'entity source layout','FORMATTED_VALUE');
 assert.ok(manifestTable.length<=1000,'Oversized entity layout');const manifest=reader.readManifest(manifestTable);assert.equal(manifest.trip,trip,'Wrong entity trip');let scheduling;
 if(digest(manifest)!==route.manifestDigest){
  const authority=require('./entity-schedule-authority.cjs');assert.ok(getMetadata&&schedulingEditors,'Entity layout differs from reviewed routing; coordinated scheduling authority is not configured');authority.editors(schedulingEditors);
  const rows=await getRows(route.workbook,range('Schedule History','A:F'),'private scheduling history','UNFORMATTED_VALUE'),records=authority.history(rows);
  scheduling=authority.packet(route.manifestDigest,manifest,records,trip,authority.actors(trip,schedulingEditors,familyEditorHistoryTrips));
  assert.ok(manifest.physical,'Structural scheduling needs a compact source');
  authority.protection(await getMetadata(route.workbook),[...Object.keys(manifest.physical.groups).map(name=>route.tablePrefix+name),route.manifestSheet,'Schedule History'],schedulingEditors);
 }
 if(manifest.finance)assert.deepEqual(route.finance,{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell},'Finance binding differs from reviewed layout');else assert.equal(route.finance,null,'Unexpected finance binding');
 const headers={Media:reader.mediaHeaders,Participants:require('./registry-users.cjs').headers.Participants};for(const family of Object.values(manifest.families))for(const[name,rows]of Object.entries(family.tables)){assert.ok(!Object.hasOwn(headers,name),'Competing table owner');headers[name]=rows[0];}
 const names=Object.keys(headers);let tables;
 if(manifest.physical){
  const compact=require('./workbook-compact.cjs'),groups=Object.keys(manifest.physical.groups),ranges=groups.map(name=>range(route.tablePrefix+name)),values=await getRanges(route.workbook,ranges,'FORMATTED_VALUE');assert.equal(values.length,groups.length,'Incomplete compact batch');tables=compact.split(manifest,Object.fromEntries(groups.map((name,i)=>[name,values[i]])));
 }else{
  tables={};for(let i=0;i<names.length;i+=25){const group=names.slice(i,i+25),ranges=group.map(name=>range(route.tablePrefix+name,'A:'+column(headers[name].length))),values=await getRanges(route.workbook,ranges,'FORMATTED_VALUE');assert.equal(values.length,group.length,'Incomplete entity batch');group.forEach((name,n)=>{assert.ok(values[n].length<=20000,'Oversized entity table');tables[name]=values[n];});}
 }
 const profiles=await getRanges(route.registry,[range('Users','A:D'),range('Profile media','A:F')],'FORMATTED_VALUE');assert.equal(profiles.length,2,'Incomplete shared profile read');
 let linkedFinance;if(route.finance){const values=await getRows(route.workbook,range(route.finance.sheet,route.finance.cell),'original finance export','FORMATTED_VALUE');assert.ok(values.length===1&&values[0].length===1&&typeof values[0][0]==='string','Invalid finance export');try{linkedFinance=JSON.parse(values[0][0]);}catch{throw Error('Malformed finance export; values were not logged');}}
 const packet={sourceFormat:format,manifest,tables,sharedProfiles:{Users:profiles[0],'Profile media':profiles[1]},linkedFinance:linkedFinance??null,...(scheduling?{scheduling}:{})};
 const compiled=reader.compile(manifest,tables,{sharedProfiles:packet.sharedProfiles,...(manifest.finance?{linkedFinance}:{} )});
 assert.equal(compiled.legacyRowsRead,false);
 if(scheduling){
  const latest=require('./entity-schedule-authority.cjs').history(await getRows(route.workbook,range('Schedule History','A:F'),'private scheduling history','UNFORMATTED_VALUE'));
  assert.deepEqual(latest,scheduling.records,'Scheduling changed during source read');assert.deepEqual(await getRows(route.workbook,range(route.manifestSheet),'entity source layout','FORMATTED_VALUE'),manifestTable,'Layout changed during source read');
 }
 return packet;
}
module.exports={format,config,compile,load,range};
