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
const functions=['bookingCategory','bookingStayPeriods','bookingRecordState','bookingModel','bookingStateLabel','bookingDate','bookingRequirementDetails','bookingStayCard','bookingRecordCard','bookingUi','captureBookingState','bookingSectionsMarkup','restoreBookingState'];
const ctx=vm.createContext({Intl,Date,Map,Set,JSON,tripData:fixture(),trip:fixture().days,activeTrip:{key:'example'},localDate:'2098-12-01',document:{documentElement:{lang:'en'}},view:'bookings',panel:{querySelectorAll:()=>[]},
 local:(en,zh)=>ctx.document.documentElement.lang==='en'?en:zh,text:value=>Array.isArray(value)?ctx.document.documentElement.lang==='en'?value[0]:value[1]:value,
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
assert.equal(model.history.length,1);assert.equal(model.findings.length,0);
assert.equal(model.records.filter(r=>r.attention==='arrange').length,1,'Missing seats/tickets are not missing bookings');
assert.equal(JSON.stringify(data),before,'Model never mutates source');
assert.equal(ctx.bookingCategory('bus'),'transport');assert.equal(ctx.bookingCategory('buses'),'transport');
for(const current of ['2098-12-15','2098-12-16']){
 const rail=plain(ctx.bookingModel(data,current)).records.find(r=>r.id==='requirement:rail');assert.equal(rail.state,'availability');assert.equal(rail.attention,'review');
}
for(const [status,state]of [['partial','partial'],['pending_confirmation','confirmation'],['decision_pending','decision'],['optional','optional']]){
 const other=fixture();other.sections.bookingChecklist.items[0].status=status;assert.equal(plain(ctx.bookingModel(other,'2098-12-01')).records.find(r=>r.flight?.number==='XY101').state,state);
}
const multi=fixture();multi.sections.bookingChecklist.items.push({...multi.sections.bookingChecklist.items[2],id:'room-two',status:'confirmed'});
schema.bookingRecords(multi,'example');const hotels=plain(ctx.bookingModel(multi,'2098-12-01')).records.filter(r=>r.kind==='hotel');assert.equal(hotels.length,1);assert.equal(hotels[0].state,'partial');assert.equal(hotels[0].items.length,2);
const returnStay=fixture();returnStay.days.push({date:'2099-01-03',lodging:'Other Hotel',stops:[]},{date:'2099-01-04',lodging:'Example Hotel — PREPAID',stops:[]});returnStay.sections.stays['Other Hotel']={nameZh:'其他酒店'};returnStay.sections.bookingChecklist.items.push({...returnStay.sections.bookingChecklist.items[2],id:'return-stay',date:'2099-01-04',record:{kind:'stay',stay:'Example Hotel',date:'2099-01-04'}});schema.bookingRecords(returnStay,'example');assert.equal(plain(ctx.bookingModel(returnStay)).records.filter(r=>r.kind==='hotel').length,3,'Returning to a hotel is a distinct period');
const gap=fixture();delete gap.days[0].lodging;const gaps=plain(ctx.bookingModel(gap)).records.filter(r=>r.kind==='coverage');assert.equal(gaps.length,1);assert.equal(gaps[0].attention,'review');assert.equal(gaps[0].state,'unknown','Missing coverage never asserts a booking is absent');gap.sections.itineraryRules={dayZero:{date,longHaulRedEye:true}};assert.equal(plain(ctx.bookingModel(gap)).records.filter(r=>r.kind==='coverage').length,0,'Explicit long-haul red-eye exception');
const reordered=fixture();reordered.sections.bookings.flights.reverse();assert.deepEqual(plain(ctx.bookingModel(reordered)).records.filter(r=>r.kind==='flight').map(r=>r.flight.number),['XY101','XY102'],'Same-date flights sort by recorded departure');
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
 assert.ok(ui.openCategories.has('accommodation')&&ui.openCategories.has('activities'));
 assert.ok(!ui.openCategories.has('flights')&&!ui.openCategories.has('transport'));
 assert.match(markup,/is-unresolved[^>]*data-booking-record="stay:/);
 assert.doesNotMatch(markup,/data-booking-record="requirement:one"|data-booking-record="requirement:stay"/);
 assert.match(markup,/data-booking-requirement="one"/);assert.match(markup,/data-booking-requirement="cancelled"/);
 ui.onlyAttention=true;const filtered=ctx.bookingSectionsMarkup(model,ui);
 assert.doesNotMatch(filtered,/data-booking-record="flight:/);assert.doesNotMatch(filtered,/data-booking-record="requirement:rail"/);
 assert.match(filtered,/data-booking-record="stay:/);assert.match(filtered,lang==='en'?/Only show bookings needing attention/:/只看待处理预订/);
 assert.match(markup,/role="switch" data-booking-attention aria-checked="false"/);
 assert.match(filtered,/role="switch" data-booking-attention aria-checked="true"/);
 assert.doesNotMatch(filtered,/data-booking-category="flights"|data-booking-category="transport"/,'Attention view hides categories with no tasks');
 assert.match(markup,/Finance unchanged/);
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
