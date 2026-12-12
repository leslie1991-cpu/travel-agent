const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const schema=require('../scripts/website-schema.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),script=html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
function source(name){const m=new RegExp('^(?:async )?function '+name+'\\(','m').exec(script);assert.ok(m,name);const rest=script.slice(m.index+m[0].length),next=/^(?:(?:async )?function |const |let )/m.exec(rest);return script.slice(m.index,next?m.index+m[0].length+next.index:script.length);}
const date='2099-01-01',pair=en=>[en,'中文'+en];
function fixture(){return {days:[{date,lodging:'Example Hotel — PREPAID',stops:[]},{date:'2099-01-02',lodging:'Example Hotel — PREPAID',stops:[]}],images:{},sections:{route:{},stays:{'Example Hotel':{nameZh:'示例酒店'}},bookings:{flights:[{date,number:'XY101',route:'A → B',routeZh:'甲 → 乙',time:'09:00',travellers:[{en:'Alex',zh:'艾力',seat:'12A',ticket:'https://example.org/ticket'}]},{date,number:'XY102',route:'C → D',routeZh:'丙 → 丁',time:'15:00',travellers:[{en:'Sam',zh:'小森'}]}]},bookingChecklist:{recordLinks:'required',items:[
 {id:'one',category:'flight',date,status:'confirmed',name:pair('First flight'),notes:pair('Unique flight condition'),record:{kind:'flight',date,number:'XY101'}},
 {id:'two',category:'flight',date,status:'confirmed',name:pair('Second flight'),notes:pair('Second condition'),record:{kind:'flight',date,number:'XY102'}},
 {id:'stay',category:'hotel',date,status:'pending',name:pair('Hotel'),notes:pair('Confirmation pending'),record:{kind:'stay',date,stay:'Example Hotel'}},
 {id:'rail',category:'train',date:'2099-01-02',status:'waiting_window',bookingOpens:'2098-12-15',bookingRequired:true,name:pair('Rail'),notes:pair('Service not selected')},
 {id:'dinner',category:'dining',date,status:'reservation_check',name:pair('Dinner'),notes:pair('Ask about reservations')},
 {id:'optional',category:'attraction',date,status:'on_site',name:pair('Garden'),notes:pair('Buy on site')},
 {id:'cancelled',category:'hotel',status:'cancelled',name:pair('Older booking'),notes:pair('Cancelled record')}
 ]}}};}
const functions=['widgetHeading','bookingCategory','bookingStayPeriods','bookingWindowWaiting','bookingRecordState','bookingToday','compareBookingRecords','bookingModel','bookingStateLabel','bookingDate','bookingStayNote','bookingRequirementDetails','bookingStayCard','bookingRecordCard','bookingUi','captureBookingState','bookingSectionsMarkup','restoreBookingState'];
const ctx=vm.createContext({Intl,Date,Map,Set,JSON,tripData:fixture(),trip:fixture().days,activeTrip:{key:'example'},localDate:'2098-12-01',document:{documentElement:{lang:'en'}},view:'bookings',panel:{querySelectorAll:()=>[]},
 bilingual:(en,zh)=>ctx.local(en,zh||en),local:(en,zh)=>ctx.document.documentElement.lang==='en'?en:zh,text:value=>Array.isArray(value)?ctx.document.documentElement.lang==='en'?value[0]:value[1]:value,
 esc:value=>String(value??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;'),
 lineIcon:name=>'<i data-icon="'+name+'"></i>',formatTimes:v=>v,readableParagraph:v=>'<p>'+String(Array.isArray(v)?ctx.text(v):v??'')+'</p>',documentLink:(name,url)=>url?'<a href="'+url+'">'+name+'</a>':'',guideRestaurants:()=>'',
 flightCards:(d,n,extra)=>'<details class="flight-card"><summary>'+n+'</summary>'+extra+'</details>',
 accommodationWidget:(stay,headline,{extra})=>'<details class="stay-widget"><summary>'+headline+'</summary>'+extra+'</details>',stayFor:day=>({name:day.lodging.split(' — ')[0]}),stayName:stay=>stay.name,stayAmenities:()=>'<i data-icon="amenities"></i>',
 travelDocuments:()=>'',bookingFinances:()=>'<p>Finance unchanged</p>',planningItems:()=>''});
vm.runInContext('const bookingViewStates=new Map();\n'+functions.map(source).join('\n'),ctx);
const plain=x=>JSON.parse(JSON.stringify(x)),data=fixture(),before=JSON.stringify(data);
schema.sectionKeys(data.sections,'example');schema.bookingRecords(data,'example');
const noPolicy=fixture();delete noPolicy.sections.bookingChecklist.recordLinks;assert.throws(()=>schema.bookingRecords(noPolicy,'example',{release:true}),/Release requires explicit/);
let model=plain(ctx.bookingModel(data,'2098-12-01'));
assert.equal(model.records.filter(r=>r.category==='flights').length,2,'Two same-date flights render once each');
assert.equal(model.records.filter(r=>r.category==='accommodation').length,1,'Checklist and itinerary hotel merge into one arrangement');
assert.equal(model.records.find(r=>r.kind==='hotel').state,'not_booked','Prepaid lodging text does not override explicit pending booking state');
assert.equal(model.records.find(r=>r.id==='requirement:rail').state,'waiting');
assert.equal(model.records.find(r=>r.id==='requirement:dinner').category,'activities','Dining shares Activities & dining');
assert.equal(model.records.find(r=>r.id==='requirement:optional').attention,null);
for(const category of ['restaurant','restaurants','dining'])for(const status of ['onsite','on_site']){
 const item={id:'ordinary-dinner',category,status,bookingRequired:false,date,name:pair('Dinner'),notes:pair('Choose after return')};
 const state=ctx.bookingRecordState([item],'requirement','2098-12-01');
 assert.equal(state.state,'no_booking');assert.equal(state.attention,null);
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  const card=ctx.bookingRecordCard({id:'requirement:ordinary-dinner',kind:'requirement',category:'activities',date,items:[item],...state});
  assert.match(card,lang==='en'?/No booking required/:/无需预订/);assert.doesNotMatch(card,/is-unresolved|On-site purchase|现场购买/);
 }
 assert.equal(ctx.bookingRecordState([{...item,category:'attraction'}],'requirement','2098-12-01').state,'onsite','Attraction tickets retain on-site purchase state');
 assert.equal(ctx.bookingRecordState([{...item,status:'reservation_check'}],'requirement','2098-12-01').attention,'review','An explicit reservation check is not suppressed by the no-advance-booking flag');
}
ctx.document.documentElement.lang='en';
assert.equal(model.history.length,1);assert.equal(model.findings.length,0);
assert.equal(model.records.filter(r=>r.attention==='arrange').length,1,'Missing seats/tickets are not missing bookings');
assert.equal(JSON.stringify(data),before,'Model never mutates source');
// A prepared flight is not a generic checklist task when no checklist item is linked.
for(const lang of ['en','zh-Hans']){
 ctx.document.documentElement.lang=lang;
 const prepared=fixture();prepared.sections.bookingChecklist.items=prepared.sections.bookingChecklist.items.filter(item=>item.record?.number!=='XY101');
 const original=JSON.stringify(prepared),record=ctx.bookingModel(prepared,'2098-12-01').records.find(record=>record.flight?.number==='XY101');
 assert.equal(record.state,'unknown','Absent checklist evidence never becomes a fabricated confirmation');assert.equal(record.attention,null,'No unspecified status-check task is invented');
 const card=ctx.bookingRecordCard(record);assert.doesNotMatch(card,/is-unresolved|booking-record-state|Check status|核实状态/);assert.match(card,/XY101/);
 assert.equal(JSON.stringify(prepared),original,'Prepared flight/passenger fields and source absence are preserved');
 prepared.sections.bookingChecklist.items.push({id:'explicit-check',category:'flight',date,status:'pending_confirmation',name:pair('Flight confirmation'),record:{kind:'flight',date,number:'XY101'}});
 const actual=ctx.bookingModel(prepared,'2098-12-01').records.find(record=>record.flight?.number==='XY101');assert.equal(actual.attention,'review');assert.match(ctx.bookingRecordCard(actual),/is-unresolved|booking-record-state/,'An explicit confirmation task still receives its normal warning');
}
ctx.document.documentElement.lang='en';
const mixedCategories=fixture();mixedCategories.sections.bookingChecklist.items.push(
 {id:'car',category:'transport',date:'2099-01-07',status:'booking_required',bookingRequired:true,name:pair('Private car'),notes:pair('Arrange now')},
 {id:'other-action',category:'other',date:'2099-01-08',status:'booking_required',bookingRequired:true,name:pair('Other arrangement'),notes:pair('Arrange now')},
 {id:'later-ferry',category:'ferry',date:'2099-01-01',status:'waiting_window',bookingOpens:'2098-12-20',bookingRequired:true,name:pair('Later ferry'),notes:pair('Later sale')});
const mixedModel=ctx.bookingModel(mixedCategories,'2098-12-01');
const mixedMarkup=ctx.bookingSectionsMarkup(mixedModel,{onlyAttention:false,initialized:false,openCategories:new Set(),details:new Map()});
const {JSDOM}=require('../itinerary-editor/node_modules/jsdom');
const mixedDoc=new JSDOM(mixedMarkup).window.document;
assert.deepEqual([...mixedDoc.querySelectorAll('[data-booking-category]')].map(node=>node.dataset.bookingCategory),['flights','accommodation','transport','activities'],'Category widgets keep their usual order');
const transport=mixedDoc.querySelector('[data-booking-category="transport"]');
assert.deepEqual([...transport.querySelectorAll('[data-booking-record]')].map(node=>node.dataset.bookingRecord),['requirement:later-ferry','requirement:rail','requirement:car'],'Transport follows travel date, regardless of booking priority or sale date');
assert.equal(mixedDoc.querySelector('[data-booking-secondary="waiting"]'),null,'No separate future-sale widget');
for(const id of ['rail','later-ferry'])assert.equal(mixedDoc.querySelectorAll('[data-booking-record="requirement:'+id+'"]').length,1,'No repeated future record '+id);
assert.equal(ctx.bookingCategory('bus'),'transport');assert.equal(ctx.bookingCategory('buses'),'transport');
for(const current of ['2098-12-15','2098-12-16']){
 const rail=plain(ctx.bookingModel(data,current)).records.find(r=>r.id==='requirement:rail');assert.equal(rail.state,'availability');assert.equal(rail.attention,'review');
}
// Trip chronology wins over booking importance, deadlines and sale dates.
const priority=fixture();priority.days=[];priority.sections.bookings.flights=[];
priority.sections.bookingChecklist.items=[
 {id:'confirmed-paid',category:'attraction',date:'2099-01-01',status:'confirmed_paid',bookingRequired:true},
 {id:'later-sale',category:'train',date:'2099-01-02',status:'waiting_window',bookingOpens:'2098-12-20',bookingRequired:true},
 {id:'required-later',category:'attraction',date:'2099-01-05',status:'booking_required',bookingRequired:true},
 {id:'first-sale',category:'ferry',date:'2099-01-06',status:'waiting_window',bookingOpens:'2098-12-15',bookingRequired:true},
 {id:'review',category:'attraction',date:'2099-01-01',status:'reservation_check'},
 {id:'required-deadline',category:'attraction',date:'2099-01-07',deadline:'2098-12-10',status:'booking_required',bookingRequired:true},
 {id:'onsite',category:'attraction',date:'2099-01-01',status:'on_site'},
 {id:'confirmed',category:'attraction',date:'2099-01-02',status:'confirmed',bookingRequired:true},
 {id:'confirmed-unpaid',category:'attraction',date:'2099-01-03',status:'confirmed_unpaid',bookingRequired:true}
].map(item=>({...item,name:pair(item.id),notes:pair('Retained condition')}));
const priorityBefore=JSON.stringify(priority);
assert.deepEqual(plain(ctx.bookingModel(priority,'2098-12-01')).records.map(r=>r.items[0].id),
 ['confirmed-paid','review','onsite','later-sale','confirmed','confirmed-unpaid','required-later','first-sale','required-deadline']);
assert.equal(JSON.stringify(priority),priorityBefore,'Chronology is a display order, not a source reorder');
assert.equal(plain(ctx.bookingModel(priority,'2098-12-15')).records.find(r=>r.items[0].id==='first-sale').attention,'review','Reached windows become actionable availability checks, never confirmed bookings');
const timed=structuredClone(data);Object.assign(timed.sections.bookingChecklist.items.find(item=>item.id==='rail'),{releaseRuleVerified:true,releaseTime:'09:00',releaseTimeZone:'Asia/Shanghai'});
for(const [instant,state]of [['2098-12-14T16:01:00Z','waiting'],['2098-12-15T00:59:59Z','waiting'],['2098-12-15T01:00:00Z','availability'],['2098-12-15T01:01:00Z','availability']]){
 const rail=plain(ctx.bookingModel(timed,'2098-12-15',new Date(instant))).records.find(r=>r.id==='requirement:rail');assert.equal(rail.state,state,'Verified 09:00 Shanghai release at '+instant);
}
assert.equal(plain(ctx.bookingModel(timed,'2098-12-14',new Date('2098-12-15T01:00:00Z'))).records.find(r=>r.id==='requirement:rail').state,'availability','Verified release timezone governs the sale instant even when viewer/trip date differs');
for(const mutation of [item=>delete item.releaseTime,item=>item.releaseRuleVerified=false,item=>item.releaseTimeZone='Invalid/Zone']){
 const unknownTime=structuredClone(timed);mutation(unknownTime.sections.bookingChecklist.items.find(item=>item.id==='rail'));
 assert.equal(plain(ctx.bookingModel(unknownTime,'2098-12-15',new Date('2098-12-14T16:01:00Z'))).records.find(r=>r.id==='requirement:rail').state,'availability','Unknown/unverified time becomes a check on opening date, not a promise of availability');
}
// A tab left open across midnight must use the current trip-local date, not the
// localDate captured when the app was first loaded.
ctx.Date=class extends Date{constructor(...args){super(...(args.length?args:['2098-12-14T16:30:00Z']));}};
ctx.activeTrip={key:'example',timezone:'Asia/Singapore'};
assert.equal(ctx.bookingToday(),'2098-12-15');
assert.equal(plain(ctx.bookingModel(data)).records.find(r=>r.id==='requirement:rail').state,'availability');
ctx.activeTrip.timezone='America/Los_Angeles';
assert.equal(ctx.bookingToday(),'2098-12-14');
assert.equal(plain(ctx.bookingModel(data)).records.find(r=>r.id==='requirement:rail').state,'waiting');
ctx.Date=Date;ctx.activeTrip={key:'example'};
for(const [status,state]of [['partial','partial'],['pending_confirmation','confirmation'],['decision_pending','decision'],['optional','optional']]){
 const other=fixture();other.sections.bookingChecklist.items[0].status=status;assert.equal(plain(ctx.bookingModel(other,'2098-12-01')).records.find(r=>r.flight?.number==='XY101').state,state);
}
const multi=fixture();multi.sections.bookingChecklist.items.push({...multi.sections.bookingChecklist.items[2],id:'room-two',status:'confirmed'});
schema.bookingRecords(multi,'example');const hotels=plain(ctx.bookingModel(multi,'2098-12-01')).records.filter(r=>r.kind==='hotel');assert.equal(hotels.length,1);assert.equal(hotels[0].state,'partial');assert.equal(hotels[0].items.length,2);
const returnStay=fixture();returnStay.days.push({date:'2099-01-03',lodging:'Other Hotel',stops:[]},{date:'2099-01-04',lodging:'Example Hotel — PREPAID',stops:[]});returnStay.sections.stays['Other Hotel']={nameZh:'其他酒店'};returnStay.sections.bookingChecklist.items.push({...returnStay.sections.bookingChecklist.items[2],id:'return-stay',date:'2099-01-04',record:{kind:'stay',stay:'Example Hotel',date:'2099-01-04'}});schema.bookingRecords(returnStay,'example');assert.equal(plain(ctx.bookingModel(returnStay)).records.filter(r=>r.kind==='hotel').length,3,'Returning to a hotel is a distinct period');
const gap=fixture();delete gap.days[0].lodging;const gaps=plain(ctx.bookingModel(gap)).records.filter(r=>r.kind==='coverage');assert.equal(gaps.length,1);assert.equal(gaps[0].attention,'review');assert.equal(gaps[0].state,'unknown','Missing coverage never asserts a booking is absent');gap.sections.itineraryRules={dayZero:{date,longHaulRedEye:true}};assert.equal(plain(ctx.bookingModel(gap)).records.filter(r=>r.kind==='coverage').length,0,'Explicit long-haul red-eye exception');
const reordered=fixture();reordered.sections.bookings.flights.reverse();assert.deepEqual(plain(ctx.bookingModel(reordered)).records.filter(r=>r.kind==='flight').map(r=>r.flight.number),['XY101','XY102'],'Same-date flights sort by recorded departure');
// Missing dates follow dated records; equal times retain source order.
const chronological=fixture();chronological.days=[];chronological.sections.bookings.flights=[];
chronological.sections.bookingChecklist.items=[
 {id:'undated',status:'booking_required'},
 {id:'later-urgent',date:'2099-01-03',status:'booking_required',deadline:'2098-01-01'},
 {id:'earlier-booked',date:'2099-01-01',status:'confirmed'},
 {id:'same-day-first',date:'2099-01-03',status:'confirmed'},
 {id:'undated-second',status:'confirmed'}
].map(item=>({...item,category:'other',name:pair(item.id)}));
const chronologicalBefore=JSON.stringify(chronological);
assert.deepEqual(plain(ctx.bookingModel(chronological)).other.map(r=>r.items[0].id),['earlier-booked','later-urgent','same-day-first','undated','undated-second']);
assert.equal(JSON.stringify(chronological),chronologicalBefore);
const ampm=fixture();ampm.sections.bookings.flights[0].time='12:10 pm';ampm.sections.bookings.flights[1].time='9:00 am';
assert.deepEqual(plain(ctx.bookingModel(ampm)).records.filter(r=>r.kind==='flight').map(r=>r.flight.number),['XY102','XY101']);
const missingTime=fixture();missingTime.sections.bookings.flights=[{...missingTime.sections.bookings.flights[0],time:undefined},{...missingTime.sections.bookings.flights[1],time:'10:00'},{...missingTime.sections.bookings.flights[0],number:'XY103',time:'08:00'}];
assert.deepEqual(plain(ctx.bookingModel(missingTime)).records.filter(r=>r.kind==='flight').map(r=>r.flight.number),['XY103','XY102','XY101'],'Timed flights remain chronological around a missing departure time');
const unsortedStays=fixture();unsortedStays.days.reverse();
assert.deepEqual(plain(ctx.bookingModel(unsortedStays)).records.filter(r=>r.kind==='hotel').map(r=>r.date),['2099-01-01','2099-01-02'],'Accommodation is ordered by check-in, even with unsorted source periods');
const unlinked=fixture();delete unlinked.sections.bookingChecklist.items[0].record;
assert.throws(()=>schema.bookingRecords(unlinked,'example'),/Missing booking record link/);
assert.equal(plain(ctx.bookingModel(unlinked)).findings[0].kind,'missing-link','Unlinked requirements do not disappear through fuzzy name/date matching');
for(const mutate of [
 x=>x.sections.bookingChecklist.items[0].record.number='XY999',
 x=>x.sections.bookingChecklist.items[0].record.kind='stay',
 x=>x.sections.bookingChecklist.items[0].record.date='2099-01-02',
 x=>x.sections.bookingChecklist.items[2].record.stay='Unknown hotel',
 x=>x.sections.bookingChecklist.items[2].record.date='2099-01-02',
 x=>x.sections.bookings.flights.push(x.sections.bookings.flights[0]),
 x=>x.sections.bookingChecklist.recordLinks='optional'
]){const bad=fixture();mutate(bad);assert.throws(()=>schema.bookingRecords(bad,'example'));}
const typo=fixture();typo.sections.bookingChecklist.items[0].record.unexpected='bad';assert.throws(()=>schema.sectionKeys(typo.sections,'example'),/Unsupported Website Data field/);
const exported=projectExport({registry:[],trips:{example:data}});assert.deepEqual(exported.trips.example.sections.bookingChecklist.items[0].record,data.sections.bookingChecklist.items[0].record);
const removed=structuredClone(exported);delete removed.trips.example.sections.bookingChecklist.recordLinks;assert.throws(()=>enforcePreservation(compareItineraries(exported,removed)),/Unapproved itinerary/);
const removedLink=structuredClone(exported);delete removedLink.trips.example.sections.bookingChecklist.items[0].record;assert.throws(()=>enforcePreservation(compareItineraries(exported,removedLink)),/Unapproved itinerary/);
for(const lang of ['en','zh-Hans']){
 ctx.document.documentElement.lang=lang;const ui={onlyAttention:false,initialized:false,openCategories:new Set(),details:new Map()};
 const markup=ctx.bookingSectionsMarkup(model,ui);
 assert.equal((markup.match(/data-booking-category=/g)??[]).length,4);
 assert.equal((markup.match(/data-booking-record="flight:/g)??[]).length,2);
 assert.equal((markup.match(/data-booking-record="stay:/g)??[]).length,1);
 assert.deepEqual([...markup.matchAll(/data-booking-category="([^"]+)"/g)].map(match=>match[1]),['flights','accommodation','transport','activities'],'Categories stay in their usual order; trip chronology sorts items within them');
 assert.equal((markup.match(/data-booking-record="requirement:rail"/g)??[]).length,1,'Future-sale cards appear exactly once');
 const doc=new JSDOM(markup).window.document;
 assert.ok(doc.querySelector('[data-booking-category="transport"] [data-booking-record="requirement:rail"]'),'Future-sale train stays inside Transport');
 assert.equal(doc.querySelector('[data-booking-secondary="waiting"]'),null);
 assert.ok(ui.openCategories.has('accommodation')&&ui.openCategories.has('activities'));
 assert.ok(!ui.openCategories.has('flights')&&!ui.openCategories.has('transport'));
 assert.match(markup,/is-unresolved[^>]*data-booking-record="stay:/);
 assert.doesNotMatch(markup,/data-booking-record="requirement:one"|data-booking-record="requirement:stay"/);
 assert.match(markup,/data-booking-requirement="one"/);assert.match(markup,/data-booking-requirement="cancelled"/);
 ui.onlyAttention=true;const filtered=ctx.bookingSectionsMarkup(model,ui);
 assert.doesNotMatch(filtered,/data-booking-record="flight:/);assert.doesNotMatch(filtered,/data-booking-record="requirement:rail"/);
 assert.doesNotMatch(filtered,/data-booking-secondary="waiting"/,'No separate future-sale disclosure in either view');
 assert.match(filtered,/data-booking-record="stay:/);assert.match(filtered,lang==='en'?/Only show bookings needing attention/:/只看待处理预订/);
 assert.match(markup,/role="switch" data-booking-attention aria-checked="false"/);
 assert.match(filtered,/role="switch" data-booking-attention aria-checked="true"/);
 assert.doesNotMatch(filtered,/data-booking-category="flights"|data-booking-category="transport"/,'Attention view hides categories with no tasks');
 assert.match(markup,/Finance unchanged/);
 const within=structuredClone(mixedModel);
 const sale=within.records.find(record=>record.id==='requirement:rail');
 const car=within.records.find(record=>record.id==='requirement:car');
 within.records.push({...car,id:'requirement:confirmed-transport',state:'booked',attention:null,items:[{...car.items[0],id:'confirmed-transport',status:'confirmed'}]});
 within.records.reverse();
 const withinBefore=JSON.stringify(within),withinDoc=new JSDOM(ctx.bookingSectionsMarkup(within,{onlyAttention:false,initialized:false,openCategories:new Set(),details:new Map()})).window.document;
 assert.deepEqual([...withinDoc.querySelectorAll('[data-booking-category="transport"] [data-booking-record]')].map(node=>node.dataset.bookingRecord),['requirement:later-ferry','requirement:rail','requirement:confirmed-transport','requirement:car'],'Each widget follows travel date; same-date ties preserve input order');
 assert.match(withinDoc.querySelector('[data-booking-record="'+sale.id+'"] small').textContent,lang==='en'?/Not on sale yet/:/尚未开售/,'Future-sale status remains visible');
 assert.equal(JSON.stringify(within),withinBefore,'Rendering does not reorder or alter the source/model');

}
// Category icons provide context once; nested hotels keep only their disclosure marker.
for(const lang of ['en','zh-Hans']){
 ctx.document.documentElement.lang=lang;
 const item={id:'payment-note',name:pair('Example stay'),notes:['Itinerary explicitly states prepaid.','行程注明已预付。']};
 const record={kind:'hotel',period:{first:data.days[0],last:data.days[1]},items:[item],state:'booked'};
 const beforeNote=JSON.stringify(record);
 const card=ctx.bookingStayCard(record,'');
 assert.doesNotMatch(card.split('</summary>')[0],/data-icon="bed"/,'Nested stay does not repeat its category icon');
 const note=ctx.bookingRequirementDetails(item,record);
 assert.doesNotMatch(note,/explicitly states prepaid|行程注明已预付/,'A fully repeated payment sentence adds no extra paragraph');
 assert.match(note,/data-booking-requirement="payment-note"/,'Stable requirement identity is preserved');
 const unique={...item,notes:['Itinerary explicitly states prepaid. Arrive before 18:00.','行程注明已预付。请于18:00前抵达。']};
 assert.match(ctx.bookingRequirementDetails(unique,record),lang==='en'?/Arrive before 18:00/:/18:00前抵达/,'Mixed notes retain useful conditions');
 const uncertain={...item,notes:['Prepaid status is unconfirmed.','预付状态尚未确认。']};
 assert.match(ctx.bookingRequirementDetails(uncertain,record),lang==='en'?/unconfirmed/:/尚未确认/,'Never suppress uncertainty');
 const noPayment={...record,period:{...record.period,first:{...record.period.first,lodging:'Example Hotel'}}};
 assert.match(ctx.bookingRequirementDetails(item,noPayment),lang==='en'?/explicitly states prepaid/:/行程注明已预付/,'Do not discard a note absent a matching recorded payment state');
 assert.equal(JSON.stringify(record),beforeNote,'Presentation preserves notes and all source fields');
 const ui={onlyAttention:false,initialized:false,openCategories:new Set(),details:new Map()};
 const category=ctx.bookingSectionsMarkup({records:[record],other:[],history:[],findings:[]},ui).split('data-booking-category="accommodation"')[1].split('</details></div></details>')[0];
 assert.equal((category.match(/data-icon="bed"/g)||[]).length,1,'Accommodation supplies one bed icon for its nested stays');
}
// Whole-clause dedup keeps the room, cancellation, access and supplier conditions.
{
 const savedStayFor=ctx.stayFor,savedTripData=ctx.tripData;
 const first={date:'2099-01-01',lodging:'Example Hotel — PREPAID'},last={date:'2099-01-04',lodging:first.lodging};
 const stay={checkIn:'14:00',checkOut:'12:00'};
 ctx.tripData={sections:{stays:{},bookings:{}}};ctx.stayFor=()=>stay;
 const record={kind:'hotel',period:{first,last},items:[]};
 const examples=[
  ['Two Superior Queen rooms, prepaid, 1–2 Jan. Check-in from 14:00, checkout by 12:00. No meals included. Free cancellation before 18:00 on 31 Dec, local time. Confirm elevator access with the hotel. Confirm13:45 luggage drop; check in only if a room is ready, standard check-in14:00.',
   '两间高级大床房，已预付。14:00后入住，12:00前退房，不含餐。12月31日18:00前可免费取消；请与酒店确认电梯。确认13:45可寄存行李；有房再办理入住，标准入住14:00。'],
  ['1–5 Jan · two Business Queen rooms prepaid via Trip.com. Check in from 14:00; check out by 12:00. Free cancellation before 18:00 on 31 Dec. High floor, near lift and adjacent rooms requested, subject to availability. Two 3GB/5-day mainland China eSIMs included.',
   '两间商务大床房，已在Trip.com预付。14:00起入住，12:00前退房。12月31日18:00前可免费取消。已申请高楼层、近电梯及相邻房间，视供应而定。含两份中国大陆3GB／5天eSIM。'],
  ['Two Cozy Queen rooms, four nights, prepaid. Two 3GB/5-day mainland China eSIMs included. Window, near lift and adjacent rooms requested, not guaranteed.',
   '两间舒适大床房，四晚，已预付。含两份中国大陆3GB/5天eSIM。已申请有窗、近电梯及相邻房间，未保证。']
 ];
 const sourceBefore=JSON.stringify({record,stay,examples});
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;const language=lang==='en'?0:1;
  const outputs=examples.map(note=>ctx.bookingStayNote(note[language],record));
  assert.doesNotMatch(outputs[1],/14:00|12:00/,'A fact-only timing sentence is removed in both languages');
  assert.equal(outputs[2],examples[2][language],'Mixed room/night/payment sentences remain whole');
  const pure=lang==='en'?'Check-in from 14:00, check-out by 12:00. Four nights, prepaid.':'14:00起入住，12:00前退房。四晚，已预付。';assert.equal(ctx.bookingStayNote(pure,record),'','Sentences containing only matching independent facts are removed');
  const unknown=lang==='en'?'Once the desk agrees, check-in from 14:00. Subject to confirmation, check-in from 14:00. A new unknown qualifier, prepaid.':'柜台同意后，14:00起入住。须再次核实，14:00起入住。新的未知条件，已预付。';assert.equal(ctx.bookingStayNote(unknown,record),unknown,'Unknown qualifiers cannot leave orphan clauses');
  for(const [index,expected]of [lang==='en'?['Superior Queen rooms','No meals included','Confirm elevator access','Confirm13:45 luggage drop','check in only if a room is ready']:['高级大床房','不含餐','确认电梯','13:45可寄存行李','有房再办理入住'],lang==='en'?['Business Queen rooms prepaid via Trip.com','18:00 on 31 Dec','High floor, near lift and adjacent rooms requested, subject to availability','Two 3GB/5-day mainland China eSIMs included']:['商务大床房','已在Trip.com预付','18:00前可免费取消','高楼层、近电梯及相邻房间，视供应而定','3GB／5天eSIM'],lang==='en'?['Cozy Queen rooms','3GB/5-day','Window, near lift and adjacent rooms requested, not guaranteed']:['舒适大床房','3GB/5天','有窗、近电梯及相邻房间，未保证']].entries())for(const fact of expected)assert.ok(outputs[index].includes(fact),'Retain '+fact);
  assert.doesNotMatch(outputs.join(' '),/[,，;；][。.]|[,，;；]$/,'Removing final fact clauses leaves clean punctuation');
  const uncertainty=lang==='en'?'Check-in from 15:00. Check-out by 11:00. Prepaid status is unconfirmed. Four nights requested. Check-in from 14:00 subject to availability.':'15:00起入住，11:00前退房。预付状态尚未确认。四晚待确认。14:00起入住须视供应而定。';
  assert.equal(ctx.bookingStayNote(uncertainty,record),uncertainty,'Conflicting clocks, qualifiers and uncertain facts remain exact');
  const known=lang==='en'?'Check-in from 14:00. Check-out by 12:00.':'14:00起入住，12:00前退房。';
  delete stay.checkIn;delete stay.checkOut;assert.equal(ctx.bookingStayNote(known,record),known,'Absent displayed fields cannot hide notes');stay.checkIn='14:00';stay.checkOut='12:00';
  const conditional=lang==='en'?'If confirmed, prepaid. Pending supplier confirmation, four nights. If approved, check-in from 14:00. Subject to availability, four nights. Not confirmed, prepaid.':'若确认，已预付。待确认，四晚。如果获批，14:00起入住。视供应而定，四晚。未保证，已预付。';assert.equal(ctx.bookingStayNote(conditional,record),conditional,'A sentence-level condition or uncertainty must not lose its scoped fact');
  const wrongNights=lang==='en'?'Three nights.':'三晚。';assert.equal(ctx.bookingStayNote(wrongNights,record),wrongNights,'A different duration is not discarded');
  stay.cost={currency:'SGD',totalMinor:-1,travellers:4,nights:4};const payment=lang==='en'?'Prepaid.':'已预付。';assert.equal(ctx.bookingStayNote(payment,record),payment,'Invalid cost suppresses the shared payment line, so retain its note');delete stay.cost;
  const unknownPayment={...record,period:{...record.period,first:{...first,lodging:'Example Hotel'}}};assert.equal(ctx.bookingStayNote(payment,unknownPayment),payment,'Unknown payment cannot establish duplication');
  stay.bookingHotel=true;ctx.tripData.sections.bookings.hotel={checkIn:'1 Jan 2099 · from 15:00',checkInZh:'2099年1月1日 · 15:00起',checkOut:'5 Jan 2099 · by 11:00',checkOutZh:'2099年1月5日 · 11:00前'};
  assert.equal(ctx.bookingStayNote(known,record),known,'Linked hotel timing overrides stay timing exactly as the shared widget does');delete stay.bookingHotel;
  assert.equal(ctx.bookingStayNote(known,{kind:'requirement'}),known,'Unlinked requirements keep their notes');
 }
 assert.equal(JSON.stringify({record,stay,examples}),sourceBefore,'Rendering does not alter any source clause or standard field');
 ctx.stayFor=savedStayFor;ctx.tripData=savedTripData;
}
assert.match(html,/\.booking-requirement-notes:empty\{display:none\}/,'Empty note wrapper leaves no separator or vertical gap');
// Persist category, nested card, secondary and filter state across re-renders/trips.
const ui=ctx.bookingUi();ui.onlyAttention=true;
const flightDetails=[{open:true},{open:false}];const category={open:false,dataset:{bookingCategory:'accommodation'}};
ctx.panel.querySelectorAll=selector=>selector==='[data-booking-category]'?[category]:selector==='[data-booking-record]'?[{dataset:{bookingRecord:'flight:a'},querySelectorAll:()=>flightDetails}]:[{dataset:{bookingSecondary:'spending'},open:true}];
ctx.captureBookingState();assert.equal(ui.details.get('flight:a/0'),true);assert.equal(ui.details.get('flight:a/1'),false);assert.equal(ui.details.get('secondary/spending'),true);assert.equal(ui.onlyAttention,true);
flightDetails[0].open=false;ctx.restoreBookingState();assert.equal(flightDetails[0].open,true);assert.equal(flightDetails[1].open,false);
ctx.activeTrip={key:'other'};assert.equal(ctx.bookingUi().onlyAttention,false);ctx.activeTrip={key:'example'};assert.equal(ctx.bookingUi().onlyAttention,true);
assert.doesNotMatch(source('bookings'),/bookingChecklist\(|accommodationCards\(|Transport notes to review/,'No parallel full checklist or duplicate accommodation stack');
assert.match(source('changeLanguage'),/bookings\(false\)/,'Language changes retain booking scroll position');
console.log('Booking sections passed: explicit identities, same-date flights, stay coverage, partial/cancelled/missing/waiting states, bilingual categories/filter, state preservation, strict schema/export/privacy boundaries and preservation. Browser geometry remains separate.');
