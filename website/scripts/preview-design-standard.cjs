// Synthetic review page built with the application's actual stylesheet and components.
// Does not read Sheets, trip snapshots, credentials or private documents.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function previewDesignStandard(template){
 const element=()=>({addEventListener(){},querySelectorAll(){return []},classList:{add(){},toggle(){}}});
 const document={documentElement:{lang:'en'},getElementById:element,querySelectorAll:()=>[],querySelector:element};
 const ctx=vm.createContext({document,URL,URLSearchParams,Intl,Date,AbortSignal,Map,setTimeout,clearTimeout,
  window:{matchMedia:()=>({matches:false})},localStorage:{getItem:()=>null},fetch:()=>Promise.reject(Error('Offline synthetic review'))});
 vm.runInContext(template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n'),ctx);
 const pair=(en,zh)=>[en,zh],variants={};
 const guide={about:pair('A historic riverside neighbourhood with merchant houses and quiet courtyards.','拥有商人民居与宁静庭院的历史滨河街区。'),
  aboutExtended:pair('Merchants once gathered along these lanes beside the old harbour. The surviving courtyards show how homes and shops shared the same narrow streets. Several buildings now host small exhibitions, while the riverside remains a useful place to pause between visits.','商人曾沿旧港口旁的巷道聚集。保留下来的庭院展现了民居与店铺如何共享狭窄街道。部分建筑如今设有小型展览，河边也适合参观间歇休息。'),
  facts:[pair('The lanes connect the harbour with the former market.','巷道连接港口与旧市场。'),pair('Traditional courtyards combine residential and commercial spaces.','传统庭院兼具居住与商业用途。')],
  highlights:[{label:pair('Waterside theatre','水边戏台'),description:pair('An intimate stage facing a courtyard pond.','面向庭院池塘的小型戏台。')},{label:pair('Merchant courtyard','商人庭院'),description:pair('A preserved house with a shaded inner garden.','内有遮荫花园的保留民居。')}],
  photoSpots:[pair('Look back from the bridge for the curve of the river.','从桥上回望河湾。')],
  shops:[{name:pair('Local craft workshop','本地手艺坊'),description:pair('Small handmade ceramics and printed textiles.','手工陶器与印花织品。')}],
  restaurants:[{name:pair('Market café','市场咖啡馆'),notes:pair('A seated lunch option beside the market entrance.','市场入口旁可坐下用餐的选择。')}],
  visitorInfo:{notes:pair('Some courtyards have separate admission; check the entrance notice.','部分庭院单独收费，请查看入口告示。')},
  tips:[pair('The quieter side lanes offer shaded breaks.','较安静的侧巷有遮荫休息处。')],verification:pair('Illustrative review content, not a travel recommendation.','仅为设计评审示例，并非旅行建议。')};
 ctx.fixture={days:Array.from({length:4},(_,i)=>({date:'2099-01-0'+(i+1),lodging:'Example Hotel — PREPAID',stops:[]})),schedules:{},images:{},sections:{route:{},
  stays:{'Example Hotel':{nameZh:'示例酒店',address:['12 Example Street, Example City','示例市示例街12号'],cost:{currency:'SGD',totalMinor:200000,travellers:4,nights:4},amenities:{laundry:true,dryer:true,gym:false,breakfast:null}}},
  bookings:{flights:[{number:'XY101',date:'2099-01-01',label:'1 Jan 2099',route:'Example Airport → Sample Airport',routeZh:'示例机场 → 样本机场',time:'09:00–12:00',travellers:[{en:'Alex',zh:'艾力',seat:'12A',cabin:'Business',bookingCode:'SYNTHETIC'},{en:'Sam',zh:'小森'}]}]}}};
 vm.runInContext("tripData=fixture;trip=fixture.days;activeTrip={key:'example',timezone:'Asia/Singapore'};",ctx);
 ctx.guide=guide;
 for(const language of ['en','zh-Hans']){
  document.documentElement.lang=language;
  variants[language]={
   attraction:vm.runInContext("timedStop(local('Historic riverside quarter','历史滨河街区'),'10:00',attractionGuide({...guide,about:undefined}),{description:text(guide.about),schedule:['10:00',90],type:'Attraction'})",ctx),
   flights:vm.runInContext('flightCards()',ctx),
   hotel:vm.runInContext("bookingStayCard({period:{first:trip[0],last:trip.at(-1)},state:'booked'},'')",ctx)
  };
 }
 const css=template.match(/<style>([\s\S]*?)<\/style>/)[1],payload=JSON.stringify(variants).replaceAll('<','\\u003c');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Design review · Emilie Travel</title><style>${css}</style></head><body><main>
 <header><h2 class="view-title">Design review</h2><p>Synthetic content · shared application components</p><div class="doc-actions"><button type="button" id="review-language">中文</button><button type="button" id="review-theme">Dark mode</button></div></header>
 <section><h3>Type hierarchy</h3><h2 class="view-title">Page title</h2><h3>Card heading</h3><h4>Subheading</h4><p>Body text — useful detail remains readable and consistent.</p><p class="guide-reference">Supporting text — context and verification.</p><small>Labels — dates, counts and compact actions.</small></section>
 <section><h3>Attraction guide</h3><div id="review-attraction" class="day-timeline plain-timeline"></div></section>
 <section><h3>Flight card</h3><div id="review-flights"></div></section>
 <section><h3>Accommodation ${'<span aria-hidden="true">'+vm.runInContext("lineIcon('bed')",ctx)+'</span>'}</h3><div id="review-hotel"></div></section>
 </main><script>const variants=${payload};let language='en',dark=false;
 function render(){document.documentElement.lang=language;for(const name of ['attraction','flights','hotel'])document.getElementById('review-'+name).innerHTML=variants[language][name];document.getElementById('review-language').textContent=language==='en'?'中文':'English';}
 document.getElementById('review-language').onclick=()=>{const states=[...document.querySelectorAll('main details')].map(node=>node.open);language=language==='en'?'zh-Hans':'en';render();document.querySelectorAll('main details').forEach((node,index)=>node.open=states[index]);};
 document.getElementById('review-theme').onclick=()=>{dark=!dark;document.documentElement.dataset.theme=dark?'dark':'light';document.getElementById('review-theme').textContent=dark?'Light mode':'Dark mode';};render();</script></body></html>`;
}
if(require.main===module){const root=path.resolve(__dirname,'..'),output=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'.private/design-standard/index.html');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,previewDesignStandard(fs.readFileSync(path.join(root,'src/index.html'),'utf8')),{mode:0o600});console.log('Synthetic shared-component design review generated. Browser verification remains separate.');}
module.exports={previewDesignStandard};
