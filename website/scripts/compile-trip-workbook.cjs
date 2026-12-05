// Isolated, read-only workbook preview. This is not a production source cutover.
const assert = require('node:assert/strict');
const {read} = require('./trip-workbook-demo.cjs');
const {projectExport} = require('./export-policy.cjs');
const {checkPrivacy} = require('./privacy-check.cjs');
const pair = (row, en, zh) => [row[en], row[zh]];
const types = {flight:['Flight','航班'],transfer:['Transfer','接送'],rest:['Rest','休息'],attraction:['Visit','参观'],lunch:['Food','用餐'],dinner:['Food','用餐'],hotel_return:['Stay','住宿'],check_out:['Stay','住宿']};
const themeLabels = {customs:['Culture and customs','文化与习俗'],architecture:['Architecture','建筑'],history:['History','历史'],geography:['Geography','地理'],food:['Food','美食'],attractions:['Attractions','景点']};
const clockEnd = (start, minutes) => { const n=Number(start.slice(0,2))*60+Number(start.slice(3))+minutes; return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'); };
function compile(tabs, {retrievedAt,sharedProfiles,coordinates,origins,backupOptions=[],lunchChoices=[],foodShortlist,flightServices={}} = {}) {
  const membership=sharedProfiles?require('./registry-users.cjs').join(tabs,sharedProfiles):null;
  if(membership)tabs=membership.tabs;
  const model=read(tabs), t=model.tables;
  const settings=new Map();
  for(const row of tabs['Trip setup'].slice(1)) {assert.ok(!settings.has(row[0]),'Duplicate trip setting');settings.set(row[0],row[1]);}
  const settingNames=new Set(['Trip code','Trip name','Trip name (中文)','Home airport','Default timezone','Languages','Source format','Images','Pre-trip connection','Quiz themes','Data feed endpoint','Quiz results endpoint','Dinner votes endpoint','Lunch votes endpoint','Schedule editor endpoint','Food travel evidence','Shared expenses currency','Shared expenses endpoint']);
  for(const key of settings.keys())assert.ok(settingNames.has(key),'Unknown trip setting');
  assert.ok(settings.get('Food travel evidence')===undefined||['verified','synthetic-demo'].includes(settings.get('Food travel evidence')),'Invalid food travel evidence policy');
  const code=settings.get('Trip code'), name=settings.get('Trip name'), nameZh=settings.get('Trip name (中文)'), timezone=settings.get('Default timezone');
  assert.ok(code && name && nameZh && timezone,'Missing bilingual trip setup');
  new Intl.DateTimeFormat('en',{timeZone:timezone});
  assert.ok(Number.isFinite(Date.parse(retrievedAt)),'Invalid preview read timestamp');
  const places=new Map(t.Places.map(p=>[p['Place ID'],p]));
  const people=new Map(t.Participants.map(p=>[p['Participant ID'],p]));
  const flights=new Map(t.Flights.map(f=>[f['Flight ID'],f]));
  const docs=new Map(t.Documents.map(d=>[d['Document ID'],d]));
  const groups=new Map([['all',[...people.keys()]]]);
  assert.deepEqual(tabs.Groups[0],['Group','Participant ID']);
  for(const [group,person] of tabs.Groups.slice(1)) {
    assert.ok(['parents','couple'].includes(group)&&people.has(person),'Unknown group/person');
    const members=groups.get(group)??[]; assert.ok(!members.includes(person),'Duplicate group member'); members.push(person); groups.set(group,members);
  }
  for(const event of model.events)assert.ok(groups.has(event.Party),'Unprepared event party');
  const trip={days:[],sections:{overview:{title:[name,nameZh],mapProvider:'google',flightPortraits:'required',participants:t.Participants.map(p=>({id:p['Participant ID'],name:pair(p,'Name','姓名'),...(p['Portrait asset']?{image:p['Portrait asset']}:{})}))},route:{},arrival:{},stays:{},bookings:{flights:[]}},images:{},schedules:{}};
  if(backupOptions.length)trip.sections.overview.backupOptions=backupOptions;
  for(const [setting,key]of [['Data feed endpoint','dataFeed'],['Dinner votes endpoint','dinnerVoting'],['Lunch votes endpoint','lunchVoting'],['Schedule editor endpoint','scheduleEditor']])if(settings.get(setting))trip.sections.overview[key]={endpoint:settings.get(setting)};
  if(settings.get('Shared expenses endpoint'))assert.ok(settings.get('Shared expenses currency'),'Shared expenses endpoint requires a currency');
  if(settings.has('Shared expenses currency'))trip.sections.overview.sharedExpenses={currency:settings.get('Shared expenses currency'),...(settings.get('Shared expenses endpoint')?{endpoint:settings.get('Shared expenses endpoint')}:{})};
  for(const media of t.Media)trip.images[media['Asset ID']]={path:media.URL,alt:pair(media,'Alt','替代文字'),credit:media.Credit,source:media['Source URL']};
  const costByStay=new Map(model.costs.map(c=>[c.stayId,c.cost]));
  for(const stay of t.Stays) {
    const place=places.get(stay['Place ID']);
    assert.ok(!Object.hasOwn(trip.sections.stays,place.Name),'Ambiguous stay name');
    trip.sections.stays[place.Name]={nameZh:place['名称'],displayName:pair(place,'Name','名称'),address:[place.Address,place['地址']].filter(Boolean),checkIn:stay['Check-in time'],checkOut:stay['Check-out time'],...(costByStay.has(stay['Stay ID'])?{cost:costByStay.get(stay['Stay ID'])}:{})};
  }
  for(const f of t.Flights) {
    const from=places.get(f['From place']), to=places.get(f['To place']);
    const record={date:f['Departure ISO'].slice(0,10),label:f['Departure ISO'].slice(0,10),number:f.Number,route:from.Name+' → '+to.Name,routeZh:from['名称']+' → '+to['名称'],time:f['Departure ISO'].slice(11,16)+'–'+f['Arrival ISO'].slice(11,16),travellers:[]};
    if(flightServices[f['Flight ID']])record.checkInUrl=flightServices[f['Flight ID']];
    if(!model.events.some(e=>e['Flight ID']===f['Flight ID']))record.scope='pre-trip';
    for(const group of t['Flight Groups'].filter(g=>g['Flight ID']===f['Flight ID']))for(const p of t.Passengers.filter(p=>p['Group ID']===group['Group ID'])) {
      const person=people.get(p['Participant ID']), ticket=docs.get(p['Ticket document']);
      assert.ok(!ticket||ticket.Category==='ticket','Passenger document is not a ticket');
      record.travellers.push({id:person['Participant ID'],en:person.Name,zh:person['姓名'],bookingCode:group.Reference,...(p.Seat?{seat:p.Seat}:{}),...(p.Cabin?{cabin:p.Cabin}:{}),...(ticket?.URL?{ticket:ticket.URL}:{})});
    }
    trip.sections.bookings.flights.push(record);
  }
  const articleLocations=new Map(),eventLocations=new Map();
  const dayRows=[...t.Days].sort((a,b)=>a.Date.localeCompare(b.Date));
  for(const [index,d] of dayRows.entries()) {
    if(index)assert.equal(Date.parse(d.Date)-Date.parse(dayRows[index-1].Date),86400000,'Nonconsecutive days');
    const stays=t.Stays.filter(s=>s['Check-in date']<=d.Date&&s['Check-out date']>d.Date);
    assert.ok(stays.length<=1,'Overlapping stays');
    const stay=stays[0], place=stay&&places.get(stay['Place ID']);
    const payment={prepaid:'PREPAID',pay_at_property:'PAY AT PROPERTY'}[stay?.Payment];
    const day={date:d.Date,dayNumber:index+1,label:new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(d.Date)),title:d.Heading,titleZh:d['标题'],summary:d.Summary,summaryZh:d['概览'],lodging:place?place.Name+(payment?' · '+payment:''):null,stops:[]};
    const route={overviewTitle:pair(d,'Heading','标题'),stops:[],...(d['Banner asset']?{illustration:d['Banner asset']}:{})};
    const events=model.events.filter(e=>e['Day ID']===d['Day ID']).sort((a,b)=>a.Order-b.Order);
    for(const e of events) {
      const p=places.get(e['Place ID']),f=flights.get(e['Flight ID']);
      const title=f?[f.Number+' '+places.get(f['From place']).Name+' → '+places.get(f['To place']).Name,f.Number+' '+places.get(f['From place'])['名称']+' → '+places.get(f['To place'])['名称']]:pair(p,'Name','名称');
      const span=e.start+'–'+(f?f['Arrival ISO'].slice(11,16):clockEnd(e.start,e.minutes));
      const stop={id:e['Event ID'],title:title[0],titleZh:title[1],type:types[e.Kind][0],typeZh:types[e.Kind][1],time:span,timeZh:span,note:e.Note,noteZh:e['备注']};
      day.stops.push(stop);
      const overlay={sourceOrder:day.stops.length,sourceId:e['Event ID'],timing:{start:e.start,minutes:e.minutes}};
      if(['lunch','dinner'].includes(e.Kind))overlay.meal=e.Kind;
      if(e.Party!=='all') {
        overlay.parallelGroup=e.Party;
        const members=groups.get(e.Party).map(id=>people.get(id));
        overlay.title=[title[0]+' · '+members.map(p=>p.Name).join(', '),title[1]+' · '+members.map(p=>p['姓名']).join('、')];
      }
      if(e.State==='optional')overlay.optional=true;
      const originalDay=origins?.get(e['Event ID']);
      if(originalDay||e.State==='skipped')overlay.scheduleState={originDate:originalDay?t.Days.find(day=>day['Day ID']===originalDay).Date:d.Date,skipped:e.State==='skipped'};
      if(e.State==='deferred') {
        trip.sections.planning=trip.sections.planning??{items:[]};
        trip.sections.planning.items.push({id:e['Event ID'],name:title,status:['Deferred','待安排'],reason:pair(e,'Note','备注').map(s=>s||'Deferred'),sourceId:e['Event ID'],proposedDate:d.Date});
        eventLocations.set(e['Event ID'],{section:'planning',id:e['Event ID']});continue;
      }
      if(e.Kind==='hotel_return') {
        const previous=events[events.indexOf(e)-1], from=places.get(previous?.['Place ID']);
        assert.ok(from,'Hotel return needs a preceding place');
        route.journey=route.journey??[];route.journey.push({id:e['Event ID'],placement:'end',title:[from.Name+' → '+p.Name,from['名称']+' → '+p['名称']],suggestedStart:e.start,suggestedArrival:clockEnd(e.start,e.minutes),...(e.Note&&e['备注']?{note:pair(e,'Note','备注')}:{}),legs:[{from:pair(from,'Name','名称'),to:pair(p,'Name','名称'),mode:['Travel','交通'],duration:[e.minutes+' min',e.minutes+' 分钟'],map:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.Name)}]});
        eventLocations.set(e['Event ID'],{date:d.Date,journey:e['Event ID']});continue;
      }
      const existing=(e.Kind==='lunch'?lunchChoices:t['Dinner Choices']).filter(c=>c['Event ID']===e['Event ID']);
      const choices=require('./food-shortlist.cjs').choices(foodShortlist,e,d['City ID'],d.Date,existing);
      if(choices.length){
        assert.ok(['lunch','dinner'].includes(e.Kind)&&e.Party==='all'&&!route[e.Kind],'Only one shared ballot per meal per day');
        const categories=new Map();
        for(const choice of choices){
          const place=places.get(choice['Place ID']),key=JSON.stringify(pair(choice,'Cuisine','菜系'));
          if(!categories.has(key))categories.set(key,[pair(choice,'Cuisine','菜系'),[]]);
          categories.get(key)[1].push({id:choice['Choice ID'],name:pair(place,'Name','名称'),dish:pair(choice,'Note','备注'),queue:['',''],source:place['Map URL']||'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place.Name)});
        }
        const scope=foodShortlist?.meals.get(e['Event ID']),origin=scope?.enabled?places.get(scope.origin):e.Kind==='lunch'?places.get(events[events.indexOf(e)-1]?.['Place ID']):p;assert.ok(origin,'Meal poll needs a prepared preceding location');
        route[e.Kind]={...(e.Kind==='lunch'?{meal:'lunch'}:{}),id:e['Event ID'],timing:{start:e.start,minutes:e.minutes},suggestedStart:e.start,origin:pair(origin,'Name','名称'),city:places.get(d['City ID']).Name,intro:pair(e,'Note','备注').every(v=>v.trim())?pair(e,'Note','备注'):(foodShortlist?.meals.get(e['Event ID'])?.intro??pair(e,'Note','备注')),directionLabel:['Find restaurant','查找餐厅'],groups:[...categories.values()]};
        if(e.Kind==='dinner'){eventLocations.set(e['Event ID'],{date:d.Date,dinner:e['Event ID']});continue;}
      }
      const placeArticles=t.Reading.filter(a=>a['Place ID']===e['Place ID']);
      const articles=placeArticles.filter(a=>!articleLocations.has(a['Article ID']));
      const photos=t.Photos.filter(ph=>placeArticles.some(a=>a['Article ID']===ph['Article ID'])).sort((a,b)=>a.Order-b.Order);
      if(articles.length) {
        overlay.guide={aboutExtended:[articles.map(a=>a.Title+'\n\n'+a.Body).join('\n\n'),articles.map(a=>a['标题']+'\n\n'+a['正文']).join('\n\n')],sources:articles.map(a=>({url:a['Source URL'],label:pair(a,'Title','标题')}))};
        for(const a of articles)if(!articleLocations.has(a['Article ID']))articleLocations.set(a['Article ID'],{section:'route '+d.Date,path:'/stops/'+route.stops.length+'/guide/aboutExtended',label:pair(a,'Title','标题')});
      }
      if(photos.length) { overlay.guide=overlay.guide??{}; overlay.guide.gallery=photos.map(ph=>({image:ph['Asset ID'],label:pair(ph,'Caption','说明'),kind:'illustration'})); }
      eventLocations.set(e['Event ID'],{date:d.Date,index:route.stops.length});route.stops.push(overlay);
    }
    trip.days.push(day);trip.sections.route[d.Date]=route;
  }
  for(const e of model.events){const original=origins?.get(e['Event ID']);if(original&&original!==e['Day ID']){const from=t.Days.find(d=>d['Day ID']===original).Date;trip.sections.route[from].scheduleAdjusted=true;trip.sections.route[e.date].scheduleAdjusted=true;}}
  // City-wide reading has no stop of its own. Keep it in the first day's
  // context disclosure, preserving the whole article, not invented subheadings.
  const unattached=t.Reading.filter(a=>!articleLocations.has(a['Article ID']));
  if(unattached.length) {
    const route=trip.sections.route[trip.days[0].date], stop=route.stops[0];stop.guide=stop.guide??{};
    stop.guide.aboutExtended=[0,1].map(lang=>[stop.guide.aboutExtended?.[lang],...unattached.map(a=>a[lang?'标题':'Title']+'\n\n'+a[lang?'正文':'Body'])].filter(Boolean).join('\n\n'));
    stop.guide.sources=[...(stop.guide.sources??[]),...unattached.map(a=>({url:a['Source URL'],label:pair(a,'Title','标题')}))];
    for(const a of unattached)articleLocations.set(a['Article ID'],{section:'route '+trip.days[0].date,path:'/stops/0/guide/aboutExtended',label:pair(a,'Title','标题')});
  }
  const banks=new Map();
  for(const q of t['Quiz Questions']) {
    const theme=q['Theme ID'], bank=banks.get(theme)??{id:'bank-'+theme,title:themeLabels[theme]??[theme,theme],questions:[]};
    bank.questions.push({id:q['Question ID'],prompt:pair(q,'Question','题目'),options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']].map(([en,zh])=>pair(q,en,zh)),answer:'ABCD'.indexOf(q.Answer),explanation:pair(q,'Explanation','解释'),source:articleLocations.get(q['Article ID'])});banks.set(theme,bank);
  }
  if(banks.size) {
    const values=[...banks.values()], [primary,...extra]=values;
    trip.sections.overview.quiz={...primary,...(extra.length?{versionIds:extra.map(b=>b.id)}:{}),themes:values.map(b=>({id:'theme-'+b.id,title:b.title,icon:b.title===themeLabels.food?'food':'book',questionIds:b.questions.map(q=>q.id)}))};
    trip.sections.quiz=Object.fromEntries(extra.map(b=>[b.id,b]));
  }
  if(settings.get('Quiz results endpoint')){assert.ok(trip.sections.overview.quiz,'Quiz results endpoint requires prepared quiz content');trip.sections.overview.quiz.sync={endpoint:settings.get('Quiz results endpoint')};}
  trip.sections.bookingChecklist={asOf:retrievedAt.slice(0,10),windowDatesAreEstimates:true,items:t.Reservations.map(r=>({id:r['Reservation ID'],category:r.Kind==='train'?'transport':'activities',name:pair(places.get(r['Place ID']),'Name','名称'),date:t.Days.find(d=>d['Day ID']===r['Day ID']).Date,status:r.Status==='not_booked'?'booking_required':r.Status==='confirmed'?'confirmed':'pending',bookingRequired:r.Required,notes:pair(r,'Note','备注'),...(r['Booking URL']?{bookingUrl:r['Booking URL']}:{})}))};
  if(coordinates?.size){
    const points=[];
    for(const [id,coordinate]of coordinates){
      const p=places.get(id),events=model.events.filter(e=>e['Place ID']===id&&!['skipped','deferred'].includes(e.State));
      const nights=t.Stays.filter(s=>s['Place ID']===id).reduce((sum,s)=>sum+(Date.parse(s['Check-out date'])-Date.parse(s['Check-in date']))/86400000,0);
      const dates=[...new Set(events.map(e=>t.Days.find(d=>d['Day ID']===e['Day ID']).Date))].sort();
      if(!dates.length||!['hotel','attraction','airport'].includes(p.Kind))continue;
      points.push({id,name:pair(p,'Name','名称'),latitude:coordinate.latitude,longitude:coordinate.longitude,status:coordinate.status,kind:p.Kind,nights,dates});
    }
    const ids=new Set(points.map(p=>p.id));
    const links=tabs['Travel links'].slice(1).filter(row=>row.some(v=>v!==''&&v!=null)).map(([from,to,day,minutes,mode,status,source])=>{
      const date=t.Days.find(d=>d['Day ID']===day)?.Date;
      assert.ok(places.has(from)&&places.has(to)&&date&&Number.isSafeInteger(Number(minutes))&&(Number(minutes)>0||status==='synthetic'&&Number(minutes)===0),'Invalid travel link reference or allowance');
      assert.ok(['walk','taxi','train','bus','ferry','flight'].includes(mode)&&['unverified','verified','expired','synthetic'].includes(status),'Invalid travel link mode or evidence status');
      assert.ok(new URL(source).protocol==='https:','Invalid travel link evidence URL');
      return {from,to,date,mode,verified:status==='verified'};
    }).filter(link=>ids.has(link.from)&&ids.has(link.to)&&points.find(p=>p.id===link.from).dates.includes(link.date)&&points.find(p=>p.id===link.to).dates.includes(link.date));
    if(points.length)trip.sections.overview.routeMap={points,links};
  }
  const data={updated:retrievedAt.slice(0,10),sourceVerifiedAt:retrievedAt,registry:[{key:'demo',code,name,nameZh,flag:'',timezone,href:'/demo/'}],pastTrips:[],trips:{demo:trip}};
  const output=projectExport(data);checkPrivacy(output,{includePublicFlightDetails:true});
  assert.equal(eventLocations.size,model.events.length,'Lost event during preview compilation');
  assert.equal(articleLocations.size,t.Reading.length,'Lost reading during preview compilation');
  const report={previewOnly:true,productionReady:false,events:eventLocations.size,flights:t.Flights.length,passengers:t.Passengers.length,stays:t.Stays.length,reservations:t.Reservations.length,articles:articleLocations.size,questions:t['Quiz Questions'].length,themes:banks.size,media:t.Media.length,photos:t.Photos.length,dinnerChoices:t['Dinner Choices'].length,lunchChoices:lunchChoices.length,shortlistRestaurants:foodShortlist?.candidates.length??0,shortlistMeals:[...(foodShortlist?.meals.values()??[])].filter(row=>row.enabled).length,limitations:['No shared Registry/People join yet','No live refresh or write-back service','Availability and travel links are unverified, so scheduling stays disabled','Placeholder document URLs are not real tickets','City-wide reading currently uses the arrival context disclosure','Dinner ballots use the shared component; shared saving still needs Google activation','Stay clocks and costs render; room counts remain source-only','Illustrations demonstrate galleries; no verified attraction photography','No actual expenditure source configured','Browser QA remains outstanding']};
  report.profileSource=membership?'registry-joined-staging':'legacy-trip-people';
  if(membership)report.limitations[0]='Shared user join tested; Registry Sheet write/read-back and production cutover remain pending';
  return {data:output,report,model,...(membership?{members:membership.members}:{})};
}
module.exports={compile};
