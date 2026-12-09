const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const booking=require('../scripts/booking-source.cjs');
const clone=structuredClone;
function source(rows){
 const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'];
 const stages=Object.fromEntries(names.map(name=>[name,families[name].prepare(rows,'example')]));
 const {manifest,tables}=reader.prepare(rows,'example',stages);
 return {sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:null,linkedFinance:JSON.parse(rows.find(row=>row[11]==='finances')[12])};
}
function context(packet){return {registry:{trip:'example',revision:3,digest:digest('registry')},source:{workbook:'synthetic-workbook',manifestDigest:digest(packet.manifest),capturedAt:'2026-12-09T00:00:00.000Z'},expectedHead:null,provenance:{evidenceDigest:digest('evidence'),reviewDigest:digest('review')},managed:{current:null},includePublicFlightDetails:true};}
function change(rows,name,fn){const row=rows.find(r=>r[11]===name),value=JSON.parse(row[12]);fn(value);row[12]=JSON.stringify(value);}
function config(rows,name,value){const row=Array(30).fill('');row[11]=name;row[12]=JSON.stringify(value);rows.push(row);}
const rows=tripRows(0);
config(rows,'bookingChecklist',{asOf:'2098-12-01',items:[{id:'cancelled-example',category:'food',name:['Cancelled reservation','已取消预订'],date:'2099-01-01',status:'cancelled',bookingOpens:null,record:null,documents:[{name:['Confirmation','确认'],status:'missing'}]},{id:'flight-example',category:'flight',name:['Flight','航班'],date:'2099-01-01',status:'pending_confirmation',record:{kind:'flight',date:'2099-01-01',number:JSON.parse(rows.find(r=>r[11]==='bookings')[12]).flights[0].number},documents:null}],categoryOrder:null,completionRules:null});
config(rows,'planning',{items:[{id:'kept-plan',name:['Retained plan','保留计划'],status:'deferred',reason:['Later','稍后'],sources:['https://example.org/planning']}]});
let packet=source(rows),ctx=context(packet),before=clone({packet,ctx}),prepared=booking.prepare(packet,ctx);
assert.equal(booking.verify(prepared,packet,ctx),true);assert.deepEqual({packet,ctx},before,'No input mutation');
assert.deepEqual(prepared.private.sections,((model)=>Object.fromEntries(['bookings','bookingChecklist','stays'].map(name=>[name,model.sections[name]])))(require('../scripts/entity-sheet-source.cjs').compile(packet).source));
assert.ok(JSON.stringify(prepared.private).includes('private-metadata-payment'));
assert.ok(!JSON.stringify(prepared.public).includes('private-metadata-payment'));
assert.ok(!JSON.stringify(prepared.public).includes('private-voucher.pdf'));
assert.equal(prepared.private.sections.bookingChecklist.items[0].status,'cancelled');
assert.equal(prepared.private.sections.bookingChecklist.items[0].documents[0].status,'missing');
assert.equal(prepared.private.sections.bookingChecklist.items[1].documents,null);
assert.ok(!Object.hasOwn(prepared.private.sections,'planning'));
for(const name of ['Planning Items','Planning Sources','Deferred Items','Deferred Sources'])assert.equal(prepared.private.families.bookingRecords.tables[name].length,1);
assert.deepEqual(prepared.private.families.flights.bindings,packet.manifest.families.flights.bindings);
assert.deepEqual(prepared.private.families.stays.bindings,packet.manifest.families.stays.bindings);
for(const mutate of [v=>v.extra=true,v=>v.private.sections.bookings.flights.reverse(),v=>v.private.families.flights.bindings.extra={},v=>v.private.families.stays.tables.Stays[0].push('Unknown'),v=>v.public.sections.bookings.hotel.voucher='private',v=>v.source.contextDigest=digest('other'),v=>v.context.registry.revision++,v=>v.digest=digest('bad')]){const invalid=clone(prepared);mutate(invalid);assert.throws(()=>booking.verify(invalid,packet,ctx));}
for(const mutate of [v=>v.registry.revision++,v=>v.expectedHead={revision:1,digest:digest('newer')},v=>v.source.capturedAt='2026-12-09T01:00:00.000Z',v=>v.provenance.reviewDigest=digest('different')]){const newer=clone(ctx);mutate(newer);assert.throws(()=>booking.verify(prepared,packet,newer));}
assert.throws(()=>booking.prepare(packet,{...ctx,unexpected:true}));
assert.throws(()=>booking.prepare(packet,{...ctx,includePublicFlightDetails:false}),'Existing public flight-detail exception must be explicitly enabled');
assert.throws(()=>booking.prepare(packet,{...ctx,source:{...ctx.source,manifestDigest:digest('wrong')}}));
// Nullable parents, empty lists, absent fields and private document references
// remain distinct. Original URLs are neither fetched nor rewritten.
for(const value of [null,[]]){const next=clone(rows);change(next,'bookings',b=>{b.hotel=null;b.documents=value;b.paymentReceipts=[];delete b.flights[0].travellers[0].checkedBaggage;});const p=source(next),result=booking.prepare(p,context(p));assert.deepEqual(result.private.sections.bookings.documents,value);assert.equal(result.private.sections.bookings.hotel,null);assert.ok(!Object.hasOwn(result.private.sections.bookings.flights[0].travellers[0],'checkedBaggage'));}
const docs=clone(rows);change(docs,'bookings',b=>{b.documents=[{name:['Private itinerary','私人行程'],category:'hotel',status:'available',url:'https://drive.google.com/file/d/synthetic-doc/view'}];});const dp=source(docs),dr=booking.prepare(dp,context(dp));assert.equal(dr.private.sections.bookings.documents[0].url,'https://drive.google.com/file/d/synthetic-doc/view');assert.ok(!JSON.stringify(dr.public).includes('synthetic-doc'));
const absent=clone(rows);change(absent,'bookings',b=>{delete b.documents;delete b.paymentReceipts;});const ap=source(absent),ar=booking.prepare(ap,context(ap));assert.ok(!Object.hasOwn(ar.private.sections.bookings,'documents'));assert.ok(!Object.hasOwn(ar.private.sections.bookings,'paymentReceipts'));
const staleTables=clone(packet);staleTables.tables.Passengers[1][staleTables.tables.Passengers[0].indexOf('Flight ID')]='orphan';assert.throws(()=>booking.prepare(staleTables,ctx));
// Full source/dependency validation is retained, rather than checking only the
// extracted three sections. Unknown source fields and orphan links refuse.
for(const mutate of [r=>change(r,'bookings',b=>b.extra='unknown'),r=>change(r,'bookingChecklist',c=>c.items[1].record.number='UNKNOWN')]){const bad=clone(rows);mutate(bad);assert.throws(()=>source(bad));}
const changed=clone(rows);change(changed,'bookings',b=>b.flights[0].route='Changed departure → Sample airport');const cp=source(changed),cc=context(cp);cc.expectedHead={revision:0,digest:prepared.bookingDigest};cc.managed.current={v:1,trip:'example',mode:'active',revision:3,payload:prepared.public.managed};
const updated=booking.prepare(cp,cc);assert.equal(updated.public.managed.source.revision,prepared.public.managed.source.revision+1);assert.notEqual(updated.public.managed.source.digest,prepared.public.managed.source.digest);assert.equal(updated.public.expectedManagedHeadDigest,digest(cc.managed.current));assert.throws(()=>booking.verify(prepared,cp,cc));
const managedRuntime=clone(prepared.public.managed.runtime);managedRuntime.sections.arrival['2099-01-01'].cityGuide.overview[0]+=' Current managed reading.';
const currentManaged=require('../scripts/managed-catalog-source.cjs').prepareManagedPayload(managedRuntime,{trip:'example',includePublicFlightDetails:true});
const retainedContext=clone(cc);retainedContext.managed.current.payload=currentManaged;
const retained=booking.prepare(cp,retainedContext);assert.match(retained.public.managed.runtime.sections.arrival['2099-01-01'].cityGuide.overview[0],/Current managed reading/,'Booking update preserves current managed values over stale source');
const prose=clone(rows);prose[1][9]+=' changed context';const pp=source(prose);assert.throws(()=>booking.verify(prepared,pp,context(pp)));
console.log('Pure booking packet passed: full private/public roundtrip, stable original families, privacy/documents/nulls/cancelled records, dependency validation, strict context/head drift and coherent managed refresh; no IO or writes.');
