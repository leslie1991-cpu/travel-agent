// Actual generated Google reader, synthetic transport only. No live mutations.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),profiles=require('../scripts/registry-users.cjs'),registry=require('../scripts/registry-trips.cjs'),feed=require('../scripts/entity-table-feed.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const copy=structuredClone,rows=require('./test-schedule-flex.cjs').fixture(),overviewRow=rows.find(row=>row[11]==='overview');
overviewRow[12]=JSON.stringify({...JSON.parse(overviewRow[12]),participants:[{id:'owner',name:['Old owner','原主人']},{id:'guest',name:['Old guest','原访客']}]});
const names=Object.keys(reader.readManifest(require('./fixtures/entity-schedule.cjs').fixture().e.manifestTable).families),families=reader.defaultFamilies(),prepared=reader.prepare(rows,'example',Object.fromEntries(names.map(name=>[name,families[name].prepare(rows,'example')])));
prepared.tables.Participants=[profiles.headers.Participants,['owner',1,'planned'],['guest',2,'planned']];
const packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical},book='synthetic-trip-workbook-123456',registryId='synthetic-registry-workbook-123456',secret='a'.repeat(64);
const config={sourceFormat:feed.format,workbook:book,registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(manifest),finance:{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell}};
const record={code:'EX',name:'Example',nameZh:'示例',start:'2099-01-01',end:'2099-01-03',spreadsheet:book,filename:'',key:'example',flag:'',timezone:'Asia/Singapore',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'};
const packet={v:1,ok:true,mode:'active',revision:4,trip:'example',record,route:config,participants:[profiles.headers.Participants,['guest',2,'unconfirmed'],['owner',7,'attended']],sharedProfiles:{Users:[profiles.headers.Users,['guest','Current guest','新访客',''],['owner','Current owner','新主人','']],'Profile media':[profiles.headers['Profile media']]}};
const catalog={v:1,ok:true,mode:'active',revision:4,trips:[Object.fromEntries(Object.entries(record).filter(([key])=>key!=='spreadsheet'))]},tables={...packed.sheets,'Source layout':reader.manifestTable(manifest)};
const metadata={v:1,ok:true,mode:'active',revision:4,source:{registryId},trips:[record],routes:[{trip:'example',...config,quiz:'Enabled',dinner:'Enabled',lunch:'Enabled',reviewState:'Reviewed'}]};
const finance=JSON.parse(rows.find(row=>row[11]==='finances')[12]);
execFileSync(process.execPath,[path.resolve(__dirname,'../table-feed/build-entities.cjs')],{stdio:'pipe'});
function fixture(){
 const props={TABLE_REGISTRY_AUTHORITY:'d1',REGISTRY_SOURCE_READ_TOKEN:secret,TABLE_TRIPS:JSON.stringify({example:{...config,workbook:'obsolete-local-workbook-12345'}}),TABLE_FEED_FILES:JSON.stringify({example:'synthetic-private-state-file-12345'})},sheetReads=[],http=[];let current=copy(packet),list=copy(catalog),fail=false;
 const context=vm.createContext({console,Intl,Date,JSON,URL,Map,Set,PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()],newBlob:value=>({getBytes:()=>Array.from(Buffer.from(value))})},UrlFetchApp:{fetch(url,options){http.push(url);assert.equal(options.headers.Authorization,'Bearer '+secret);assert.equal(options.followRedirects,false);if(fail)throw Error('offline');return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(url.endsWith('/metadata')?metadata:url.endsWith('/catalog')?list:current),getAllHeaders:()=>({'Content-Type':'application/json','Cache-Control':'private, no-store',Vary:'Authorization','X-Content-Type-Options':'nosniff'})};}},Sheets:{Spreadsheets:{Values:{batchGet(id,{ranges}){assert.equal(id,book,'Never read archived Registry Sheets');return {valueRanges:ranges.map(range=>{sheetReads.push(range);const name=range.match(/^'([^']+)'/)[1];return {values:copy(range.includes('!')?[[JSON.stringify(finance)]]:tables[name])};})};}}}}});
 for(const name of ['Validators.gs','RegistryAuthority.gs','TableSources.gs','SiteCatalog.gs'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../table-feed/generated/entities',name),'utf8'),context);
 return {props,http,sheetReads,context,setPacket:value=>current=value,setList:value=>list=value,fail:()=>fail=true,read:()=>copy(context.tableRead_('example'))};
}
const f=fixture(),physical=copy(tables),envelope=f.read(),result=feed.read(envelope,{publicFlightDetails:true});
assert.deepEqual(result.data.sections.overview.participants.map(p=>[p.id,p.name]),[['guest',['Current guest','新访客']],['owner',['Current owner','新主人']]]);
assert.deepEqual(envelope.tabs.Participants,prepared.tables.Participants,'Physical audit remains unmodified');assert.deepEqual(envelope.registryAuthority,packet);assert.deepEqual(envelope.registryRoute,config);assert.deepEqual(tables,physical);
assert.equal(f.context.tableConfig_('example').workbook,book,'D1 route wins over archived local mappings');
assert.ok(f.http.some(url=>url.endsWith('/catalog')),'Final same-revision fence runs after Sheet reads');
const raw=JSON.stringify(feed.response(feed.state(result),'example'));for(const value of ['registryAuthority','registryRoute',secret,registryId])assert(!raw.includes(value));
for(const [members,users]of [
 [[['guest',1,'unconfirmed'],['owner',2,'attended'],['new-member',3,'unconfirmed']],[['guest','Renamed guest','新访客名',''],['owner','Current owner','新主人',''],['new-member','New member','新成员','']]],
 [[['owner',1,'planned']],[['owner','Current owner','新主人','']]],
 [[['owner',1,'attended'],['guest',2,'unconfirmed']],[['owner','Renamed owner','新主人名',''],['guest','Current guest','新访客','']]]
]){
 const changed=fixture(),next=copy(packet);next.revision=5;next.participants=[profiles.headers.Participants,...members];next.sharedProfiles.Users=[profiles.headers.Users,...users];changed.setPacket(next);changed.setList({...catalog,revision:5});const observed=changed.read(),output=feed.read(observed,{publicFlightDetails:true});
 assert.deepEqual(output.data.sections.overview.participants.map(p=>[p.id,p.name]),users.map(u=>[u[0],u.slice(1,3)]));assert.deepEqual(observed.tabs.Participants,prepared.tables.Participants);assert.deepEqual(tables,physical,'Generated reader preserves all original physical source/media tables');
 if(members.length<packet.participants.length-1){const now=Date.now()+10,first={...observed,retrievedAt:new Date(now-1).toISOString()},second={...observed,retrievedAt:new Date(now).toISOString()};assert.throws(()=>feed.prepare(first,second,feed.state(result),{now,publicFlightDetails:true}),/preserv|loss|remov|approval|migration/i,'Current source preservation still blocks unreviewed historical member removal');}
}
assert.equal(f.context.tableSiteCatalog_().registry[0].key,'example','Site discovery uses canonical D1 metadata and ignores archived local route');
const pending={...record,key:'pending',code:'PEND',spreadsheet:'synthetic-pending-workbook-12345'};
metadata.trips.push(pending);metadata.routes.push({...metadata.routes[0],trip:'pending',workbook:pending.spreadsheet,reviewState:'Prepared'});
try{
 for(const state of ['Prepared','Paused','Reviewed']){
  metadata.routes[0].reviewState=state;const discovery=fixture(),value=copy(discovery.context.tableSiteCatalog_());assert.deepEqual(value.registry.map(t=>t.key),['example'],'Pending routes do not break registered trip discovery; paused registered model stays discoverable');assert(discovery.http.every(url=>url.endsWith('/metadata')),'Discovery does not grant/read source authorization');
 }
}finally{metadata.trips.pop();metadata.routes.pop();metadata.routes[0].reviewState='Reviewed';}
f.fail();assert.throws(f.read,/table_registry_unavailable/,'Active D1 never falls back on network failure');
const changed=fixture();changed.setList({...catalog,revision:5});assert.throws(changed.read,/table_registry_stale/);
const wrong=fixture();assert.throws(()=>wrong.context.tableReadConfig_('example',{...config,manifestDigest:'b'.repeat(64)}),/table_registry_stale/,'A new source pin cannot authorize itself');
const malformed=fixture();malformed.props.TABLE_REGISTRY_AUTHORITY='invalid';assert.throws(malformed.read,/table_registry_config/);
const missing=fixture();vm.runInContext('tableRegistryAuthorityTrip_=undefined',missing.context);assert.throws(missing.read,/table_registry_config/,'Missing packaged helper never silently selects Sheets');
const fenced=fixture();vm.runInContext('function resultRegistryConfig_(){throw Error("legacy_result_writer_frozen");}',fenced.context);assert.throws(fenced.read,/legacy_result_writer_frozen/);assert.equal(fenced.http.length,0,'D1 activation never bypasses legacy writer fencing');
// The D1 root pin remains immutable while the existing journal derives a
// structural edit's current pin. Config alone never authorizes that transition.
const tx=require('../scripts/entity-structural-transactions.cjs'),actor='b'.repeat(64),at=Date.now(),base=feed.read(envelope,{publicFlightDetails:true});
const changedStop=base.data.days[0].stops[0],request={v:1,trip:'example',attempt:'synthetic-registry-source-skip-001',before:base.sourceRevision,action:{kind:'apply',operations:[{id:changedStop.id,kind:'skip'}]}};
const change=tx.prepare(envelope,request,actor,[],{now:at,publicFlightDetails:true}),journal=[{...change.record,state:'committed'}],selected={...config,manifestDigest:change.candidate.manifestDigest},schedule={config:selected,records:journal,actors:[actor]},packedNext=compact.pack(change.candidate.tabs);
Object.assign(tables,packedNext.sheets,{'Source layout':change.candidate.manifestTable});
try{
 const scheduled=fixture();assert.throws(()=>scheduled.context.tableReadConfig_('example',selected),/table_registry_stale/);
 const accepted=copy(scheduled.context.tableReadConfig_('example',selected,schedule));assert.equal(accepted.registryRoute.manifestDigest,config.manifestDigest);assert.equal(accepted.scheduling,undefined);assert.equal(accepted.manifestDigest,selected.manifestDigest);
 const after=feed.read(accepted,{publicFlightDetails:true});assert.equal(after.sourceRevision,change.record.transition.afterSourceRevision,'Actual reread exactly matches structural acknowledgement');assert.equal(require('../scripts/entity-structural-schedule.cjs').describe(accepted,{now:at,publicFlightDetails:true}).plan.find(s=>s.id===changedStop.id).skipped,true);
 const undoRequest={v:1,trip:'example',attempt:'synthetic-registry-source-undo-001',before:after.sourceRevision,action:{kind:'undo',transaction:request.attempt}},undo=tx.prepare(accepted,undoRequest,actor,journal,{now:at+1,publicFlightDetails:true});
 Object.assign(tables,compact.pack(undo.candidate.tabs).sheets,{'Source layout':undo.candidate.manifestTable});
 const history=[...journal,{...undo.record,state:'committed'}],undoConfig={...config,manifestDigest:undo.candidate.manifestDigest},readback=copy(scheduled.context.tableReadConfig_('example',undoConfig,{config:undoConfig,records:history,actors:[actor]})),final=feed.read(readback,{publicFlightDetails:true});
 assert.equal(final.sourceRevision,undo.record.transition.afterSourceRevision);
 for(const key of ['days','schedules','images'])assert.deepEqual(final.data[key],base.data[key],'Undo preserves source content and restores clocks');
 for(const key of ['bookings','stays'])assert.deepEqual(final.data.sections[key],base.data.sections[key]);
 assert.equal(require('../scripts/entity-structural-schedule.cjs').describe(readback,{now:at+1,publicFlightDetails:true}).plan.find(s=>s.id===changedStop.id).skipped,false);
 const now=Date.now()+2,first={...readback,retrievedAt:new Date(now-1).toISOString()},second={...readback,retrievedAt:new Date(now).toISOString()};
 assert.equal(require('../scripts/entity-schedule-transitions.cjs').accept(first,second,feed.state(base),history,[actor],{now,publicFlightDetails:true}).sourceRevision,final.sourceRevision,'Independent full journal replay survives skip and Undo with retained scheduling history');
 assert.throws(()=>scheduled.context.tableReadConfig_('example',selected,{...schedule,records:[]}),/table_registry_stale/);
}finally{for(const key of Object.keys(tables))delete tables[key];Object.assign(tables,physical);}
console.log('Generated D1 Registry source reader: authoritative route/roster, retained physical audit, final revision fence, no Registry Sheet reads/fallback, source-pin gate and public privacy passed. No activation.');
