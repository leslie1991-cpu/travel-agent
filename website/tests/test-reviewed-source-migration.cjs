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
const source=fs.readFileSync(require.resolve('../table-feed/SourceMigration.gs'),'utf8');
function runtime({failStateWrite=false,archivePrivate=true,layout=first.manifestTable}={}){
 const config={manifestDigest:before.manifestDigest,workbook:book,manifestSheet:'Source layout'},props={TABLE_TRIPS:JSON.stringify({example:config})},initial=JSON.stringify(feed.state(baseline)),state={text:initial,archives:[],reads:0};
 const folder={getSharingAccess:()=> 'private',createFile:(name,text)=>{state.archives.push({name,text});return {getSharingAccess:()=>archivePrivate?'private':'public',getBlob:()=>({getDataAsString:()=>text})};}};
 let failed=false;const file={getBlob:()=>({getDataAsString:()=>state.text}),getParents:()=>({hasNext:()=>true,next:()=>folder}),setContent:text=>{if(failStateWrite&&!failed){failed=true;throw Error('write failed');}state.text=text;}};
 const context=vm.createContext({TableFeed:{...feed,reviewedMigration:(a,b,old,r,o)=>feed.reviewedMigration(a,b,old,r,{...o,now})},tableInstalledMigration_:()=>clone(review),PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v})},tableConfig_:()=>JSON.parse(props.TABLE_TRIPS).example,tableBatch_:()=>({'Source layout':layout}),tableReadConfig_:()=>clone(state.reads++===0?first:second),tablePolicy_:()=>true,DriveApp:{Access:{PRIVATE:'private'}},MimeType:{PLAIN_TEXT:'text/plain'}});vm.runInContext(source,context);
 return {state,props,initial,run:()=>context.tableReviewedMigration_('example',file,clone(feed.state(baseline)))};
}
const good=runtime();assert.equal(good.run().revision,after.revision);assert.equal(good.state.archives.length,1);assert.equal(good.state.archives[0].text,good.initial);assert.equal(JSON.parse(good.props.TABLE_TRIPS).example.manifestDigest,review.afterManifest);
const waiting=runtime({layout:before.manifestTable});assert.equal(waiting.run(),null);assert.equal(waiting.state.text,waiting.initial);assert.equal(waiting.state.reads,0);
const failure=runtime({failStateWrite:true});assert.throws(failure.run,/write failed/);assert.equal(failure.state.text,failure.initial);assert.equal(JSON.parse(failure.props.TABLE_TRIPS).example.manifestDigest,review.beforeManifest);
const publicArchive=runtime({archivePrivate:false});assert.throws(publicArchive.run,/archive_unverified/);assert.equal(publicArchive.state.text,publicArchive.initial);assert.equal(JSON.parse(publicArchive.props.TABLE_TRIPS).example.manifestDigest,review.beforeManifest);
console.log('Reviewed source migration: exact authorization/digests, fresh independent reads, strict current schema, concurrent-edit rejection, protected bookings/finance/media, private rollback archive and transactional failure recovery passed.');
