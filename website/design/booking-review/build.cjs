// Design review only. Synthetic content; reuses the application's exact CSS and
// flight/hotel renderers. Never reads Sheets or writes production dist output.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const template=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const fixture={updated:'2026-12-02',registry:[{key:'review',name:'Coastal journey · sample',nameZh:'海滨旅程 · 示例',timezone:'Asia/Shanghai'}],trips:{review:{days:[],images:{},sections:{overview:{mapProvider:'amap'},route:{},arrival:{},weather:{},stays:{},bookings:{flights:[]},finances:{currency:'SGD',byCategory:{Flights:200000,Accoms:64000,Activities:12000}}}}}};
const trip=fixture.trips.review;
trip.sections.bookings.flights=[
 {date:'2026-12-25',label:'25 Dec 2026',number:'XY201',route:'Singapore → Fuzhou',routeZh:'新加坡 → 福州',time:'07:00–11:40',travellers:[
  {en:'Alex',zh:'艾力',seat:'12A',cabin:'Economy',bookingCode:'DEMO01',ticket:'https://example.invalid/sample-ticket'},
  {en:'Sam',zh:'小森',cabin:'Economy',bookingCode:'DEMO01'},
  {en:'Robin',zh:'小林',seat:'12C',bookingCode:'DEMO02'},
  {en:'Taylor',zh:'小陶',seat:'12D',cabin:'Economy',bookingCode:'DEMO02'}]},
 {date:'2027-01-01',label:'1 Jan 2027',number:'XY202',route:'Xiamen → Singapore',routeZh:'厦门 → 新加坡',time:'15:00–19:00',travellers:[
  {en:'Alex',zh:'艾力',seat:'14A',cabin:'Economy',bookingCode:'DEMO03',ticket:'https://example.invalid/sample-ticket'},
  {en:'Sam',zh:'小森',seat:'14B',cabin:'Economy',bookingCode:'DEMO03',ticket:'https://example.invalid/sample-ticket'}]}
];
trip.sections.bookings.hotel={name:'Example Xiamen hotel',nameZh:'厦门示例酒店',checkIn:'from 14:00',checkInZh:'14:00起',checkOut:'by 12:00',checkOutZh:'12:00前',breakfast:'Breakfast included.',breakfastZh:'含早餐。'};
trip.sections.stays['Example Xiamen hotel']={nameZh:'厦门示例酒店',displayName:['Example Xiamen hotel','厦门示例酒店'],amenities:{breakfast:true,laundry:true,dryer:true,gym:false},cost:{currency:'SGD',totalMinor:64000,travellers:4,nights:4},address:['Example address, Xiamen','厦门示例地址'],bookingHotel:true};
const records=[
 {id:'outbound',category:'flights',kind:'flight',index:0,state:'booked',action:false},
 {id:'return',category:'flights',kind:'flight',index:1,state:'booked',action:false},
 {id:'fuzhou-stay',category:'accommodation',kind:'missing',state:'not_booked',action:true,title:['Fuzhou stay (1 night)','福州住宿（1晚）'],date:['25–26 Dec','12月25–26日'],body:['Hotel and confirmation still needed.','尚需确定酒店并收录预订确认。'],icon:'bed'},
 {id:'quanzhou-stay',category:'accommodation',kind:'missing',state:'not_booked',action:true,title:['Quanzhou stay (2 nights)','泉州住宿（2晚）'],date:['26–28 Dec','12月26–28日'],body:['Hotel and confirmation still needed.','尚需确定酒店并收录预订确认。'],icon:'bed'},
 {id:'xiamen-stay',category:'accommodation',kind:'hotel',state:'booked',action:false,date:['28 Dec–1 Jan','12月28日–1月1日']},
 {id:'train-one',category:'transport',kind:'missing',state:'waiting',action:false,title:['Fuzhou → Quanzhou','福州 → 泉州'],date:['26 Dec · Train','12月26日 · 火车'],body:['Expected opening: 12 Dec. Service and seats not selected.','预计12月12日开售，车次与座位尚未选择。'],icon:'train'},
 {id:'train-two',category:'transport',kind:'missing',state:'waiting',action:false,title:['Quanzhou → Xiamen','泉州 → 厦门'],date:['28 Dec · Train','12月28日 · 火车'],body:['Expected opening: 14 Dec. Service and seats not selected.','预计12月14日开售，车次与座位尚未选择。'],icon:'train'},
 {id:'island-ferry',category:'transport',kind:'missing',state:'waiting',action:false,title:['Gulangyu ferry','鼓浪屿渡轮'],date:['30 Dec · Return crossing','12月30日 · 往返'],body:['Expected opening: 20 Dec. Sailings not selected.','预计12月20日开售，航班尚未选择。'],icon:'boat'},
 {id:'museum',category:'activities',kind:'missing',state:'not_booked',action:true,title:['Example museum entry','示例博物馆门票'],date:['27 Dec · 4 travellers','12月27日 · 4位旅客'],body:['Entry requires a reservation. No confirmation recorded.','参观需要预约，尚未收录确认。'],icon:'attraction'},
 {id:'dinner',category:'activities',kind:'reservation',state:'booked',action:false,title:['Example dinner reservation','示例晚餐预订'],date:['28 Dec · 06:30pm · 4 travellers','12月28日 · 18:30 · 4位旅客'],body:['Table for four · sample reservation.','四人桌 · 示例预订。'],icon:'food'},
 {id:'garden',category:'activities',kind:'reservation',state:'onsite',action:false,title:['Example garden','示例花园'],date:['31 Dec · Optional','12月31日 · 可选'],body:['Buy on arrival; no advance reservation required.','现场购票，无需提前预约。'],icon:'attraction'}
];
const sections=[{key:'flights',name:['Flights','航班'],icon:'flight'},{key:'accommodation',name:['Accommodation','住宿'],icon:'bed'},{key:'transport',name:['Transport','交通'],icon:'train'},{key:'activities',name:['Activities & dining','活动与餐饮'],icon:'attraction'}];
const css=fs.readFileSync(path.join(__dirname,'review.css'),'utf8');
const runtime=fs.readFileSync(path.join(__dirname,'review.js'),'utf8');
function build(layout){
 const extra='\nconst reviewRecords='+JSON.stringify(records)+';\nconst reviewSections='+JSON.stringify(sections)+';\nconst reviewLayout='+JSON.stringify(layout)+';\n'+runtime;
 return template.replace('<title>Emilie Travel</title>','<title>Booking design review · Emilie Travel</title>')
  .replace(/<link rel="stylesheet" href="https:\/\/unpkg.com[^>]+>/,'').replace(/<script async src="https:\/\/unpkg.com[^>]+><\/script>/,'')
  .replace('</style>',css+'\n</style>').replace('__TRIP_SLUG__','review')
  .replace('<!--TRIP_DATA-->',JSON.stringify(fixture).replace(/</g,'\\u003c'))
  .replace('<!--FALLBACK-->','').replace(/\ninit\(\);\s*<\/script>/,extra+'\nreviewInit();\n</script>');
}
function writeReviews(target){
 const dest=path.resolve(target),privateRoot=path.join(root,'.private');
 assert.ok(dest.startsWith(privateRoot+path.sep),'Synthetic review output belongs in website/.private/');
 for(const layout of ['grouped','compact']){
  const dir=path.join(dest,layout);fs.mkdirSync(dir,{recursive:true,mode:0o700});fs.writeFileSync(path.join(dir,'index.html'),build(layout),{mode:0o600});
 }
 fs.mkdirSync(dest,{recursive:true,mode:0o700});fs.writeFileSync(path.join(dest,'index.html'),'<meta http-equiv="refresh" content="0;url=grouped/"><a href="grouped/">Open booking review</a>',{mode:0o600});
}
if(require.main===module){assert.ok(process.argv[2],'Pass a private output directory');writeReviews(process.argv[2]);console.log('Two synthetic booking mockups generated from shared application components. Browser QA remains separate.');}
module.exports={build,fixture,records,sections,writeReviews};
