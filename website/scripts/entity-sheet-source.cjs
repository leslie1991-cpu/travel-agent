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
 if(value.finance!==null){exact(value.finance,['sheet','cell',...(Object.hasOwn(value.finance??{},'provider')?['provider']:[])]);assert.ok(title(value.finance.sheet)&&typeof value.finance.cell==='string'&&/^[A-Z]{1,3}[1-9]\d*$/.test(value.finance.cell),'Invalid finance binding');if(Object.hasOwn(value.finance,'provider'))assert.equal(value.finance.provider,'prism','Unsupported finance provider');}
 return value;
}
function compilePhysical(packet,{storedAssetPaths}={}){
 require('./import-website-data.cjs').validateStoredAssetPaths(storedAssetPaths);
 exact(packet,['sourceFormat','manifest','tables','sharedProfiles','linkedFinance',...(packet.scheduling===undefined?[]:['scheduling']),...(packet.registryAuthority===undefined?[]:['registryAuthority'])]);assert.equal(packet.sourceFormat,format,'Unsupported entity packet');
 if(packet.scheduling!==undefined)require('./entity-schedule-authority.cjs').validate(packet.scheduling,packet.manifest);
 if(!packet.manifest.finance)assert.equal(packet.linkedFinance,null,'Unexpected finance input');
 if(packet.registryAuthority!==undefined)assert.equal(packet.scheduling?.rootManifest??digest(packet.manifest),packet.registryAuthority.route?.manifestDigest,'D1 Registry reviewed source root differs');
 const tables=authorityTables(packet);
 return require('./workbook-normalized-reader.cjs').compile(packet.manifest,tables,{storedAssetPaths,sharedProfiles:packet.sharedProfiles,...(packet.registryAuthority===undefined?{}:{registryAuthority:packet.registryAuthority}),...(packet.manifest.finance?{linkedFinance:packet.linkedFinance}:{})});
}
// Effective booking source is a read projection. Physical tables and manifests
// remain intact for preservation and future reviewed scheduling roundtrips.
function compile(packet,{includePublicFlightDetails=true,storedAssetPaths}={}){
 require('./import-website-data.cjs').validateStoredAssetPaths(storedAssetPaths);
 if(packet.bookingAuthority===undefined&&packet.bookingWorkbook===undefined)return compilePhysical(packet,{storedAssetPaths});
 assert.equal(storedAssetPaths,undefined,'Portable booking authority composition requires separate reviewed support');
 const {bookingAuthority,bookingWorkbook,...physical}=packet;
 assert.ok(bookingAuthority&&typeof bookingWorkbook==='string','Booking authority and route workbook must be paired');
 assert.equal(bookingAuthority.sourceBinding?.workbook,bookingWorkbook,'Booking source workbook differs from route');
 const a=bookingAuthority,expected={trip:packet.manifest.trip,workbook:bookingWorkbook,revision:a.revision,version:a.version,bookingDigest:a.bookingDigest,publicDigest:a.publicDigest,digest:a.digest};
 const result=require('./booking-source-authority.cjs').compose(physical,a,{expected,includePublicFlightDetails});
 return {...result.effective,physical:result.physical,bookingAuthority:result.authority};
}
// Projection only: callers retain their existing manifest authorization boundary.
function authorityTables(packet){
 let tables=packet.tables;
 if(packet.registryAuthority!==undefined){
  const authority=require('./registry-source-client.cjs').validateTripPacket(packet.registryAuthority,{trip:packet.manifest.trip});
  assert.deepEqual(packet.sharedProfiles,authority.sharedProfiles,'Trip profiles differ from D1 authority');
  // Validate the physical reference table without changing the archived audit.
  require('./workbook-normalized-reader.cjs').validateParticipantArchive(packet.manifest,tables.Participants);
 }
 return tables;
}
async function load(route,{getRows,getRanges,getMetadata,getFinance=require('./prism-finance-source.cjs').request,trip,schedulingEditors,familyEditorHistoryTrips=[],registrySource,bookingSource}){
 const acceptedBooking=bookingSource?await bookingSource.trip(trip,route.workbook):null;
 const reader=require('./workbook-normalized-reader.cjs'),manifestTable=await getRows(route.workbook,range(route.manifestSheet),'entity source layout','FORMATTED_VALUE');
 assert.ok(manifestTable.length<=1000,'Oversized entity layout');const manifest=reader.readManifest(manifestTable);assert.equal(manifest.trip,trip,'Wrong entity trip');let scheduling;
 if(digest(manifest)!==route.manifestDigest){
  const authority=require('./entity-schedule-authority.cjs');assert.ok(getMetadata&&schedulingEditors,'Entity layout differs from reviewed routing; coordinated scheduling authority is not configured');authority.editors(schedulingEditors);
  const rows=await getRows(route.workbook,range('Schedule History','A:F'),'private scheduling history','UNFORMATTED_VALUE'),records=authority.history(rows);
  scheduling=authority.packet(route.manifestDigest,manifest,records,trip,authority.actors(trip,schedulingEditors,familyEditorHistoryTrips));
  assert.ok(manifest.physical,'Structural scheduling needs a compact source');
  authority.protection(await getMetadata(route.workbook),[...Object.keys(manifest.physical.groups).map(name=>route.tablePrefix+name),route.manifestSheet,'Schedule History'],schedulingEditors);
 }
 if(manifest.finance){assert.ok(route.finance,'Missing finance binding');const {provider,...identity}=route.finance;assert.deepEqual(identity,{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell},'Finance binding differs from reviewed layout');if(Object.hasOwn(route.finance,'provider'))assert.equal(provider,'prism','Unsupported finance provider');}else assert.equal(route.finance,null,'Unexpected finance binding');
 const headers={Media:reader.mediaHeaders,Participants:require('./registry-users.cjs').headers.Participants};for(const family of Object.values(manifest.families))for(const[name,rows]of Object.entries(family.tables)){assert.ok(!Object.hasOwn(headers,name),'Competing table owner');headers[name]=rows[0];}
 const names=Object.keys(headers);let tables;
 if(manifest.physical){
  const compact=require('./workbook-compact.cjs'),groups=Object.keys(manifest.physical.groups),ranges=groups.map(name=>range(route.tablePrefix+name)),values=await getRanges(route.workbook,ranges,'FORMATTED_VALUE');assert.equal(values.length,groups.length,'Incomplete compact batch');tables=compact.split(manifest,Object.fromEntries(groups.map((name,i)=>[name,values[i]])));
 }else{
  tables={};for(let i=0;i<names.length;i+=25){const group=names.slice(i,i+25),ranges=group.map(name=>range(route.tablePrefix+name,'A:'+column(headers[name].length))),values=await getRanges(route.workbook,ranges,'FORMATTED_VALUE');assert.equal(values.length,group.length,'Incomplete entity batch');group.forEach((name,n)=>{assert.ok(values[n].length<=20000,'Oversized entity table');tables[name]=values[n];});}
 }
 let sharedProfiles;
 if(registrySource){
  assert.equal(registrySource.trip,trip,'Wrong D1 roster trip');assert.deepEqual(registrySource.route,route,'D1 roster route differs');
  require('./registry-users.cjs').join({Participants:registrySource.participants,Media:[require('./registry-users.cjs').headers['Profile media']]},registrySource.sharedProfiles);
  require('./registry-source-client.cjs').validateTripPacket(registrySource,{trip,registryId:route.registry});
  sharedProfiles=structuredClone(registrySource.sharedProfiles);
 }else{
  const profiles=await getRanges(route.registry,[range('Users','A:D'),range('Profile media','A:F')],'FORMATTED_VALUE');assert.equal(profiles.length,2,'Incomplete shared profile read');sharedProfiles={Users:profiles[0],'Profile media':profiles[1]};
 }
 let linkedFinance;if(route.finance?.provider==='prism')linkedFinance=require('./prism-finance-source.cjs').project(await getFinance(trip),trip);
 else if(route.finance){const values=await getRows(route.workbook,range(route.finance.sheet,route.finance.cell),'original finance export','FORMATTED_VALUE');assert.ok(values.length===1&&values[0].length===1&&typeof values[0][0]==='string','Invalid finance export');try{linkedFinance=JSON.parse(values[0][0]);}catch{throw Error('Malformed finance export; values were not logged');}}
 const packet={sourceFormat:format,manifest,tables,sharedProfiles,linkedFinance:linkedFinance??null,...(scheduling?{scheduling}:{}),...(registrySource?{registryAuthority:structuredClone(registrySource)}:{})};
 if(acceptedBooking){packet.bookingAuthority=acceptedBooking;packet.bookingWorkbook=route.workbook;}
 const compiled=compile(packet);
 assert.equal(compiled.legacyRowsRead,false);
 if(scheduling){
  const latest=require('./entity-schedule-authority.cjs').history(await getRows(route.workbook,range('Schedule History','A:F'),'private scheduling history','UNFORMATTED_VALUE'));
  assert.deepEqual(latest,scheduling.records,'Scheduling changed during source read');assert.deepEqual(await getRows(route.workbook,range(route.manifestSheet),'entity source layout','FORMATTED_VALUE'),manifestTable,'Layout changed during source read');
 }
 if(acceptedBooking)assert.deepEqual(await bookingSource.trip(trip,route.workbook),acceptedBooking,'Booking authority changed during source read');
 return packet;
}
module.exports={format,config,compile,compilePhysical,load,range,authorityTables};
