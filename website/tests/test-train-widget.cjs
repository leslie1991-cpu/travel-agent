const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('../itinerary-editor/node_modules/jsdom');
const schema=require('../scripts/website-schema.cjs'),{validate}=require('../scripts/train-bookings.cjs'),{checkPrivacy}=require('../scripts/privacy-check.cjs');
const script=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1];
function source(name){const m=new RegExp('^(?:async )?function '+name+'\\(','m').exec(script);assert.ok(m,name);const rest=script.slice(m.index+m[0].length),next=/^(?:(?:async )?function |const |let )/m.exec(rest);return script.slice(m.index,next?m.index+m[0].length+next.index:script.length);}
const pair=en=>[en,'中文'+en],date='2099-01-02';
const train={id:'example-rail',date,sourceId:'example-train-stop',number:'X101',route:'Origin station → Destination station',routeZh:'起点站 → 终点站',time:'08:40–09:00',status:'issued',notes:pair('Use original identification'),seatLayout:{seatGroups:[['A','C'],['D','F']]},travellers:['A','C','D','F'].map((letter,i)=>({id:'person-'+i,en:'Passenger '+i,zh:'旅客'+i,portrait:'portrait-'+i,carriage:'08',seat:'008'+letter,cabin:'First',bookingCode:i%2?'SECOND':'FIRST',status:'issued'}))};
const stop={id:train.sourceId,sourceId:train.sourceId,sourceOrder:1,title:pair('Train'),type:pair('Transfer'),note:pair('Retained boarding condition')};
const group={id:'hotel-transfer',placement:'before',sourceOrder:2,title:pair('Station to hotel'),legs:[{from:pair('Station'),to:pair('Hotel'),mode:pair('Car'),duration:pair('20 min')}],meals:[{id:'lunch',kind:'lunch',placement:'before',title:pair('Lunch retained'),note:pair('Keep meal'),timing:{start:'09:10',minutes:40}}]};
const fixture={days:[{date,stops:[stop]}],images:{},sections:{bookings:{trains:[train]},route:{[date]:{stops:[Object.fromEntries(Object.entries(stop).filter(([key])=>key!=='id'))],journey:[group]}}}};
const dom=new JSDOM('<body><button id="opener">Seat</button></body>'),document=dom.window.document;
dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new dom.window.Event('close'));};
const ctx=vm.createContext({Intl,Date,Map,Set,JSON,URL,document,tripData:fixture,trip:fixture.days,activeTrip:{key:'example'},localDate:'2098-12-01',
 local:(en,zh)=>document.documentElement.lang==='en'?en:zh,text:v=>Array.isArray(v)?document.documentElement.lang==='en'?v[0]:v[1]:v,
 bilingual:(en,zh)=>document.documentElement.lang==='en'?en:zh||en,esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;'),
 lineIcon:n=>'<i data-icon="'+n+'"></i>',formatTimes:v=>v,widgetHeading:v=>v,
 travellerIdentity:(id,name,portrait)=>'<span data-person="'+id+'" data-portrait="'+portrait+'">'+name+'</span>',
 readableParagraph:v=>v?'<p>'+ctx.text(v)+'</p>':'',documentLink:(name,url)=>'<a href="'+url+'">'+name+'</a>',participantImageFallback:()=>{},
 sourceLinks:()=>'',mapsButton:(label,url)=>url?'<a href="'+url+'">'+label+'</a>':'',externalUrl:v=>v,guideRestaurants:()=>'',
 stopPhoto:()=>null,canonicalStop:s=>s,bookedFlightForStop:()=>null,bookedHotelForStop:()=>null,dayStayForStop:()=>null,walkingDetails:()=>'',attractionGuide:()=>'',routeLeg:leg=>leg?'<aside>'+ctx.text(leg.note)+'</aside>':'',
 timelineMarker:()=>'',timelineTime:()=>'',journeyMeals:(g,p)=>g.meals.filter(m=>m.placement===p).map(m=>ctx.text(m.title)).join(''),journeyMap:()=>null,journeyReferenceLabel:()=>'',widgetAddressDetails:()=>false,timelineIcon:()=>'',
 timedStop:(title,time,body)=>'<div>'+title+body+'</div>'});
