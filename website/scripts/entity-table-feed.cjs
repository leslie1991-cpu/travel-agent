// Explicit normalized-entity feed boundary. All source stays private.
const assert=require('node:assert/strict');
const legacy=require('./table-feed.cjs');
const reader=require('./workbook-normalized-reader.cjs');
const registry=require('./registry-trips.cjs');
const catalogs=require('./workbook-result-catalog.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const format='normalized-entity-tables-v1';
function describe(table,expected){
 assert.match(expected??'',/^[a-f0-9]{64}$/,'Reviewed manifest digest required');
 const manifest=reader.readManifest(table);assert.equal(digest(manifest),expected,'Source layout differs from reviewed manifest');
 const tables={Media:reader.mediaHeaders,Participants:require('./registry-users.cjs').headers.Participants};
 for(const family of Object.values(manifest.families))for(const[name,rows]of Object.entries(family.tables)){assert.ok(!Object.hasOwn(tables,name),'Competing table ownership');tables[name]=rows[0];}
 return {manifest,tables,finance:manifest.finance};
}
function inspectEnvelope(envelope){
 assert.ok(envelope&&Object.keys(envelope).every(k=>['v','sourceFormat','trip','workbook','retrievedAt','manifestDigest','manifestTable','tabs','registryTrips','sharedProfiles','linkedFinance','registryAuthority','registryRoute','scheduling','bookingAuthority'].includes(k)),'Unexpected entity source envelope');
 assert.equal(envelope.v,2);assert.equal(envelope.sourceFormat,format,'Unsupported entity source format');
 assert.match(envelope.workbook??'',/^[A-Za-z0-9_-]{20,100}$/,'Invalid source workbook');
 assert.match(envelope.retrievedAt??'',/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/);assert.ok(Number.isFinite(Date.parse(envelope.retrievedAt)),'Invalid source read time');
 const {manifest}=describe(envelope.manifestTable,envelope.manifestDigest);assert.equal(manifest.trip,envelope.trip,'Wrong entity source trip');
 if(envelope.scheduling!==undefined)require('./entity-schedule-authority.cjs').validate(envelope.scheduling,manifest);
 const record=registry.read(registry.canonicalRows(envelope.registryTrips),{now:Date.parse(envelope.retrievedAt)}).find(r=>r.key===envelope.trip);assert.ok(record&&record.recordType==='trip'&&record.spreadsheet===envelope.workbook,'Registry workbook mapping changed');
 assert.equal(envelope.registryAuthority!==undefined,envelope.registryRoute!==undefined,'D1 Registry authority and configured route must be paired');
 if(envelope.registryAuthority!==undefined){
  const authority=require('./registry-source-client.cjs').validateTripPacket(envelope.registryAuthority,{trip:envelope.trip});
  const canonical=registry.canonicalRows(envelope.registryTrips).slice(1).find(row=>row[9]===envelope.trip);
  assert.deepEqual(authority.record, {...record,status:canonical[5]},'D1 Registry record differs from canonical Registry');
  require('./entity-sheet-source.cjs').config(envelope.registryRoute,envelope.workbook,authority.route.registry);
  assert.deepEqual(authority.route,envelope.registryRoute,'D1 Registry route differs from configured route');
  assert.equal(authority.route.workbook,envelope.workbook,'D1 Registry workbook differs');
  if(envelope.scheduling!==undefined)assert.equal(authority.route.manifestDigest,envelope.scheduling.rootManifest,'D1 Registry scheduling root differs');
 }
 const tables=require('./entity-sheet-source.cjs').authorityTables({manifest,tables:envelope.tabs,sharedProfiles:envelope.sharedProfiles,...(envelope.registryAuthority===undefined?{}:{registryAuthority:envelope.registryAuthority})});
 return {manifest,tables};
}
function read(envelope,{publicFlightDetails=false,storedAssetPaths}={}){
 if(envelope?.v===1)return legacy.read(envelope,{publicFlightDetails});
 return readInspected(envelope,inspectEnvelope(envelope),publicFlightDetails,storedAssetPaths);
}
// Internal synchronous planning reuse, never an HTTP response or cached input.
// Projected authorities need the planner's separate physical compilation.
function readCompiled(envelope,{publicFlightDetails=false,storedAssetPaths}={}){
 assert.ok(envelope?.v===2&&envelope.registryAuthority===undefined&&envelope.bookingAuthority===undefined,'Physical compilation reuse requires an unprojected entity envelope');
 return readInspected(envelope,inspectEnvelope(envelope),publicFlightDetails,storedAssetPaths,true);
}
// Identity composition only: this helper performs no validation and grants no
// compiler reuse. The planner must still independently read the exact source
// and compare this digest. Projected authorities retain their separate reader.
function physicalSourceRevision(envelope,source){
 assert.ok(envelope?.v===2&&envelope.registryAuthority===undefined&&envelope.bookingAuthority===undefined,'Physical identity requires an unprojected entity envelope');
 return digest(sourceDescriptor(envelope,{source}));
}
function sourceDescriptor(envelope,result){
 const source={version:format,manifestDigest:envelope.manifestDigest,manifestTable:envelope.manifestTable,workbook:envelope.workbook,tripSource:{trips:{[envelope.trip]:result.source}},tables:envelope.tabs,registryTrips:envelope.registryTrips,sharedProfiles:envelope.sharedProfiles??null,linkedFinance:envelope.linkedFinance??null,...(envelope.registryAuthority===undefined?{}:{registryAuthority:envelope.registryAuthority,registryRoute:envelope.registryRoute}),...(envelope.scheduling===undefined?{}:{scheduling:envelope.scheduling})};
 if(envelope.bookingAuthority!==undefined){assert.ok(envelope.bookingAuthority,'Missing active booking authority');source.bookingAuthority=envelope.bookingAuthority;source.physicalSource={tripSource:{trips:{[envelope.trip]:result.physical.compiled.source}},sourceDigest:result.physical.sourceDigest,packetDigest:result.physical.packetDigest};}
 return source;
}
function readInspected(envelope,{manifest,tables},publicFlightDetails,storedAssetPaths,retainCompilation=false){
 // Ordinary feed reads also evaluate proposed structural layouts before their
 // journal is committed. Keep that established reader path; the physical-load
 // compiler independently checks the immutable Registry root on source intake.
 const result=envelope.bookingAuthority===undefined
  ?reader.compile(manifest,tables,{sharedProfiles:envelope.sharedProfiles,linkedFinance:envelope.linkedFinance,storedAssetPaths,...(envelope.registryAuthority===undefined?{}:{registryAuthority:envelope.registryAuthority})})
  :require('./entity-sheet-source.cjs').compile({sourceFormat:format,manifest,tables,sharedProfiles:envelope.sharedProfiles,linkedFinance:envelope.linkedFinance??null,...(envelope.scheduling?{scheduling:envelope.scheduling}:{}),...(envelope.registryAuthority?{registryAuthority:envelope.registryAuthority}:{}),...(envelope.bookingAuthority?{bookingAuthority:envelope.bookingAuthority,bookingWorkbook:envelope.workbook}:{})},{includePublicFlightDetails:publicFlightDetails===true,storedAssetPaths});
 reader.validatePublic(result.public,{includePublicFlightDetails:publicFlightDetails===true});
 const source=sourceDescriptor(envelope,result);
 const data=result.public.trips[envelope.trip];
 const current={trip:envelope.trip,source,data,revision:digest(data),sourceRevision:digest(source),retrievedAt:envelope.retrievedAt,publicFlightDetails:publicFlightDetails===true,report:{legacyRowsRead:false,sharedAssetProjectionChanges:result.sharedAssetProjectionChanges}};
 return retainCompilation?{current,compilation:result}:current;
}
// The itinerary comparator protects semantic records. This additional guard
// protects populated source leaves outside that inventory, including artwork
// references and original media attribution. Actual expenditure remains an
// independently changing evaluated query, so only that exact root is excluded.
function sourceLosses(before,after,path=[]){
 if(path.length===4&&path[0]==='trips'&&path[2]==='sections'&&path[3]==='finances')return [];
 const filled=value=>value!==undefined&&value!==null&&value!==''&&(!Array.isArray(value)||value.length>0)&&(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>0);
 if(!filled(before))return [];if(!filled(after))return [path.join('.')];
 if(Array.isArray(before)){
  if(!Array.isArray(after))return [path.join('.')];
  const identity=value=>value&&typeof value==='object'&&!Array.isArray(value)?typeof value.id==='string'?'id:'+value.id:typeof value.date==='string'&&typeof value.number==='string'?'flight:'+value.date+':'+value.number:typeof value.bookingCode==='string'?'booking:'+value.bookingCode:typeof value.date==='string'?'date:'+value.date:null:null;
  const keys=before.map(identity),keyed=keys.every(Boolean)&&new Set(keys).size===keys.length,newKeys=after.map(identity),unique=new Set(newKeys).size===newKeys.length;
  return before.flatMap((value,index)=>{let next=index;if(keyed&&unique)next=newKeys.indexOf(keys[index]);return sourceLosses(value,next<0?undefined:after[next],[...path,index]);});
 }
 if(before&&typeof before==='object'){
  if(!after||typeof after!=='object'||Array.isArray(after))return [path.join('.')];
  return Object.keys(before).flatMap(key=>sourceLosses(before[key],after[key],[...path,key]));
 }
 return [];
}
function preservedSource(source){
 const value=structuredClone(source.tripSource),originalMedia=new Set((source.tables.Media??[]).slice(1).map(row=>row[0]));
 // Registry-only portrait assets can be appended by the compiler. Their
 // currently selected URLs are shared-directory projection, not original trip
 // media whose attribution must survive refreshes.
 for(const trip of Object.values(value.trips))trip.images=Object.fromEntries(Object.entries(trip.images??{}).filter(([id])=>originalMedia.has(id)));
 return value;
}
// Exact JSON values only: preserve key presence/types and never equate an
// omitted field with undefined, sparse arrays, accessors or non-JSON objects.
function sameSample(a,b,depth=0){
 if(depth>100||typeof a!==typeof b)return false;
 if(a===null||b===null||typeof a!=='object')return a!==undefined&&['string','number','boolean','object'].includes(typeof a)&&Object.is(a,b)&&(typeof a!=='number'||Number.isFinite(a));
 if(Array.isArray(a)!==Array.isArray(b))return false;
 if([a,b].some(value=>Array.isArray(value)?Object.getPrototypeOf(value)!==Array.prototype:![Object.prototype,null].includes(Object.getPrototypeOf(value))))return false;
 const keys=value=>Reflect.ownKeys(value).filter(key=>depth!==0||key!=='retrievedAt'),ak=keys(a),bk=keys(b);
 if(ak.length!==bk.length||ak.some(key=>typeof key!=='string'||!Object.hasOwn(b,key)))return false;
 if(Array.isArray(a)&&[a,b].some(value=>Reflect.ownKeys(value).length!==value.length+1||Object.keys(value).length!==value.length||Object.keys(value).some(key=>!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.length)))return false;
 return ak.every(key=>{const x=Object.getOwnPropertyDescriptor(a,key),y=Object.getOwnPropertyDescriptor(b,key);return Object.hasOwn(x,'value')&&Object.hasOwn(y,'value')&&(key==='length'&&Array.isArray(a)||x.enumerable&&y.enumerable)&&sameSample(x.value,y.value,depth+1);});
}
function sameRegistryDay(first,second,started,finished){
 if(!Number.isFinite(started)||!Number.isFinite(finished)||finished<started)return false;
 const rows=registry.canonicalRows(first.registryTrips),zones=new Set(rows.slice(1).filter(row=>row.some(value=>value!==''&&value!=null)&&row[13]!=='archive').map(row=>row[11]));
 const times=[Date.parse(first.retrievedAt),Date.parse(second.retrievedAt),started,finished];
 return [...zones].every(timeZone=>{const format=new Intl.DateTimeFormat('sv-SE',{timeZone}),days=times.map(time=>format.format(new Date(time)));return days.every(day=>day===days[0]);});
}
function prepare(first,second,baseline,{now=Date.now(),publicFlightDetails=false,storedAssetPaths}={}){
 if(first?.v===1&&second?.v===1)return legacy.prepare(first,second,baseline,{now,publicFlightDetails});
 const started=Date.now(),firstInput=inspectEnvelope(first),secondInput=inspectEnvelope(second);
 assert.equal(first.trip,second.trip);for(const value of [first,second]){const age=now-Date.parse(value.retrievedAt);assert.ok(age>=-60000&&age<=15*60*1000,'Source read is stale');}
 assert.ok(Date.parse(second.retrievedAt)>Date.parse(first.retrievedAt),'Second read must be later and independent');
 const a=readInspected(first,firstInput,publicFlightDetails,storedAssetPaths);let b;
 // Both envelopes are independently validated; only their full compilation may
 // be shared when complete inputs and every Registry local day are equal.
 if(first.scheduling===undefined&&second.scheduling===undefined&&sameSample(first,second)&&sameRegistryDay(first,second,started,Date.now())){reader.validatePublic({trips:{[a.trip]:a.data}},{includePublicFlightDetails:publicFlightDetails===true});b={...a,retrievedAt:second.retrievedAt};}
 else b=readInspected(second,secondInput,publicFlightDetails,storedAssetPaths);
 assert.equal(a.trip,b.trip);for(const value of [a,b]){const age=now-Date.parse(value.retrievedAt);assert.ok(age>=-60000&&age<=15*60*1000,'Source read is stale');}
 assert.ok(Date.parse(b.retrievedAt)>Date.parse(a.retrievedAt),'Second read must be later and independent');assert.equal(a.sourceRevision,b.sourceRevision,'Source changed between reads');assert.equal(a.revision,b.revision,'Derived output changed between reads');
 assert.ok(baseline?.trip===b.trip&&baseline.source?.version===format,'Reviewed normalized full-source baseline required');validateSourceState(baseline);
 assert.equal(baseline.source.manifestDigest,b.source.manifestDigest,'Source layout change requires reviewed migration');assert.equal(baseline.source.workbook,b.source.workbook,'Source workbook changed');
 const physicalTripSource=source=>source.physicalSource?.tripSource??source.tripSource;
 if(baseline.source.physicalSource||b.source.physicalSource)assert.equal(sourceLosses(physicalTripSource(baseline.source),physicalTripSource(b.source)).length,0,'Unapproved physical source loss beneath booking authority');
 enforcePreservation(compareItineraries(baseline.source.tripSource,b.source.tripSource));
 assert.equal(sourceLosses(preservedSource(baseline.source),preservedSource(b.source)).length,0,'Unapproved normalized-source field loss; reviewed migration required');return b;
}
function validateSourceState(value){
 if(value.source?.version!==format)return legacy.validateSourceState(value);
 assert.equal(digest(value.source),value.sourceRevision,'Stored entity source digest mismatch');assert.ok(value.source.tripSource?.trips?.[value.trip],'Missing stored full-source trip');
 if(value.source.manifestTable){const manifest=reader.readManifest(value.source.manifestTable);assert.equal(digest(manifest),value.source.manifestDigest,'Stored layout differs from its reviewed pin');if(value.source.scheduling)require('./entity-schedule-authority.cjs').validate(value.source.scheduling,manifest);}
}
// Explicitly installed, digest-bound source revisions are distinct from routine
// refreshes. The owner reviews the exact comparison before installing a review;
// current source can never authorize itself or reset the previous baseline.
function validateMigrationReview(review){
 const keys=['version','trip','beforeManifest','afterManifest','beforeDigest','afterDigest','approval'];
 if(review&&Object.hasOwn(review,'flightAdditions'))keys.push('flightAdditions');
 if(review&&Object.hasOwn(review,'bookingDocumentAdditions'))keys.push('bookingDocumentAdditions');
 if(review&&Object.hasOwn(review,'mediaRemovals'))keys.push('mediaRemovals');
 assert.ok(review&&typeof review==='object'&&!Array.isArray(review)&&Object.keys(review).sort().join()===keys.sort().join(),'Invalid migration review');
 assert.equal(review.version,1);assert.match(review.trip??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid migration trip');
 for(const key of ['beforeManifest','afterManifest','beforeDigest','afterDigest'])assert.match(review[key]??'',/^[a-f0-9]{64}$/,'Invalid migration digest');
 const approval=review.approval;
 assert.ok(approval&&Object.keys(approval).sort().join()===['beforeDigest','afterDigest','approvedBy','approvedAt','changes'].sort().join(),'Invalid migration approval fields');
 assert.ok(approval.beforeDigest===review.beforeDigest&&approval.afterDigest===review.afterDigest&&typeof approval.approvedBy==='string'&&approval.approvedBy.trim()&&approval.approvedBy.length<=200&&typeof approval.approvedAt==='string'&&Number.isFinite(Date.parse(approval.approvedAt))&&Array.isArray(approval.changes)&&approval.changes.length<=2000,'Explicit migration authorization required');
 const ids=new Set();
 for(const change of approval.changes){
  assert.ok(change&&Object.keys(change).sort().join()==='id,reason'&&typeof change.id==='string'&&change.id.trim()&&change.id.length<=500&&!ids.has(change.id)&&typeof change.reason==='string'&&change.reason.trim()&&change.reason.length<=4000,'Invalid or duplicate migration decision');ids.add(change.id);
 }
 if(Object.hasOwn(review,'mediaRemovals')){
  assert.ok(Array.isArray(review.mediaRemovals)&&review.mediaRemovals.length>0&&review.mediaRemovals.length<=100,'Invalid reviewed media removals');
  const mediaIds=new Set();
  for(const removal of review.mediaRemovals){
   assert.ok(removal&&typeof removal==='object'&&!Array.isArray(removal)&&Object.keys(removal).sort().join()==='digest,id','Invalid reviewed media removal fields');
   assert.ok(typeof removal.id==='string'&&removal.id.trim()===removal.id&&removal.id.length>0&&removal.id.length<=200&&!mediaIds.has(removal.id),'Invalid or duplicate reviewed media identity');mediaIds.add(removal.id);
   assert.match(removal.digest??'',/^[a-f0-9]{64}$/,'Invalid reviewed media digest');
  }
 }
 if(Object.hasOwn(review,'flightAdditions')){
  assert.ok(Array.isArray(review.flightAdditions)&&review.flightAdditions.length>0&&review.flightAdditions.length<=100,'Invalid reviewed flight additions');
  const identities=new Set();
  for(const addition of review.flightAdditions){
   assert.ok(addition&&typeof addition==='object'&&!Array.isArray(addition)&&Object.keys(addition).sort().join()==='date,digest,number','Invalid reviewed flight addition fields');
   assert.match(addition.date??'',/^\d{4}-\d\d-\d\d$/,'Invalid reviewed flight date');
   assert.equal(new Date(addition.date+'T00:00:00Z').toISOString().slice(0,10),addition.date,'Invalid reviewed flight date');
   assert.ok(typeof addition.number==='string'&&addition.number.trim()===addition.number&&addition.number.length>0&&addition.number.length<=40,'Invalid reviewed flight number');
   assert.match(addition.digest??'',/^[a-f0-9]{64}$/,'Invalid reviewed flight digest');
   const identity=JSON.stringify([addition.date,addition.number]);assert.ok(!identities.has(identity),'Duplicate reviewed flight addition');identities.add(identity);
  }
 }
 if(Object.hasOwn(review,'bookingDocumentAdditions')){
  assert.ok(Object.hasOwn(review,'flightAdditions'),'Reviewed booking document additions require flight additions');
  assert.ok(Array.isArray(review.bookingDocumentAdditions)&&review.bookingDocumentAdditions.length>0&&review.bookingDocumentAdditions.length<=100,'Invalid reviewed booking document additions');
  const urls=new Set();
  for(const addition of review.bookingDocumentAdditions){
   assert.ok(addition&&typeof addition==='object'&&!Array.isArray(addition)&&Object.keys(addition).sort().join()==='digest,url','Invalid reviewed booking document addition fields');
   assert.ok(typeof addition.url==='string'&&addition.url.trim()===addition.url&&/^https:\/\//.test(addition.url),'Invalid reviewed booking document URL');
   let url;try{url=new URL(addition.url);}catch{}
   assert.ok(url?.protocol==='https:'&&!url.username&&!url.password,'Invalid reviewed booking document URL');
   assert.match(addition.digest??'',/^[a-f0-9]{64}$/,'Invalid reviewed booking document digest');
   assert.ok(!urls.has(addition.url),'Duplicate reviewed booking document URL');urls.add(addition.url);
  }
 }
 return review;
}
function reviewedMigration(first,second,baseline,review,{now=Date.now(),publicFlightDetails=false,storedAssetPaths}={}){
 validateMigrationReview(review);assert.equal(review.trip,baseline.trip);
 validateSourceState(baseline);
 assert.equal(baseline.source.manifestDigest,review.beforeManifest,'Migration baseline layout changed');
 assert.equal(digest(baseline.source.tripSource),review.beforeDigest,'Migration baseline content changed');
 const a=read(first,{publicFlightDetails,storedAssetPaths}),b=read(second,{publicFlightDetails,storedAssetPaths});
 assert.equal(a.trip,review.trip);assert.equal(b.trip,review.trip);
 for(const value of [a,b]){const age=now-Date.parse(value.retrievedAt);assert.ok(age>=-60000&&age<=15*60*1000,'Source read is stale');assert.equal(value.source.manifestDigest,review.afterManifest);assert.equal(value.source.workbook,baseline.source.workbook);assert.equal(digest(value.source.tripSource),review.afterDigest,'Reviewed migration content changed');}
 assert.ok(Date.parse(b.retrievedAt)>Date.parse(a.retrievedAt),'Second read must be later and independent');
 assert.equal(a.sourceRevision,b.sourceRevision,'Source changed between migration reads');assert.equal(a.revision,b.revision,'Output changed between migration reads');
 const before=baseline.source.tripSource.trips[review.trip],after=b.source.tripSource.trips[review.trip];
 // An itinerary migration cannot silently rewrite documents, receipts, passenger
 // assignments or the independently sourced expenditure query.
 assert.equal(digest(before.sections.finances),digest(after.sections.finances),'Protected booking/finance data changed');
 if(review.flightAdditions===undefined)assert.equal(digest(before.sections.bookings),digest(after.sections.bookings),'Protected booking/finance data changed');
 else{
  const {flights:previous=[],...oldBookings}=before.sections.bookings??{}, {flights:current=[],...newBookings}=after.sections.bookings??{};
  if(review.bookingDocumentAdditions===undefined)assert.equal(digest(oldBookings),digest(newBookings),'Protected nonflight booking data changed');
  else{
   const {documents:previousDocuments=[],...oldOther}=oldBookings,{documents:currentDocuments=[],...newOther}=newBookings;
   assert.equal(digest(oldOther),digest(newOther),'Protected nonflight booking data changed');
   assert.ok(Array.isArray(previousDocuments)&&Array.isArray(currentDocuments)&&currentDocuments.length===previousDocuments.length+review.bookingDocumentAdditions.length,'Reviewed booking documents must be exact appended additions');
   assert.equal(digest(previousDocuments),digest(currentDocuments.slice(0,previousDocuments.length)),'Protected existing booking document data changed');
   // The preservation comparator identifies documents by their exact URL. Keep
   // that identity without URL normalization; pin every added document field.
   const urls=new Set(previousDocuments.map(document=>document.url));
   for(const[index,addition]of review.bookingDocumentAdditions.entries()){
    const document=currentDocuments[previousDocuments.length+index];
    assert.equal(document.url,addition.url,'Reviewed booking document URL changed');
    assert.ok(!urls.has(document.url),'Reviewed booking document duplicates an existing URL');urls.add(document.url);
    assert.equal(digest(document),addition.digest,'Reviewed appended booking document content changed');
   }
  }
  assert.ok(Array.isArray(previous)&&Array.isArray(current)&&current.length===previous.length+review.flightAdditions.length,'Reviewed flights must be exact appended additions');
  assert.equal(digest(previous),digest(current.slice(0,previous.length)),'Protected existing flight data changed');
  const identities=new Set(previous.map(flight=>JSON.stringify([flight.date,flight.number])));
  for(const[index,addition]of review.flightAdditions.entries()){
   const flight=current[previous.length+index],identity=JSON.stringify([flight.date,flight.number]);
   assert.ok(!identities.has(identity),'Reviewed flight duplicates an existing identity');identities.add(identity);
   assert.equal(flight.date,addition.date,'Reviewed flight date changed');assert.equal(flight.number,addition.number,'Reviewed flight number changed');
   assert.equal(digest(flight),addition.digest,'Reviewed appended flight content changed');
  }
 }
 const mediaRemovals=new Map((review.mediaRemovals??[]).map(removal=>[removal.id,removal]));
 for(const removal of mediaRemovals.values()){
  assert.ok(Object.hasOwn(before.images??{},removal.id),'Reviewed media removal missing from baseline');
  assert.equal(digest(before.images[removal.id]),removal.digest,'Reviewed removed media content changed');
  assert.ok(!Object.hasOwn(after.images??{},removal.id),'Reviewed removed media must be absent');
 }
 for(const[id,image]of Object.entries(before.images??{}))if(!mediaRemovals.has(id))assert.equal(digest(image),digest(after.images?.[id]),'Existing media changed');
 const report=compareItineraries(baseline.source.tripSource,b.source.tripSource);
 enforcePreservation(report,review.approval);return b;
}
function response(value,trip,revision){if(value.source?.version===format)reader.validatePublic({trips:{[trip]:value.data}},{includePublicFlightDetails:value.publicFlightDetails===true});return legacy.response(value,trip,revision);}
module.exports={bookingVerify:value=>require('./booking-source-authority.cjs').verify(value),draftAllowlist:require('./public-draft-trip.cjs').allowlist,draftCatalog:require('./public-draft-trip.cjs').catalog,draftCompile:require('./public-draft-trip.cjs').compile,draftResponse:require('./public-draft-trip.cjs').response,siteCatalog:require('./site-catalog.cjs').project,resultConnections:require('./registry-service-routes.cjs').read,format,describe,read,readCompiled,physicalSourceRevision,sourceLosses,prepare,reviewedMigration,validateMigrationReview,reviewDigest:review=>digest(validateMigrationReview(review)),tripSourceDigest:value=>digest(value.source.tripSource),validateSourceState,registrationTrips:require('./entity-feed-registration.cjs').trips,registrationPlan:require('./entity-feed-registration.cjs').plan,state:legacy.state,response,catalogDescribe:catalogs.describe,catalogRead:catalogs.read,manifestDigest:table=>digest(reader.readManifest(table)),compactGroups:(manifest,names)=>require('./workbook-compact.cjs').groupsFor(manifest.physical,names),compactRead:(manifest,sheets,names)=>require('./workbook-compact.cjs').split(manifest,sheets,names),digest,scheduleRecord:value=>require('./entity-structural-transactions.cjs').validRecord(value),schedulePin:(...args)=>require('./entity-schedule-transitions.cjs').pin(...args),scheduleAccept:(...args)=>require('./entity-schedule-transitions.cjs').accept(...args)};
