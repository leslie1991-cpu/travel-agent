const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const reader=require('../scripts/workbook-normalized-reader.cjs'),feed=require('../scripts/entity-table-feed.cjs'),{digest,compareItineraries}=require('../scripts/itinerary-diff.cjs'),registry=require('../scripts/registry-trips.cjs'),profiles=require('../scripts/registry-users.cjs');
const clone=value=>JSON.parse(JSON.stringify(value)),now=Date.parse('2026-12-04T01:00:00Z'),book='synthetic-migration-workbook-12345';
function envelope(rows,at){
 const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'];
 const stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(rows,'example')])),p=reader.prepare(rows,'example',stages);
 return {v:2,sourceFormat:feed.format,trip:'example',workbook:book,retrievedAt:at,manifestDigest:digest(p.manifest),manifestTable:reader.manifestTable(p.manifest),tabs:p.tables,registryTrips:[registry.headers,['EX','Example','示例','2099-01-01','2099-01-03','Upcoming','Sheet linked',book,'','example','🇯🇵','Asia/Tokyo','','trip']],sharedProfiles:{Users:[profiles.headers.Users],'Profile media':[profiles.headers['Profile media']]},linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])};
}
const rows=require('./fixtures/site.cjs').tripRows(0),before=envelope(rows,'2026-12-04T00:59:00Z');
const changed=clone(rows);changed.find((r,i)=>i&&r[0])[9]='Revised synthetic itinerary note';
const first=envelope(changed,'2026-12-04T00:59:58Z'),second={...clone(first),retrievedAt:'2026-12-04T00:59:59Z'},baseline=feed.read(before,{publicFlightDetails:true}),after=feed.read(first,{publicFlightDetails:true});
function reviewFor(candidate=after){const report=compareItineraries(baseline.source.tripSource,candidate.source.tripSource);return {version:1,trip:'example',beforeManifest:before.manifestDigest,afterManifest:candidate.source.manifestDigest,beforeDigest:digest(baseline.source.tripSource),afterDigest:digest(candidate.source.tripSource),approval:{beforeDigest:report.beforeDigest,afterDigest:report.afterDigest,approvedBy:'Synthetic editor',approvedAt:new Date(now).toISOString(),changes:report.changes.filter(c=>c.destructive).map(c=>({id:c.id,reason:'Explicit synthetic itinerary revision'}))}};}
const review=reviewFor(),options={now,publicFlightDetails:true};
assert.deepEqual(feed.reviewedMigration(first,second,baseline,review,options),feed.read(second,options));
assert.throws(()=>feed.prepare(first,second,baseline,options),/reviewed migration/,'Normal refresh cannot adopt a new source layout');
for(const mutate of [r=>r.beforeDigest='a'.repeat(64),r=>r.afterDigest='b'.repeat(64),r=>r.beforeManifest='c'.repeat(64),r=>r.afterManifest='d'.repeat(64),r=>r.trip='other',r=>r.force=true,r=>r.approval=null]){const bad=clone(review);mutate(bad);assert.throws(()=>feed.reviewedMigration(first,second,baseline,bad,options));}
assert.throws(()=>feed.reviewedMigration(first,first,baseline,review,options),/later and independent/);
assert.throws(()=>feed.reviewedMigration(first,second,baseline,review,{...options,now:now+3600000}),/stale/);
const altered=clone(second);altered.tabs.Plan[1][altered.tabs.Plan[0].indexOf('Note')]='Unreviewed concurrent edit';assert.throws(()=>feed.reviewedMigration(first,altered,baseline,review,options),/content changed/);
const finance=clone(first);finance.linkedFinance.byCategory.Flights+=1;const financeAfter=feed.read(finance,options),financeReview=reviewFor(financeAfter);assert.throws(()=>feed.reviewedMigration(finance,{...clone(finance),retrievedAt:second.retrievedAt},baseline,financeReview,options),/Protected booking\/finance/);
// Owner review can append exact digest-pinned flights, never rewrite existing
// passenger, receipt, hotel, document or finance records along the way.
const addedFlight={date:'2099-01-04',label:'4 January 2099',number:'ZZ103',route:'Sample Airport → Example Airport',routeZh:'样本机场 → 示例机场',scope:'post-trip',travellers:[{id:'example-return',en:'Example return traveller',zh:'示例返程旅客',seat:'12A',cabin:'Economy',ticket:'https://example.org/new-ticket.pdf'}]};
function flightCandidate(edit=()=>{}){
 const candidate=clone(changed),row=candidate.find(r=>r[11]==='bookings'),bookings=JSON.parse(row[12]);bookings.flights.push(clone(addedFlight));edit(bookings);row[12]=JSON.stringify(bookings);
 const one=envelope(candidate,first.retrievedAt),two={...clone(one),retrievedAt:second.retrievedAt},result=feed.read(one,options),decision=reviewFor(result);
 decision.flightAdditions=[{date:addedFlight.date,number:addedFlight.number,digest:digest(addedFlight)}];return{one,two,result,decision};
}
const addition=flightCandidate();
assert.deepEqual(feed.reviewedMigration(addition.one,addition.two,baseline,addition.decision,options),feed.read(addition.two,options));
const noAdditionReview=clone(addition.decision);delete noAdditionReview.flightAdditions;
assert.throws(()=>feed.reviewedMigration(addition.one,addition.two,baseline,noAdditionReview,options),/Protected booking\/finance/,'Appending a flight requires explicit addition review');
for(const mutate of [
 r=>r.flightAdditions=[],r=>r.flightAdditions=null,r=>r.flightAdditions[0].extra=true,
 r=>r.flightAdditions.push(clone(r.flightAdditions[0])),r=>r.flightAdditions[0].date='2099-02-30',
 r=>r.flightAdditions[0].number='',r=>r.flightAdditions[0].digest='not-a-digest'
]){const bad=clone(addition.decision);mutate(bad);assert.throws(()=>feed.validateMigrationReview(bad),'Malformed addition reviews remain rejected');}
for(const mutate of [r=>r.flightAdditions[0].digest='a'.repeat(64),r=>r.flightAdditions[0].number='ZZ104',r=>r.flightAdditions[0].date='2099-01-05']){
 const bad=clone(addition.decision);mutate(bad);assert.throws(()=>feed.reviewedMigration(addition.one,addition.two,baseline,bad,options),/Reviewed (?:appended flight content|flight (?:date|number)) changed/);
}
for(const[edit,message]of [
 [b=>b.flights[0].travellers[0].seat='99F',/Protected existing flight/],
 [b=>b.flights[0].travellers[0].ticket='https://example.org/replaced-ticket.pdf',/Protected existing flight/],
 [b=>b.flights.reverse(),/Protected existing flight/],
 [b=>b.flights.shift(),/exact appended additions/],
 [b=>b.flights.push({...clone(addedFlight),number:'ZZ104'}),/exact appended additions/],
 [b=>b.hotel.voucher='https://example.org/replaced-voucher.pdf',/Protected nonflight booking/],
 [b=>b.documents.pop(),/Protected nonflight booking/],
 [b=>b.paymentReceipts[0].total+=1,/Protected nonflight booking/]
]){const bad=flightCandidate(edit);assert.throws(()=>feed.reviewedMigration(bad.one,bad.two,baseline,bad.decision,options),message,'Addition review cannot authorize unrelated booking changes');}
assert.throws(()=>flightCandidate(b=>{b.flights.at(-1).date=b.flights[0].date;b.flights.at(-1).number=b.flights[0].number;}),/Duplicate stable itinerary identifier/,'An added flight cannot duplicate an existing identity');
const changedFinance=clone(addition.one);changedFinance.linkedFinance.byCategory.Flights+=1;
const changedFinanceResult=feed.read(changedFinance,options),changedFinanceReview=reviewFor(changedFinanceResult);changedFinanceReview.flightAdditions=clone(addition.decision.flightAdditions);
assert.throws(()=>feed.reviewedMigration(changedFinance,{...clone(changedFinance),retrievedAt:second.retrievedAt},baseline,changedFinanceReview,options),/Protected booking\/finance/);
assert.throws(()=>feed.reviewedMigration(addition.one,addition.one,baseline,addition.decision,options),/later and independent/);
assert.throws(()=>feed.reviewedMigration(addition.one,addition.two,baseline,addition.decision,{...options,now:now+3600000}),/stale/);
const racingAddition=clone(addition.two);const flightHeader=racingAddition.tabs.Flights[0];racingAddition.tabs.Flights.at(-1)[flightHeader.indexOf('Route')]='Unreviewed changed route';
assert.throws(()=>feed.reviewedMigration(addition.one,racingAddition,baseline,addition.decision,options),/content changed/);
// A verified return flight can carry two exact new booking documents, while
// protecting the complete ordered original document list and all sibling data.
const addedDocuments=[
 {name:['Return flight ticket','返程机票'],category:'flight',status:'confirmed',url:'https://drive.google.com/file/d/synthetic-return-ticket/view?version=1'},
 {name:['Return flight confirmation','返程航班确认'],category:'flight',url:'https://drive.google.com/file/d/synthetic-return-confirmation/view'}
];
function documentCandidate(edit=()=>{}){
 const value=flightCandidate(bookings=>{bookings.documents.push(...clone(addedDocuments));edit(bookings);});
 value.decision.bookingDocumentAdditions=addedDocuments.map(document=>({url:document.url,digest:digest(document)}));return value;
}
const documentAddition=documentCandidate();
assert.deepEqual(feed.reviewedMigration(documentAddition.one,documentAddition.two,baseline,documentAddition.decision,options),feed.read(documentAddition.two,options));
assert.notEqual(feed.reviewDigest(documentAddition.decision),feed.reviewDigest(addition.decision),'The private review identity covers the exact document authorization');
const noDocumentsReview=clone(documentAddition.decision);delete noDocumentsReview.bookingDocumentAdditions;
assert.throws(()=>feed.reviewedMigration(documentAddition.one,documentAddition.two,baseline,noDocumentsReview,options),/Protected nonflight booking/,'Flight approval alone still cannot append documents');
for(const mutate of [
 r=>delete r.flightAdditions,r=>r.bookingDocumentAdditions=[],r=>r.bookingDocumentAdditions=null,
 r=>r.bookingDocumentAdditions[0].extra=true,r=>delete r.bookingDocumentAdditions[0].url,
 r=>r.bookingDocumentAdditions[0].url='http://example.org/ticket.pdf',r=>r.bookingDocumentAdditions[0].url='https://',
 r=>r.bookingDocumentAdditions[0].url='HTTPS://example.org/ticket.pdf',r=>r.bookingDocumentAdditions[0].url=' https://example.org/ticket.pdf',
 r=>r.bookingDocumentAdditions[0].url='https://person:secret@example.org/ticket.pdf',
 r=>r.bookingDocumentAdditions[0].digest='invalid',r=>r.bookingDocumentAdditions.push(clone(r.bookingDocumentAdditions[0]))
]){const bad=clone(documentAddition.decision);mutate(bad);assert.throws(()=>feed.validateMigrationReview(bad),'Malformed or unaccompanied document review cannot authorize a change');}
for(const[mutate,message]of [
 [r=>r.bookingDocumentAdditions[0].digest='a'.repeat(64),/Reviewed appended booking document content/],
 [r=>r.bookingDocumentAdditions[0].url='https://example.org/other-ticket.pdf',/Reviewed booking document URL/],
 [r=>r.bookingDocumentAdditions.reverse(),/Reviewed booking document URL/]
]){const bad=clone(documentAddition.decision);mutate(bad);assert.throws(()=>feed.reviewedMigration(documentAddition.one,documentAddition.two,baseline,bad,options),message);}
for(const[edit,message]of [
 [b=>b.documents[0].name=['Replaced insurance','替换保险'],/Protected existing booking document/],
 [b=>b.documents[0].url='https://example.org/replaced-insurance.pdf',/Protected existing booking document/],
 [b=>b.documents.reverse(),/Protected existing booking document/],
 [b=>b.documents.shift(),/exact appended additions/],
 [b=>b.documents.push({name:['Unreviewed','未经审核'],url:'https://drive.google.com/file/d/synthetic-unreviewed/view'}),/exact appended additions/],
 [b=>b.documents[1].name=['Changed ticket','更改机票'],/Reviewed appended booking document content/],
 [b=>b.documents[1].category='insurance',/Reviewed appended booking document content/],
 [b=>b.documents[1].status='cancelled',/Reviewed appended booking document content/],
 [b=>b.documents[1].url='https://drive.google.com/file/d/synthetic-return-ticket/view?version=2',/Reviewed booking document URL/],
 [b=>b.hotel.voucher='https://example.org/replaced-voucher.pdf',/Protected nonflight booking/],
 [b=>b.paymentReceipts[0].total+=1,/Protected nonflight booking/],
 [b=>b.flights[0].travellers[0].seat='99F',/Protected existing flight/],
 [b=>b.flights.pop(),/exact appended additions/]
]){const bad=documentCandidate(edit);assert.throws(()=>feed.reviewedMigration(bad.one,bad.two,baseline,bad.decision,options),message,'Document approval cannot authorize replacement, removal or other booking changes');}
const duplicateDocument=documentCandidate(b=>{b.documents[1].url=b.documents[0].url;b.documents[1].category='insurance';});
const duplicateValue=duplicateDocument.result.source.tripSource.trips.example.sections.bookings.documents[1];
duplicateDocument.decision.bookingDocumentAdditions[0]={url:duplicateValue.url,digest:digest(duplicateValue)};
assert.throws(()=>feed.reviewedMigration(duplicateDocument.one,duplicateDocument.two,baseline,duplicateDocument.decision,options),/duplicates an existing URL/,'A correctly pinned new document cannot duplicate an old document identity');
const documentFinance=clone(documentAddition.one);documentFinance.linkedFinance.byCategory.Flights+=1;
const documentFinanceReview=reviewFor(feed.read(documentFinance,options));documentFinanceReview.flightAdditions=clone(documentAddition.decision.flightAdditions);documentFinanceReview.bookingDocumentAdditions=clone(documentAddition.decision.bookingDocumentAdditions);
assert.throws(()=>feed.reviewedMigration(documentFinance,{...clone(documentFinance),retrievedAt:second.retrievedAt},baseline,documentFinanceReview,options),/Protected booking\/finance/);
const documentMedia=clone(documentAddition.one),mediaHeader=documentMedia.tabs.Media[0];documentMedia.tabs.Media[1][mediaHeader.indexOf('Alt')]='Changed existing media';
const documentMediaReview=reviewFor(feed.read(documentMedia,options));documentMediaReview.flightAdditions=clone(documentAddition.decision.flightAdditions);documentMediaReview.bookingDocumentAdditions=clone(documentAddition.decision.bookingDocumentAdditions);
assert.throws(()=>feed.reviewedMigration(documentMedia,{...clone(documentMedia),retrievedAt:second.retrievedAt},baseline,documentMediaReview,options),/Existing media changed/);
assert.throws(()=>feed.reviewedMigration(documentAddition.one,documentAddition.one,baseline,documentAddition.decision,options),/later and independent/);
assert.throws(()=>feed.reviewedMigration(documentAddition.one,documentAddition.two,baseline,documentAddition.decision,{...options,now:now+3600000}),/stale/);
const racingDocument=clone(documentAddition.two),documentHeader=racingDocument.tabs['Booking Documents'][0];racingDocument.tabs['Booking Documents'].at(-1)[documentHeader.indexOf('URL')]='https://drive.google.com/file/d/synthetic-racing-document/view';
assert.throws(()=>feed.reviewedMigration(documentAddition.one,racingDocument,baseline,documentAddition.decision,options),/content changed/);
const source=fs.readFileSync(require.resolve('../table-feed/SourceMigration.gs'),'utf8');
function runtime({failStateWrite=false,failMarkerWrite=false,archivePrivate=true,layout=first.manifestTable,privateReview=false,staleStateCapture=false,duplicate=false,reviewOwner='owner@example.test',reviewEditors=[],reviewAccess='private',raceReview=false,mutateReview=r=>r,storedBaseline=baseline,installed=true,sourceFirst=first,sourceSecond=second}={}){
 const chosen=mutateReview(clone(review)),config={manifestDigest:storedBaseline.source.manifestDigest,workbook:book,manifestSheet:'Source layout'},props={TABLE_TRIPS:JSON.stringify({example:config})},initial=JSON.stringify(feed.state(storedBaseline)),state={text:initial,archives:[],reads:0,reviewReads:0};
 const iterator=items=>{let index=0;return {hasNext:()=>index<items.length,next:()=>items[index++]};};
 const owner=email=>({getEmail:()=>email}),authority={getOwner:()=>owner('owner@example.test'),getEditors:()=>[]};
 const pending={...authority,getId:()=> 'pending-review',getOwner:()=>owner(reviewOwner),getEditors:()=>reviewEditors.map(owner),getSharingAccess:()=>reviewAccess,getBlob:()=>({getDataAsString:()=>{state.reviewReads++;return JSON.stringify(raceReview&&state.reviewReads>1?{...chosen,approval:{...chosen.approval,approvedBy:'A changed valid review'}}:chosen);}})};
 const folder={...authority,getSharingAccess:()=> 'private',getFilesByName:()=>iterator(privateReview?duplicate?[pending,pending]:[pending]:[]),createFile:(name,text)=>{state.archives.push({name,text});return {getSharingAccess:()=>archivePrivate?'private':'public',getBlob:()=>({getDataAsString:()=>text})};}};
 let failed=false,markerFailed=false;const file={...authority,getSharingAccess:()=> 'private',getBlob:()=>({getDataAsString:()=>{if(staleStateCapture)state.text=JSON.stringify({...JSON.parse(state.text),checkedAt:'2026-12-04T01:00:00Z'});return state.text;}}),getParents:()=>iterator([folder]),setContent:text=>{if(failStateWrite&&!failed){failed=true;throw Error('write failed');}state.text=text;}};
 const properties={getProperty:k=>props[k]??null,setProperty:(k,v)=>{if(failMarkerWrite&&k.startsWith('TABLE_REVIEW_APPLIED_')&&!markerFailed){markerFailed=true;throw Error('marker failed');}props[k]=v;},deleteProperty:k=>delete props[k]};
 const context=vm.createContext({TableFeed:{...feed,reviewedMigration:(a,b,old,r,o)=>feed.reviewedMigration(a,b,old,r,{...o,now})},...(installed?{tableInstalledMigration_:()=>clone(review)}:{}),PropertiesService:{getScriptProperties:()=>properties},tableConfig_:()=>JSON.parse(props.TABLE_TRIPS).example,tableBatch_:()=>({'Source layout':layout}),tableReadConfig_:()=>clone(state.reads++%2===0?sourceFirst:sourceSecond),tablePolicy_:()=>true,DriveApp:{Access:{PRIVATE:'private'}},MimeType:{PLAIN_TEXT:'text/plain'}});vm.runInContext(source,context);
 return {state,props,initial,run:()=>context.tableReviewedMigration_('example',file,clone(JSON.parse(state.text)))};
}
const additiveRuntime=runtime({privateReview:true,installed:false,layout:addition.one.manifestTable,sourceFirst:addition.one,sourceSecond:addition.two,mutateReview:()=>clone(addition.decision)});
assert.equal(additiveRuntime.run().revision,addition.result.revision,'Private owner-reviewed additions flow through the unchanged Google migration transaction');
assert.equal(additiveRuntime.state.archives.length,2);assert.deepEqual(JSON.parse(additiveRuntime.state.archives[1].text),addition.decision,'The exact additive-flight approval is archived');
assert.equal(additiveRuntime.run(),null,'Consumed additive review is idempotent');
const documentRuntime=runtime({privateReview:true,installed:false,layout:documentAddition.one.manifestTable,sourceFirst:documentAddition.one,sourceSecond:documentAddition.two,mutateReview:()=>clone(documentAddition.decision)});
assert.equal(documentRuntime.run().revision,documentAddition.result.revision,'Exact return-flight documents flow through unchanged private Google source migration');
assert.deepEqual(JSON.parse(documentRuntime.state.archives[1].text),documentAddition.decision,'Complete document and flight approval archived before adopting source');
assert.equal(documentRuntime.run(),null,'Consumed document-addition review is idempotent');
const good=runtime();assert.equal(good.run().revision,after.revision);assert.equal(good.state.archives.length,2);assert.equal(good.state.archives[0].text,good.initial);assert.deepEqual(JSON.parse(good.state.archives[1].text),review);assert.equal(JSON.parse(good.props.TABLE_TRIPS).example.manifestDigest,review.afterManifest);assert.equal(good.run(),null,'Installed review is idempotent');
const waiting=runtime({layout:before.manifestTable});assert.equal(waiting.run(),null);assert.equal(waiting.state.text,waiting.initial);assert.equal(waiting.state.reads,0);
for(const [settings,message]of [[{failStateWrite:true},/write failed/],[{failMarkerWrite:true},/marker failed/],[{archivePrivate:false},/archive_unverified/]]){
 const failure=runtime(settings);assert.throws(failure.run,message);assert.equal(failure.state.text,failure.initial);assert.equal(JSON.parse(failure.props.TABLE_TRIPS).example.manifestDigest,review.beforeManifest);assert.equal(failure.props.TABLE_REVIEW_APPLIED_example,undefined);
}
const dynamic=runtime({privateReview:true,installed:false});assert.equal(dynamic.run().revision,after.revision);assert.equal(dynamic.state.archives.length,2);assert.equal(dynamic.run(),null,'Consumed private review does not replay or block ordinary refresh');assert.equal(dynamic.state.reads,2);
for(const [settings,message]of [
 [{duplicate:true},/ambiguous_migration_review/],
 [{reviewOwner:'other@example.test'},/authority_invalid/],
 [{reviewEditors:['other@example.test']},/authority_invalid/],
 [{reviewAccess:'public'},/state_not_private/],
 [{raceReview:true},/review_changed/],
 [{mutateReview:r=>({...r,trip:'other'})},/wrong_trip/],
 [{mutateReview:r=>({...r,beforeDigest:'e'.repeat(64),approval:{...r.approval,beforeDigest:'e'.repeat(64)}})},/baseline_changed/],
 [{mutateReview:r=>({...r,unexpected:true})},/Invalid migration review/]
]){
 const bad=runtime({privateReview:true,installed:false,...settings});assert.throws(bad.run,message);assert.equal(bad.state.text,bad.initial);assert.equal(JSON.parse(bad.props.TABLE_TRIPS).example.manifestDigest,review.beforeManifest);assert.equal(bad.state.archives.length,0);
}
const staleCapture=runtime({privateReview:true,installed:false,staleStateCapture:true});assert.throws(staleCapture.run,/baseline_changed/);assert.equal(staleCapture.state.archives.length,0,'A saved state changed before capture cannot be overwritten');
for(const mutate of [r=>r.approval.force=true,r=>r.approval.changes=[{id:'x',reason:'reason'},{id:'x',reason:'duplicate'}],r=>r.approval.changes=[{id:'x',reason:''}],r=>r.approval.changes=[{id:'x',reason:'valid',force:true}],r=>r.trip='../wrong']){
 const bad=clone(review);mutate(bad);assert.throws(()=>feed.validateMigrationReview(bad));
}
// Reuse an existing optional leaf: a destructive content edit can retain the
// exact source layout, so manifest equality must not suppress review handling.
const sameFirst=clone(before);sameFirst.retrievedAt=first.retrievedAt;
sameFirst.tabs.Guides[2][5]='';sameFirst.tabs.Guides[2][6]='';
const sameSecond={...clone(sameFirst),retrievedAt:second.retrievedAt},sameAfter=feed.read(sameFirst,options),sameReview=reviewFor(sameAfter);
assert.equal(sameReview.beforeManifest,sameReview.afterManifest);
assert.throws(()=>feed.prepare(sameFirst,sameSecond,baseline,options),/Unapproved/);
const same=runtime({privateReview:true,installed:false,layout:before.manifestTable,sourceFirst:sameFirst,sourceSecond:sameSecond,mutateReview:()=>sameReview});
assert.equal(same.run().revision,sameAfter.revision,'Same-layout reviewed content changes apply');assert.equal(same.run(),null);
const sameWaiting=runtime({privateReview:true,installed:false,layout:before.manifestTable,sourceFirst:{...clone(before),retrievedAt:first.retrievedAt},sourceSecond:{...clone(before),retrievedAt:second.retrievedAt},mutateReview:()=>sameReview});assert.equal(sameWaiting.run(),null);assert.equal(sameWaiting.state.archives.length,0,'Pending content review does not rewrite unchanged state');
console.log('Reviewed source migration passed: independent strict reads, digest-bound owner-only private reviews, unchanged-layout edits, installed compatibility, review/state archives, idempotency, stale/wrong/duplicate/racing reviews, digest-pinned appended flight documents, protected bookings/finance/media and transactional rollback. Google activation remains separate.');
