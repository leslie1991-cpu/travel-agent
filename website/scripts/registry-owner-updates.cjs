// Pure owner evidence only. Caller owns authentication, storage CAS and workbook
// verification. No Sheet capture/pin is invented for a blank, unrenderable draft.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const workbook=require('./new-trip-workbook.cjs'),profiles=require('./registry-users.cjs');
const MAX_OWNER_UPDATES=128,MAX_ENTRY_BYTES=65536,MAX_EXTENSION_BYTES=4*1024*1024,MAX_ARCHIVE_BYTES=32*1024*1024,MAX_PROJECTION_BYTES=4*1024*1024,MAX_TOTAL_DAYS=20000,MAX_ROWS=5000;
const intentKeys=['attempt','requestDigest','binding','spec','newUsers','workbook','templateDigest'];
const entryKeys=['kind',...intentKeys,'verifiedAt'];
const routeIntentKeys=['attempt','requestDigest','binding','trip','workbook','beforeRoute','afterRoute','review','history','actors','evidence'];
const routeKeys=['trip','sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance','quiz','dinner','lunch','reviewState'];
const routeEntryKeys=['kind',...routeIntentKeys,'verifiedAt'],MAX_ROUTE_ENTRY_BYTES=128*1024;
const financeIntentKeys=['attempt','requestDigest','binding','trip','workbook','beforeRoute','afterRoute','review','parity'];
const financeEntryKeys=['kind',...financeIntentKeys,'verifiedAt'],FINANCE_PARITY_MAX_AGE_MS=15*60000;
const boundsIntentKeys=['attempt','requestDigest','binding','trip','workbook','beforeTrip','afterTrip','utcBounds','review'];
const boundsEntryKeys=['kind',...boundsIntentKeys,'verifiedAt'];
const tripKeys=['code','name','nameZh','start','end','spreadsheet','filename','key','flag','timezone','month','recordType','status','websiteState'];
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>assert.ok(object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key)),'registry_owner_invalid');
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const identifier=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value);
const copy=value=>{const cloned=JSON.parse(JSON.stringify(value));assert.deepEqual(cloned,value,'registry_owner_lossy_json');return cloned;};
const bytes=value=>Buffer.byteLength(JSON.stringify(value),'utf8');
function intent(value){
 exact(value,intentKeys);const checked=copy(value);exact(checked.binding,['administrator','registry']);
 const email=checked.binding.administrator;
 assert.ok(typeof email==='string'&&email.length<=320&&email===email.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&id(checked.binding.registry),'registry_owner_binding');
 assert.ok(typeof checked.attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(checked.attempt)&&id(checked.workbook)&&hex(checked.templateDigest)&&hex(checked.requestDigest),'registry_owner_invalid');
 assert.ok(Array.isArray(checked.newUsers)&&checked.newUsers.length<=4&&Array.isArray(checked.spec?.participants)&&checked.spec.participants.length>=1&&checked.spec.participants.length<=12,'registry_owner_invalid');
 const users=new Set();for(const user of checked.newUsers){exact(user,['id','name','nameZh']);assert.ok(identifier(user.id)&&!users.has(user.id)&&checked.spec.participants.includes(user.id)&&[user.name,user.nameZh].every(value=>typeof value==='string'&&value.trim()&&value.length<=200),'registry_owner_user_conflict');users.add(user.id);}
 assert.equal(checked.requestDigest,digest({spec:checked.spec,newUsers:checked.newUsers,binding:checked.binding}),'registry_owner_request_digest');
 // Existing spec/date/reserved-identity validation, independent of replay clock.
 workbook.canonicalRegistryRow(checked.spec,checked.workbook,0);
 return checked;
}
function instant(value){assert.ok(typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&Date.parse(value)>=0&&new Date(value).toISOString()===value,'registry_owner_verified_at');return Date.parse(value);}
// The authenticated owner independently verifies the private review, paired
// source reads and staged states. This evidence binds that attestation without
// copying private itinerary captures into the Registry or authorizing content.
function routeIntent(value){
 exact(value,routeIntentKeys);const checked=copy(value);exact(checked.binding,['administrator','registry']);
 const email=checked.binding.administrator;
 assert.ok(typeof email==='string'&&email.length<=320&&email===email.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&id(checked.binding.registry),'registry_owner_binding');
 assert.ok(typeof checked.attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(checked.attempt)&&hex(checked.requestDigest)&&identifier(checked.trip)&&id(checked.workbook),'registry_owner_invalid');
 exact(checked.beforeRoute,routeKeys);exact(checked.afterRoute,routeKeys);
 for(const route of [checked.beforeRoute,checked.afterRoute])assert.ok(route.trip===checked.trip&&route.workbook===checked.workbook&&route.registry===checked.binding.registry&&hex(route.manifestDigest),'registry_owner_route_binding');
 assert.deepEqual({...checked.afterRoute,manifestDigest:checked.beforeRoute.manifestDigest},checked.beforeRoute,'registry_owner_route_scope');
 const feed=require('./entity-table-feed.cjs');feed.validateMigrationReview(checked.review);
 assert.equal(checked.review.trip,checked.trip,'registry_owner_route_binding');assert.equal(checked.review.afterManifest,checked.afterRoute.manifestDigest,'registry_owner_route_pin');
 assert.ok(Array.isArray(checked.history)&&Array.isArray(checked.actors),'registry_owner_history');
 if(checked.history.length===0){assert.equal(checked.actors.length,0,'registry_owner_history');assert.equal(checked.review.beforeManifest,checked.beforeRoute.manifestDigest,'registry_owner_route_pin');}
 else assert.equal(require('./entity-schedule-transitions.cjs').pin(checked.beforeRoute.manifestDigest,checked.history,checked.trip,checked.actors),checked.review.beforeManifest,'registry_owner_route_pin');
 const evidence=checked.evidence;exact(evidence,['beforeStateDigest','afterStateDigest','firstReadDigest','secondReadDigest','reviewDigest','reviewOwner','reviewFile','stagedBeforeFile','stagedAfterFile']);
 for(const key of ['beforeStateDigest','afterStateDigest','firstReadDigest','secondReadDigest','reviewDigest'])assert.ok(hex(evidence[key]),'registry_owner_route_evidence');
 for(const key of ['reviewFile','stagedBeforeFile','stagedAfterFile'])assert.ok(id(evidence[key]),'registry_owner_route_evidence');
 assert.equal(evidence.reviewOwner,email,'registry_owner_binding');assert.equal(evidence.reviewDigest,feed.reviewDigest(checked.review),'registry_owner_review_digest');
 const body=Object.fromEntries(routeIntentKeys.filter(key=>!['attempt','requestDigest'].includes(key)).map(key=>[key,checked[key]]));
 assert.equal(checked.requestDigest,digest(body),'registry_owner_request_digest');return checked;
}
// The owner verifies the actual hosted/Sheets parity and both source reads.
// This pure journal binds that reviewed evidence; hashes alone do not prove live
// parity. No transactions, ledger rows, credentials or arbitrary provider edits.
function financeIntent(value){
 exact(value,financeIntentKeys);const checked=copy(value);exact(checked.binding,['administrator','registry']);
 const email=checked.binding.administrator;
 assert.ok(typeof email==='string'&&email.length<=320&&email===email.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&id(checked.binding.registry),'registry_owner_binding');
 assert.ok(typeof checked.attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(checked.attempt)&&hex(checked.requestDigest)&&identifier(checked.trip)&&id(checked.workbook),'registry_owner_invalid');
 exact(checked.beforeRoute,routeKeys);exact(checked.afterRoute,routeKeys);
 for(const route of [checked.beforeRoute,checked.afterRoute])assert.ok(route.trip===checked.trip&&route.workbook===checked.workbook&&route.registry===checked.binding.registry&&hex(route.manifestDigest),'registry_owner_route_binding');
 exact(checked.beforeRoute.finance,['sheet','cell']);exact(checked.afterRoute.finance,['sheet','cell','provider']);
 assert.equal(checked.afterRoute.finance.provider,'prism','registry_owner_finance_scope');
 const unchanged=copy(checked.afterRoute);delete unchanged.finance.provider;
 assert.equal(JSON.stringify(unchanged),JSON.stringify(checked.beforeRoute),'registry_owner_finance_scope');
 const parity=checked.parity;exact(parity,['v','trip','workbook','provider','currency','revision','checkedAt','configDigest','headerDigest','queryDigest','firstReadDigest','secondReadDigest','sheetsAggregateDigest','prismAggregateDigest']);
 assert.ok(parity.v===1&&parity.trip===checked.trip&&parity.workbook===checked.workbook&&parity.provider==='prism'&&parity.currency==='SGD'&&Number.isSafeInteger(parity.revision)&&parity.revision>=0,'registry_owner_finance_parity');
 instant(parity.checkedAt);
 for(const key of ['configDigest','headerDigest','queryDigest','firstReadDigest','secondReadDigest','sheetsAggregateDigest','prismAggregateDigest'])assert.ok(hex(parity[key]),'registry_owner_finance_parity');
 assert.equal(parity.sheetsAggregateDigest,parity.prismAggregateDigest,'registry_owner_finance_parity');
 const review=checked.review;exact(review,['v','trip','workbook','beforeRouteDigest','afterRouteDigest','parityDigest','reviewOwner','reviewFile','approvedAt']);
 assert.ok(review.v===1&&review.trip===checked.trip&&review.workbook===checked.workbook,'registry_owner_route_binding');
 assert.equal(review.beforeRouteDigest,digest(checked.beforeRoute),'registry_owner_finance_review');assert.equal(review.afterRouteDigest,digest(checked.afterRoute),'registry_owner_finance_review');assert.equal(review.parityDigest,digest(parity),'registry_owner_finance_review');
 assert.equal(review.reviewOwner,email,'registry_owner_binding');assert.ok(id(review.reviewFile),'registry_owner_finance_review');
 const approved=instant(review.approvedAt),captured=instant(parity.checkedAt);
 assert.ok(approved>=captured-60000&&approved-captured<=FINANCE_PARITY_MAX_AGE_MS,'registry_owner_finance_freshness');
 const body=Object.fromEntries(financeIntentKeys.filter(key=>!['attempt','requestDigest'].includes(key)).map(key=>[key,checked[key]]));
 assert.equal(checked.requestDigest,digest(body),'registry_owner_request_digest');return checked;
}
function financeVerifiedAt(checked,verifiedAt){
 const when=instant(verifiedAt),captured=instant(checked.parity.checkedAt),approved=instant(checked.review.approvedAt);
 assert.ok(captured<=when+60000&&when-captured<=FINANCE_PARITY_MAX_AGE_MS&&approved<=when+60000,'registry_owner_finance_freshness');
}
// A reviewed existing-trip calendar change is a Registry journal operation,
// never a replacement archive, itinerary edit, attendance update or source pin.
// utcBounds is null for date-only evidence, or both exact derived UTC pairs.
function tripBoundsIntent(value){
 exact(value,boundsIntentKeys);const checked=copy(value);exact(checked.binding,['administrator','registry']);
 const email=checked.binding.administrator;
 assert.ok(typeof email==='string'&&email.length<=320&&email===email.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&id(checked.binding.registry),'registry_owner_binding');
 assert.ok(typeof checked.attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(checked.attempt)&&hex(checked.requestDigest)&&identifier(checked.trip)&&id(checked.workbook),'registry_owner_invalid');
 for(const record of [checked.beforeTrip,checked.afterTrip]){
  exact(record,tripKeys);
  assert.ok(record.key===checked.trip&&record.spreadsheet===checked.workbook&&record.recordType==='trip','registry_owner_bounds_binding');
  const rows=[workbook.canonicalRegistryHeaders,workbook.canonicalRegistryHeaders.map((_,i)=>record[['code','name','nameZh','start','end','status','websiteState','spreadsheet','filename','key','flag','timezone','month','recordType'][i]])];
  assert.deepEqual(workbook.validateCanonicalRegistry(rows,{now:0})[0],record,'registry_owner_bounds_record');
 }
 assert.deepEqual({...checked.afterTrip,start:checked.beforeTrip.start,end:checked.beforeTrip.end},checked.beforeTrip,'registry_owner_bounds_scope');
 assert.ok(checked.afterTrip.start!==checked.beforeTrip.start||checked.afterTrip.end!==checked.beforeTrip.end,'registry_owner_bounds_no_change');
 const derived={};
 for(const [key,record]of [['before',checked.beforeTrip],['after',checked.afterTrip]]){
  assert.ok(record.start&&record.end&&(Date.parse(record.end)-Date.parse(record.start))/86400000+1<=9999,'registry_owner_calendar_limit');
  const following=new Date(Date.parse(record.end+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  derived[key]={start:workbook.midnightUTC(record.start,record.timezone),endExclusive:workbook.midnightUTC(following,record.timezone)};
 }
 if(checked.utcBounds!==null){exact(checked.utcBounds,['before','after']);for(const pair of Object.values(checked.utcBounds))exact(pair,['start','endExclusive']);assert.deepEqual(checked.utcBounds,derived,'registry_owner_bounds_utc');}
 const review=checked.review;exact(review,['v','trip','workbook','beforeSourceDigest','beforeProjectionDigest','afterProjectionDigest','reviewOwner','reviewFile','approvedAt']);
 assert.ok(review.v===1&&review.trip===checked.trip&&review.workbook===checked.workbook,'registry_owner_bounds_binding');
 for(const key of ['beforeSourceDigest','beforeProjectionDigest','afterProjectionDigest'])assert.ok(hex(review[key]),'registry_owner_bounds_review');
 assert.equal(review.reviewOwner,email,'registry_owner_binding');assert.ok(id(review.reviewFile),'registry_owner_bounds_review');instant(review.approvedAt);
 const body=Object.fromEntries(boundsIntentKeys.filter(key=>!['attempt','requestDigest'].includes(key)).map(key=>[key,checked[key]]));
 assert.equal(checked.requestDigest,digest(body),'registry_owner_request_digest');return checked;
}
function boundsProjection(projection,checked,beforeSourceDigest){
 assert.equal(checked.review.beforeSourceDigest,beforeSourceDigest,'registry_owner_bounds_source_stale');
 assert.equal(checked.review.beforeProjectionDigest,digest(projection),'registry_owner_bounds_projection_stale');
 const index=projection.trips.findIndex(trip=>trip.key===checked.trip);assert.ok(index>=0,'registry_owner_bounds_binding');
 assert.deepEqual(projection.trips[index],checked.beforeTrip,'registry_owner_bounds_stale');
 const next=copy(projection);next.trips[index]=copy(checked.afterTrip);
 assert.equal(checked.review.afterProjectionDigest,digest(next),'registry_owner_bounds_after_digest');projectionBounds(next);return next;
}
function boundsReceipt(entry,index){return {v:1,kind:'trip-bounds',attempt:entry.attempt,requestDigest:entry.requestDigest,trip:entry.trip,workbook:entry.workbook,beforeSourceDigest:entry.review.beforeSourceDigest,beforeTripDigest:digest(entry.beforeTrip),afterTripDigest:digest(entry.afterTrip),reviewDigest:digest(entry.review),operationDigest:digest(entry),index};}
function shared(projection){return {Users:[profiles.headers.Users.slice(),...projection.users.map(u=>[u.id,u.name,u.nameZh,u.portrait])],'Profile media':[profiles.headers['Profile media'].slice(),...projection.media.map(m=>[m.id,m.url,m.alt,m.altZh,m.credit,m.sourceUrl])]};}
function literalTemplate(spec,directory){
 const prepared=workbook.prepare(spec,directory);assert.equal(prepared.provisioningTag,'blank-compact-trip-v1');assert.equal(prepared.state,'draft');assert.equal(prepared.renderable,false);
 const sheets={};for(const [name,rows]of Object.entries(prepared.sheets)){
  assert.ok(name&&name.length<=100&&!/[\[\]*?:/\\\x00-\x1f]/.test(name)&&Array.isArray(rows)&&rows.length>0&&rows.length<=5001,'registry_owner_template_limit');
  sheets[name]=rows.map(row=>{assert.ok(Array.isArray(row)&&row.length<=64&&row.every(cell=>cell===null||['string','number','boolean'].includes(typeof cell)&&(!(typeof cell==='number')||Number.isFinite(cell))),'registry_owner_template_invalid');return row.map(cell=>cell===null?'':String(cell));});
 }
 assert.ok(Object.keys(sheets).length>=1&&Object.keys(sheets).length<=30,'registry_owner_template_limit');return sheets;
}
function projectionBounds(projection){
 exact(projection,['trips','users','media','routes','memberships']);for(const rows of Object.values(projection))assert.ok(Array.isArray(rows)&&rows.length<=MAX_ROWS,'registry_owner_projection_limit');
 assert.ok(bytes(projection)<=MAX_PROJECTION_BYTES,'registry_owner_projection_limit');
}
function receipt(entry,index){return {v:1,kind:'new-trip-draft',attempt:entry.attempt,requestDigest:entry.requestDigest,trip:entry.spec.slug,workbook:entry.workbook,templateDigest:entry.templateDigest,operationDigest:digest(entry),index};}
function routeReceipt(entry,index){return {v:1,kind:'reviewed-route',attempt:entry.attempt,requestDigest:entry.requestDigest,trip:entry.trip,workbook:entry.workbook,beforeManifest:entry.beforeRoute.manifestDigest,afterManifest:entry.afterRoute.manifestDigest,reviewDigest:entry.evidence.reviewDigest,operationDigest:digest(entry),index};}
function financeReceipt(entry,index){return {v:1,kind:'finance-provider',attempt:entry.attempt,requestDigest:entry.requestDigest,trip:entry.trip,workbook:entry.workbook,beforeRouteDigest:entry.review.beforeRouteDigest,afterRouteDigest:entry.review.afterRouteDigest,parityDigest:entry.review.parityDigest,operationDigest:digest(entry),index};}
function replayOwnerUpdates(baseProjection,ownerUpdates,{baseArchive,registryId}={}){
 exact(baseArchive,['registry','participants']);assert.equal(registryId,baseArchive.registry?.metadata?.spreadsheetId,'registry_owner_binding');
 // Direct callers cannot substitute an unchecked projection for the capture.
 const verified=require('./managed-registry-source.cjs').prepareRegistrySnapshot(baseArchive);assert.deepEqual(baseProjection,verified.projection,'registry_owner_base_projection');
 exact(ownerUpdates,['v','baseDigest','entries']);assert.equal(ownerUpdates.v,1);assert.equal(ownerUpdates.baseDigest,digest(baseArchive),'registry_owner_base_digest');
 assert.ok(Array.isArray(ownerUpdates.entries)&&ownerUpdates.entries.length>=1&&ownerUpdates.entries.length<=MAX_OWNER_UPDATES&&bytes(ownerUpdates)<=MAX_EXTENSION_BYTES,'registry_owner_evidence_limit');
 const projection=copy(baseProjection),attempts=new Set();let days=0;projectionBounds(projection);
 for(const original of ownerUpdates.entries){
  if(original?.kind==='trip-bounds'){
   exact(original,boundsEntryKeys);assert.ok(bytes(original)<=MAX_ENTRY_BYTES,'registry_owner_evidence_limit');
   const checked=tripBoundsIntent(Object.fromEntries(boundsIntentKeys.map(key=>[key,original[key]])));
   assert.ok(instant(checked.review.approvedAt)<=instant(original.verifiedAt)+60000,'registry_owner_bounds_review');
   assert.equal(checked.binding.registry,registryId,'registry_owner_binding');assert.ok(!attempts.has(checked.attempt),'registry_owner_attempt_conflict');attempts.add(checked.attempt);
   const index=ownerUpdates.entries.indexOf(original),prefix=index?{...baseArchive,ownerUpdates:{...ownerUpdates,entries:ownerUpdates.entries.slice(0,index)}}:baseArchive;
   const next=boundsProjection(projection,checked,digest(prefix));projection.trips=next.trips;continue;
  }
  if(original?.kind==='reviewed-route'||original?.kind==='finance-provider'){
   const finance=original.kind==='finance-provider',keys=finance?financeIntentKeys:routeIntentKeys;
   exact(original,finance?financeEntryKeys:routeEntryKeys);assert.ok(bytes(original)<=MAX_ROUTE_ENTRY_BYTES,'registry_owner_evidence_limit');
   const checked=(finance?financeIntent:routeIntent)(Object.fromEntries(keys.map(key=>[key,original[key]])));instant(original.verifiedAt);if(finance)financeVerifiedAt(checked,original.verifiedAt);
   assert.equal(checked.binding.registry,registryId,'registry_owner_binding');assert.ok(!attempts.has(checked.attempt),'registry_owner_attempt_conflict');attempts.add(checked.attempt);
   const index=projection.routes.findIndex(route=>route.trip===checked.trip),trip=projection.trips.find(trip=>trip.key===checked.trip);
   assert.ok(index>=0&&trip&&trip.spreadsheet===checked.workbook,'registry_owner_route_binding');
   assert.deepEqual(projection.routes[index],checked.beforeRoute,'registry_owner_route_stale');
   projection.routes[index]=copy(checked.afterRoute);projectionBounds(projection);continue;
  }
  exact(original,entryKeys);assert.equal(original.kind,'new-trip-draft','registry_owner_operation');assert.ok(bytes(original)<=MAX_ENTRY_BYTES,'registry_owner_evidence_limit');
  const checked=intent(Object.fromEntries(intentKeys.map(key=>[key,original[key]]))),when=instant(original.verifiedAt);
  assert.equal(checked.binding.registry,registryId,'registry_owner_binding');assert.ok(!attempts.has(checked.attempt),'registry_owner_attempt_conflict');attempts.add(checked.attempt);
  assert.ok(!projection.trips.some(t=>t.key===checked.spec.slug||t.code===checked.spec.code||t.spreadsheet===checked.workbook),'registry_owner_trip_conflict');
  const ids=new Set(projection.users.map(user=>user.id));for(const user of checked.newUsers){assert.ok(!ids.has(user.id),'registry_owner_user_conflict');ids.add(user.id);projection.users.push({...user,portrait:''});}
  const directory=shared(projection);profiles.directory(directory);workbook.validate(checked.spec,directory);
  days+=(Date.parse(checked.spec.end)-Date.parse(checked.spec.start))/86400000+1;assert.ok(days<=MAX_TOTAL_DAYS,'registry_owner_calendar_limit');
  assert.equal(checked.templateDigest,digest(literalTemplate(checked.spec,directory)),'registry_owner_template_digest');
  const row=workbook.canonicalRegistryRow(checked.spec,checked.workbook,when),record=workbook.validateCanonicalRegistry([workbook.canonicalRegistryHeaders,row],{now:when})[0];
  projection.trips.push(record);projection.memberships.push(...checked.spec.participants.map((user,index)=>({trip:checked.spec.slug,user,order:index+1,participation:'planned'})));projectionBounds(projection);
 }
 return projection;
}
function verifiedSnapshot(snapshot){require('./managed-registry-source.cjs').verifyRegistrySnapshot(snapshot);assert.ok(bytes(snapshot.archive)<=MAX_ARCHIVE_BYTES,'registry_owner_archive_limit');return snapshot;}
function findNewTripDraft(snapshot,input){
 verifiedSnapshot(snapshot);const checked=intent(input);assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');
 const entries=snapshot.archive.ownerUpdates?.entries??[],index=entries.findIndex(entry=>entry.attempt===checked.attempt);if(index<0)return null;
 const entry=entries[index];assert.deepEqual(Object.fromEntries(intentKeys.map(key=>[key,entry[key]])),checked,'registry_owner_attempt_conflict');
 const record=snapshot.projection.trips.find(t=>t.key===checked.spec.slug),expected=workbook.validateCanonicalRegistry([workbook.canonicalRegistryHeaders,workbook.canonicalRegistryRow(checked.spec,checked.workbook,Date.parse(entry.verifiedAt))],{now:0})[0];
 assert.deepEqual(record,expected,'registry_owner_trip_conflict');
 const members=snapshot.projection.memberships.filter(m=>m.trip===checked.spec.slug);assert.deepEqual(members,checked.spec.participants.map((user,index)=>({trip:checked.spec.slug,user,order:index+1,participation:'planned'})),'registry_owner_membership_conflict');
 // The current directory must be valid; display names/portraits are not retry
 // identities. This initial evidence version supports no profile-edit operation;
 // unproven projection changes still fail the complete snapshot verifier above.
 workbook.validate(checked.spec,shared(snapshot.projection));return receipt(entry,index);
}
function appendNewTripDraft(snapshot,input,{verifiedAt}={}){
 verifiedSnapshot(snapshot);const checked=intent(input),existing=findNewTripDraft(snapshot,checked);if(existing)return {snapshot:copy(snapshot),receipt:existing,replayed:true};
 instant(verifiedAt);assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');
 const archive=copy(snapshot.archive),baseArchive={registry:archive.registry,participants:archive.participants};
 const extension=archive.ownerUpdates??{v:1,baseDigest:digest(baseArchive),entries:[]};
 extension.entries.push({kind:'new-trip-draft',...checked,verifiedAt});archive.ownerUpdates=extension;
 assert.ok(bytes(archive)<=MAX_ARCHIVE_BYTES,'registry_owner_archive_limit');
 const next=require('./managed-registry-source.cjs').prepareRegistrySnapshot(archive),entry=extension.entries.at(-1);
 return {snapshot:next,receipt:receipt(entry,extension.entries.length-1),replayed:false};
}
function findReviewedRoute(snapshot,input){
 verifiedSnapshot(snapshot);const checked=routeIntent(input);assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');
 const entries=snapshot.archive.ownerUpdates?.entries??[],index=entries.findIndex(entry=>entry.attempt===checked.attempt);if(index<0)return null;
 const entry=entries[index];assert.equal(entry.kind,'reviewed-route','registry_owner_attempt_conflict');
 assert.deepEqual(Object.fromEntries(routeIntentKeys.map(key=>[key,entry[key]])),checked,'registry_owner_attempt_conflict');
 // The full verified suffix proves the current route, including later reviews.
 // A retry acknowledges its immutable operation without restoring an old pin.
 return routeReceipt(entry,index);
}
function appendReviewedRoute(snapshot,input,{verifiedAt}={}){
 verifiedSnapshot(snapshot);const checked=routeIntent(input),existing=findReviewedRoute(snapshot,checked);if(existing)return {snapshot:copy(snapshot),receipt:existing,replayed:true};
 instant(verifiedAt);assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');
 const archive=copy(snapshot.archive),baseArchive={registry:archive.registry,participants:archive.participants},extension=archive.ownerUpdates??{v:1,baseDigest:digest(baseArchive),entries:[]};
 extension.entries.push({kind:'reviewed-route',...checked,verifiedAt});archive.ownerUpdates=extension;
 assert.ok(bytes(archive)<=MAX_ARCHIVE_BYTES,'registry_owner_archive_limit');
 const next=require('./managed-registry-source.cjs').prepareRegistrySnapshot(archive),entry=extension.entries.at(-1);
 return {snapshot:next,receipt:routeReceipt(entry,extension.entries.length-1),replayed:false};
}
function findFinanceProvider(snapshot,input){
 verifiedSnapshot(snapshot);const checked=financeIntent(input);assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');
 const entries=snapshot.archive.ownerUpdates?.entries??[],index=entries.findIndex(entry=>entry.attempt===checked.attempt);if(index<0)return null;
 const entry=entries[index];assert.equal(entry.kind,'finance-provider','registry_owner_attempt_conflict');
 assert.deepEqual(Object.fromEntries(financeIntentKeys.map(key=>[key,entry[key]])),checked,'registry_owner_attempt_conflict');
 // A verified suffix may contain later source reviews. Replay acknowledges the
 // original operation without reverting its provider, manifest or newer routes.
 return financeReceipt(entry,index);
}
function appendFinanceProvider(snapshot,input,{verifiedAt}={}){
 verifiedSnapshot(snapshot);const checked=financeIntent(input),existing=findFinanceProvider(snapshot,checked);if(existing)return {snapshot:copy(snapshot),receipt:existing,replayed:true};
 financeVerifiedAt(checked,verifiedAt);assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');
 const archive=copy(snapshot.archive),baseArchive={registry:archive.registry,participants:archive.participants},extension=archive.ownerUpdates??{v:1,baseDigest:digest(baseArchive),entries:[]};
 extension.entries.push({kind:'finance-provider',...checked,verifiedAt});archive.ownerUpdates=extension;
 assert.ok(bytes(archive)<=MAX_ARCHIVE_BYTES,'registry_owner_archive_limit');
 const next=require('./managed-registry-source.cjs').prepareRegistrySnapshot(archive),entry=extension.entries.at(-1);
 return {snapshot:next,receipt:financeReceipt(entry,extension.entries.length-1),replayed:false};
}
function findTripBounds(snapshot,input){
 verifiedSnapshot(snapshot);const checked=tripBoundsIntent(input);assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');
 const entries=snapshot.archive.ownerUpdates?.entries??[],index=entries.findIndex(entry=>entry.attempt===checked.attempt);if(index<0)return null;
 const entry=entries[index];assert.equal(entry.kind,'trip-bounds','registry_owner_attempt_conflict');
 assert.deepEqual(Object.fromEntries(boundsIntentKeys.map(key=>[key,entry[key]])),checked,'registry_owner_attempt_conflict');
 // Full replay verifies the current suffix. Retry acknowledges this operation,
 // retaining subsequent bounds, finance, routes, memberships and draft records.
 return boundsReceipt(entry,index);
}
function appendTripBounds(snapshot,input,{verifiedAt}={}){
 verifiedSnapshot(snapshot);const checked=tripBoundsIntent(input),existing=findTripBounds(snapshot,checked);if(existing)return {snapshot:copy(snapshot),receipt:existing,replayed:true};
 assert.ok(instant(checked.review.approvedAt)<=instant(verifiedAt)+60000,'registry_owner_bounds_review');
 assert.equal(checked.binding.registry,snapshot.source.registryId,'registry_owner_binding');boundsProjection(snapshot.projection,checked,snapshot.source.digest);
 const archive=copy(snapshot.archive),baseArchive={registry:archive.registry,participants:archive.participants},extension=archive.ownerUpdates??{v:1,baseDigest:digest(baseArchive),entries:[]};
 extension.entries.push({kind:'trip-bounds',...checked,verifiedAt});archive.ownerUpdates=extension;
 assert.ok(bytes(archive)<=MAX_ARCHIVE_BYTES,'registry_owner_archive_limit');
 const next=require('./managed-registry-source.cjs').prepareRegistrySnapshot(archive),entry=extension.entries.at(-1);
 return {snapshot:next,receipt:boundsReceipt(entry,extension.entries.length-1),replayed:false};
}
module.exports={appendTripBounds,findTripBounds,appendFinanceProvider,findFinanceProvider,appendNewTripDraft,findNewTripDraft,appendReviewedRoute,findReviewedRoute,replayOwnerUpdates,MAX_OWNER_UPDATES,MAX_TOTAL_DAYS,MAX_ROUTE_ENTRY_BYTES};