const names=['trainCabin','trainStatus','trainSeat','trainCarriage','trainPassenger','trainSeatLayout','trainSeatContent','openTrainSeats','trainForJourney','trainForStop','trainJourneyDetails','trainCards','bookingCategory','bookingStayPeriods','bookingWindowWaiting','bookingRecordState','bookingToday','compareBookingRecords','bookingModel','bookingStateLabel','bookingDate','bookingRequirementDetails','bookingRecordCard','routeStop','journeyGroups'];
vm.runInContext(names.map(source).join('\n'),ctx);
const before=JSON.stringify(fixture);
validate([train],fixture.sections);schema.sectionKeys(fixture.sections,'example');
for(const lang of ['en','zh-Hans']){
 document.documentElement.lang=lang;
 const markup=ctx.trainCards(date,train.id),parsed=new JSDOM(markup).window.document;
 assert.equal(parsed.querySelectorAll('.train-card').length,1);assert.equal(parsed.querySelectorAll('.train-passenger').length,4);assert.equal(parsed.querySelectorAll('button.action[disabled]').length,4);
 assert.doesNotMatch(markup,/data-flight-checkin|check-in|值机/);assert.equal((markup.match(lang==='en'?/Ticket issued/g:/已出票/g)||[]).length,1,'Identical passenger/record status displayed once');
 const indices=[...parsed.querySelectorAll('[data-seat-train]')].map(n=>Number(n.dataset.seatPassenger));assert.deepEqual(indices,[0,2,1,3],'Grouping retains original passenger indices');
 const popup=new JSDOM(ctx.trainSeatContent(train,0)).window.document;
 assert.deepEqual([...popup.querySelectorAll('.seat-person')].map(n=>n.dataset.seat),['8A','8C','8D','8F']);assert.equal(popup.querySelectorAll('.seat-group').length,2);assert.equal(popup.querySelectorAll('.seat-aisle').length,1);assert.equal(popup.querySelectorAll('[data-portrait]').length,4);
 assert.ok(ctx.trainSeatContent(train,0).includes(lang==='en'?'Row 8':'第 8 排'));
 const day=ctx.routeStop(stop,0,fixture.days[0]);assert.equal((day.match(/data-train-id=/g)||[]).length,1);assert.ok(day.includes(ctx.text(stop.note)));
 assert.equal(ctx.trainForJourney(date,group),undefined,'Station/hotel/lunch group never binds to rail by proximity');
 const adjacent=ctx.journeyGroups(fixture.sections.route[date],'before',2);assert.ok(adjacent.includes(ctx.text(group.meals[0].title)));assert.doesNotMatch(adjacent,/train-card/);
 const record=ctx.bookingModel().records.find(r=>r.kind==='train');assert.equal(record.state,'booked');assert.equal(record.attention,null);assert.equal((ctx.bookingRecordCard(record).match(/data-train-id=/g)||[]).length,1);
}
document.documentElement.lang='en';
for(const mutate of [t=>delete t.seatLayout,t=>delete t.travellers[0].carriage,t=>t.travellers[1].cabin='Second',t=>t.travellers.forEach(p=>p.cabin='Unknown')]){
 const t=structuredClone(train);mutate(t);assert.equal(ctx.trainSeatLayout(t,0),null);assert.match(ctx.trainSeatContent(t,0),/layout not verified/);assert.doesNotMatch(ctx.trainSeatContent(t,0),/class="seat-layout"/);
}
const other=structuredClone(train);other.travellers.push({...other.travellers[0],en:'Other carriage',carriage:'09'});validate([other],fixture.sections);assert.doesNotMatch(ctx.trainSeatContent(other,0),/Other carriage/);assert.match(ctx.trainSeatContent(other,4),/Other carriage/);
const linked=structuredClone(fixture);linked.sections.bookings.trains[0].journeyId=group.id;linked.sections.bookings.trains[0].sourceId='example-station-stop';linked.sections.route[date].stops.push({sourceOrder:2,sourceId:'example-station-stop'});validate(linked.sections.bookings.trains,linked.sections);
ctx.tripData=linked;const journeyMarkup=ctx.journeyGroups(linked.sections.route[date],'before',2,'Unique retained instruction');assert.equal((journeyMarkup.match(/train-card/g)||[]).length,1);assert.match(journeyMarkup,/Lunch retained/);assert.match(journeyMarkup,/Unique retained instruction/);assert.match(journeyMarkup,/20 min/);ctx.tripData=fixture;
const exactRail=structuredClone(linked),railGroup=exactRail.sections.route[date].journey[0];railGroup.title=pair('Unique platform guidance');railGroup.legs=[{from:['Origin station','起点站'],to:['Destination station','终点站'],mode:pair('Rail'),duration:pair('20 min'),note:pair('Retain gate caveat'),map:'https://example.org/rail-map'},{from:pair('Destination station'),to:pair('Taxi pickup'),mode:pair('Walk'),duration:pair('5 min'),note:pair('Retain exit guidance'),map:'https://example.org/exit-map'}];
ctx.tripData=exactRail;for(const lang of ['en','zh-Hans']){document.documentElement.lang=lang;const details=ctx.trainJourneyDetails(exactRail.sections.bookings.trains[0]);assert.ok(details.includes(ctx.text(railGroup.title)));assert.ok(!details.includes(ctx.bilingual(train.route,train.routeZh)),'Exact duplicate rail endpoints appear once in heading');assert.ok(details.includes(ctx.text(railGroup.legs[1].to)));assert.match(details,/rail-map/);assert.match(details,/exit-map/);assert.ok(details.includes(ctx.text(railGroup.legs[0].note)));assert.ok(details.includes(ctx.text(railGroup.legs[1].note)));}
document.documentElement.lang='en';ctx.tripData=fixture;const approach={...stop,leg:{note:pair('Retained approach connection')}};assert.match(ctx.routeStop(approach,0,fixture.days[0]),/Retained approach connection/,'Standalone trains retain preceding leg when no journey group renders');
const requirement={id:'rail',category:'train',date,status:'confirmed',record:{kind:'train',date,id:train.id},documents:[{name:pair('Receipt'),url:'https://example.org/receipt'}]};
const withChecklist=structuredClone(fixture);withChecklist.sections.bookingChecklist={recordLinks:'required',items:[requirement]};schema.bookingRecords(withChecklist,'example');const joined=ctx.bookingModel(withChecklist).records.find(r=>r.kind==='train');assert.equal(joined.items.length,1);const receipt=ctx.bookingRecordCard(joined);assert.match(receipt,/>Receipt<\/a>/);assert.equal((receipt.match(/data-missing="true"/g)||[]).length,4,'Receipt never supplies a passenger E-ticket');
for(const mutation of [r=>r.id='unknown',r=>r.date='2099-01-03',r=>r.number='X101']){const bad=structuredClone(withChecklist);mutation(bad.sections.bookingChecklist.items[0].record);assert.throws(()=>schema.bookingRecords(bad,'example'));}
const reserved=structuredClone(fixture);reserved.sections.bookings.trains[0].status='reserved';assert.equal(ctx.bookingModel(reserved).records.find(r=>r.kind==='train').state,'confirmation','A reservation does not imply ticket issue');
const missing=structuredClone(train);delete missing.number;delete missing.time;missing.travellers=[{}];ctx.tripData={...fixture,sections:{...fixture.sections,bookings:{trains:[missing]}}};const unavailable=ctx.trainCards();assert.match(unavailable,/Train number missing/);assert.match(unavailable,/Time missing/);assert.match(unavailable,/Carriage missing/);assert.match(unavailable,/Seat missing/);assert.match(unavailable,/Cabin missing/);assert.doesNotMatch(unavailable,/data-seat-train/);ctx.tripData=fixture;
for(const mutate of [t=>t.sourceId='unknown',t=>t.date='2099-01-03',t=>t.seatLayout.seatGroups=[['A','A']],t=>t.travellers[1].seat='008A',t=>t.travellers[0].passport='secret',t=>t.journeyId=group.id,t=>t.travellers[0].ticket='https://user:password@example.org/ticket']){const t=structuredClone(train);mutate(t);assert.throws(()=>validate([t],fixture.sections));}
const pub={trips:{example:fixture}};checkPrivacy(pub,{includePublicFlightDetails:true});assert.throws(()=>checkPrivacy(pub));
for(const key of ['passport','pin','metadata']){const p=structuredClone(pub);p.trips.example.sections.bookings.trains[0].travellers[0][key]=key==='metadata'?{value:'private'}:'private';assert.throws(()=>checkPrivacy(p,{includePublicFlightDetails:true}));}
const opener=document.getElementById('opener');opener.focus();ctx.openTrainSeats(0,0);let dialog=document.querySelector('dialog');assert.equal(dialog.getAttribute('aria-labelledby'),'train-seats-title');assert.ok(dialog.open);dialog.querySelector('[data-close-seats]').click();assert.equal(document.querySelector('dialog'),null);assert.equal(document.activeElement,opener);
ctx.openTrainSeats(0,0);dialog=document.querySelector('dialog');dialog.dispatchEvent(new dom.window.MouseEvent('click',{clientX:-1,clientY:-1}));assert.equal(document.querySelector('dialog'),null);
assert.equal(JSON.stringify(fixture),before,'Rendering and modal never change source');
console.log('Shared bilingual train widget/day/Bookings, explicit carriage-aware seats, missing fields, modal focus, schema and privacy passed. Native Escape and rendered geometry remain browser checks.');
