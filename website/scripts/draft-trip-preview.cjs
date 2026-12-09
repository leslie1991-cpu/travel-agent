// Private, blank-calendar preview only. Never enrolls a draft in public feeds.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const registry=require('./registry-sheet.cjs');
const profiles=require('./registry-users.cjs');
const workbook=require('./new-trip-workbook.cjs');
const compact=require('./workbook-compact.cjs');
const reader=require('./workbook-normalized-reader.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {renderPages}=require('./import-website-data.cjs');
const blank=v=>v==null||v==='';
function compile(input,{registryAuthority}={}){
 assert.ok(input&&same(Object.keys(input).sort(),['trip','registry','sharedProfiles','sheets','retrievedAt'].sort()),'Unexpected draft-preview input');
 const {trip,sharedProfiles,sheets,retrievedAt}=input;
 assert.ok(typeof retrievedAt==='string'&&new Date(retrievedAt).toISOString()===retrievedAt,'Expected ISO retrieval timestamp');
 const authority=registryAuthority===undefined?undefined:require('./registry-source-client.cjs').validateDraftPacket(registryAuthority,{trip});
 if(authority)assert.deepEqual(sharedProfiles,authority.sharedProfiles,'D1 profiles differ from draft authority');
 const records=authority?workbook.validateCanonicalRegistry(input.registry,{now:retrievedAt}):registry.validate(input.registry,{now:retrievedAt});
 const record=records.find(r=>r.key===trip);assert.ok(record&&record.recordType==='draft','Private preview requires a registered draft');
 if(authority)assert.deepEqual(record,authority.record,'Draft Registry record differs from authority');
 const directory=profiles.directory(sharedProfiles);
 // The standard template owns schema, not values. All displayed names, dates,
 // participants and media below come from this current source envelope.
 const participantSheet=sheets?.Trip;
 assert.ok(Array.isArray(participantSheet),'Missing compact Trip sheet');
 const start=participantSheet.findIndex(r=>r[0]==='Section'&&r[1]==='Participants');
 assert.ok(start>=0,'Missing Participants section');
 const memberIds=[];
 for(let i=start+2;i<participantSheet.length&&participantSheet[i][0]!=='End section';i++)if(!participantSheet[i].every(blank))memberIds.push(participantSheet[i][0]);
 const prepared=workbook.prepare({slug:trip,code:record.code,name:record.name,nameZh:record.nameZh,start:record.start,end:record.end,timezone:record.timezone,flag:record.flag,participants:authority?authority.participants.slice(1).map(row=>row[0]):memberIds},sharedProfiles);
 assert.ok(same(Object.keys(sheets).sort(),Object.keys(prepared.sheets).sort()),'Unexpected or missing draft worksheets');
 const manifest={physical:prepared.physical,families:Object.fromEntries(Object.entries(reader.defaultFamilies()).map(([key,family])=>[key,{tables:Object.fromEntries(Object.entries(family.headers).filter(([name])=>Object.hasOwn(prepared.tables,name)).map(([name,header])=>[name,[header]]))}]))};
 const tables=compact.split(manifest,Object.fromEntries(Object.keys(prepared.physical.groups).map(key=>[key,sheets[key]])));
 // Do not silently drop real content when a blank preview becomes outdated.
 for(const [name,rows]of Object.entries(tables))if(!['Days','Participants'].includes(name))assert.equal(rows.length,1,'Draft content requires the full reader: '+name);
 // The native creator writes literal cells, including numeric day ordinals.
 // Accept that one documented numeric column in either evaluated Sheet form.
 const calendar=tables.Days.map((row,i)=>i?row.map((value,c)=>c===2&&typeof value==='string'&&/^[1-9]\d*$/.test(value)?Number(value):value):row);
 assert.ok(same(calendar,prepared.tables.Days),'Draft Days differ from the Registry calendar; full source preparation required');
 // Start retains the creator's original reference-only roster. It is not a
 // second directory or a way to enroll members. Validate this archive separately
 // from the current D1 display projection, including removed former members.
 if(authority){
  const summary=sheets.Start?.[3];assert.ok(Array.isArray(summary)&&summary.length===2&&summary[0]==='Participants'&&typeof summary[1]==='string','Missing draft participant archive');
  const ids=summary[1].split(', ');assert.ok(ids.length>0&&new Set(ids).size===ids.length,'Invalid draft participant archive');
  reader.validateParticipantArchive({participants:{ids}},tables.Participants);
 }
 const joined=profiles.join({Participants:authority?authority.participants:tables.Participants,Media:tables.Media},sharedProfiles);
 const participants=joined.members.map(({user})=>{
  const row=directory.users.get(user);return {id:user,name:row.slice(1,3),...(row[3]?{image:row[3]}:{})};
 });
 const images=Object.fromEntries(joined.tabs.Media.slice(1).map(([id,path,en,zh,credit,source])=>[id,{path,alt:[en,zh],credit,source}]));
 const days=calendar.slice(1).map(row=>({date:row[1],dayNumber:row[2],label:'Day '+row[2],title:record.name,titleZh:record.nameZh,summary:'Itinerary not prepared',summaryZh:'行程尚未准备',lodging:null,stops:[]}));
 const entry={key:trip,code:record.code,name:record.name,nameZh:record.nameZh,flag:record.flag,timezone:record.timezone,href:'/'+trip+'/'};
 const source={updated:retrievedAt.slice(0,10),sourceVerifiedAt:retrievedAt,registry:[entry],pastTrips:[],trips:{[trip]:{days,sections:{overview:{title:[record.name,record.nameZh],mapProvider:'google',participants},route:{},arrival:{},stays:{},bookings:{flights:[]}},images,schedules:{}}}};
 const data=projectExport(source),privacy=checkPrivacy(data);
 return {data,report:{trip,state:'draft',privatePreviewOnly:true,servicesEnabled:false,sourceVerifiedAt:retrievedAt,dayCount:days.length,participantCount:participants.length,sectionCount:Object.keys(tables).length,worksheetCount:Object.keys(sheets).length,missingPortraits:participants.filter(p=>!p.image).map(p=>p.id),privacy}};
}
function render(input,template,options){
 const result=compile(input,options),pages=renderPages(result.data,template);
 assert.equal(pages.size,1,'Draft preview must contain exactly one trip');
 // Deliberately discard the production renderer's destination paths. A caller
 // must explicitly choose its private preview destination, never pass this to
 // the production generated-file writer.
 return {...result,html:[...pages.values()][0]};
}
module.exports={compile,render};
