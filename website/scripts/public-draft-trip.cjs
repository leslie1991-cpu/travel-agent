// Explicit public opt-in for the existing blank-calendar source contract.
// This never registers result writers or treats an incomplete trip as prepared.
const assert=require('node:assert/strict');
const registry=require('./registry-sheet.cjs');
const draft=require('./draft-trip-preview.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {projectExport}=require('./export-policy.cjs');
const {validatePublic}=require('./workbook-normalized-reader.cjs');
const schema=require('./website-schema.cjs');
const sameKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()===keys.slice().sort().join();
function allowlist(allowed=[]){
 assert.ok(Array.isArray(allowed)&&allowed.length<=5000,'Invalid public draft allowlist');
 assert.ok(allowed.every(key=>typeof key==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(key)&&key!=='demo'),'Invalid public draft identity');
 assert.equal(new Set(allowed).size,allowed.length,'Duplicate public draft identity');
 return allowed.slice();
}
function timestamp(value){
 assert.ok(typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value,'Invalid public draft timestamp');
 return value;
}
function feedEndpoint(value){
 const u=new URL(value);
 assert.ok(u.protocol==='https:'&&u.hostname==='script.google.com'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(u.pathname),'Expected stable public feed endpoint');
 return u.href;
}
function catalog(rows,{allowed=[],now=Date.now()}={}){
 const selected=allowlist(allowed),records=registry.validate(rows,{now});
 return selected.map(key=>{
  const record=records.find(item=>item.key===key);
  assert.ok(record&&record.recordType==='draft'&&record.spreadsheet&&record.start&&record.end,'Public draft must be a dated registered draft');
  const {code,name,nameZh,flag,timezone}=record;
  return {key,code,name,nameZh,flag,timezone,href:'/'+key+'/'};
 });
}
function catalogEntries(rows,allowed,options={}){return catalog(rows,{...options,allowed});}
function checkData(data,trip){
 assert.ok(sameKeys(data,['days','sections','images','schedules']),'Unexpected public draft data');
 assert.ok(Array.isArray(data.days)&&data.days.length>0&&data.days.every(day=>Array.isArray(day.stops)&&day.stops.length===0),'Public draft must retain its blank calendar');
 assert.ok(!data.sections.overview.quiz&&!data.sections.overview.scheduleEditor&&!data.sections.overview.lunchVoting&&!data.sections.overview.dinnerVoting,'Public draft cannot enroll write services');
 assert.deepEqual(projectExport({trips:{[trip]:data}}).trips[trip],data,'Public draft contains non-public fields');
 validatePublic({trips:{[trip]:data}},{includePublicFlightDetails:true});
 schema.sectionKeys(data.sections,trip);schema.timelineTiming(data,trip);schema.bilingualTitles(data,trip);schema.dailyTopics(data,trip);
 schema.participantImages(data,trip,{release:true});schema.bookingRecords(data,trip,{release:true});
}
function compile(input,{endpoint,allowed=[],changedAt=input?.retrievedAt,registryAuthority}={}){
 if(registryAuthority!==undefined)require('./registry-source-client.cjs').validateDraftPacket(registryAuthority,{trip:input?.trip});
 const checkedAt=timestamp(input?.retrievedAt);
 let entries;if(registryAuthority){
  const selected=allowlist(allowed),r=registryAuthority.record;assert.ok(selected.includes(r.key),'Public draft is not explicitly enabled');
  assert.ok(r.start&&r.end,'Public draft must be a dated registered draft');
  const {key,code,name,nameZh,flag,timezone}=r;entries=[{key,code,name,nameZh,flag,timezone,href:'/'+key+'/'}];
 }else entries=catalog(input?.registry,{allowed,now:Date.parse(checkedAt)});
 const entry=entries.find(item=>item.key===input.trip);assert.ok(entry,'Public draft is not explicitly enabled');
 timestamp(changedAt);assert.ok(Date.parse(changedAt)<=Date.parse(checkedAt),'Public draft change time is after its read');
 // The existing private compiler validates every compact section and refuses
 // non-calendar content, rather than silently dropping later source additions.
 const result=draft.compile(input,{registryAuthority}),data=result.data.trips[input.trip];
 data.sections.overview.dataFeed={endpoint:feedEndpoint(endpoint)};
 data.sections.overview.flightPortraits='required';
 const formatter=new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
 for(const day of data.days){
  const parts=Object.fromEntries(formatter.formatToParts(new Date(day.date+'T12:00:00Z')).map(part=>[part.type,part.value]));
  day.label=parts.weekday+' '+parts.day+' '+parts.month;
 }
 checkData(data,input.trip);
 return {entry,data,revision:digest(data),checkedAt,changedAt};
}
function response(compiled,revision){
 assert.ok(sameKeys(compiled,['entry','data','revision','checkedAt','changedAt']),'Invalid compiled public draft');
 assert.ok(sameKeys(compiled.entry,['key','code','name','nameZh','flag','timezone','href']),'Invalid public draft entry');
 const {entry,data,checkedAt,changedAt}=compiled;
 timestamp(checkedAt);timestamp(changedAt);assert.ok(Date.parse(changedAt)<=Date.parse(checkedAt),'Invalid public draft change time');
 assert.match(compiled.revision??'',/^[a-f0-9]{64}$/);assert.equal(compiled.revision,digest(data),'Public draft digest mismatch');
 if(revision!==undefined)assert.match(revision,/^[a-f0-9]{64}$/,'Invalid public draft revision');
 checkData(data,entry.key);
 const reply={v:1,ok:true,contract:1,trip:entry.key,revision:compiled.revision,checkedAt,changedAt};
 return revision===compiled.revision?{...reply,unchanged:true}:{...reply,data};
}
module.exports={allowlist,catalog,catalogEntries,compile,response};
