// Shipped renderer functions and DOM interactions; no browser geometry claim.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {JSDOM}=require('../itinerary-editor/node_modules/jsdom');
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8');
function fn(name){const match=new RegExp('^(?:async )?function '+name+'\\(','m').exec(html);assert.ok(match);const rest=html.slice(match.index+match[0].length),end=/^(?:(?:async )?function |const |let )/m.exec(rest);return html.slice(match.index,match.index+match[0].length+end.index);}
const functions=['weatherPlace','inForecast','getWeather','bundledHours','daytimeRange','weatherReport','weatherReportLabel','weatherReportDetails','weatherCondition','forecastHours','weatherChart','addDayWeather'];
const day={date:'2020-01-02',title:'Example'},hours=Array.from({length:24},(_,i)=>({time:String(i).padStart(2,'0')+':00',temperature:i}));
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture({active=true,error=false,unknown=false,broken=false,language='en'}={}){
 const dom=new JSDOM('<h2 id="day"></h2>',{url:'https://synthetic.test/example/'}),document=dom.window.document;document.documentElement.lang=language;
 let directCalls=0,managedCalls=0,discovered=0;
 const saved={forecast:{daily:{weather_code:[2]}},hours,fetchedAt:Date.UTC(2020,0,1),refreshAfter:Date.UTC(2020,0,2),stale:true,kind:'forecast'};
 const context=vm.createContext({document,Intl,Date,Map,URLSearchParams,AbortSignal,dayHeading:document.querySelector('h2'),
  local:(en,zh)=>document.documentElement.lang==='zh-Hans'?zh:en,esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;'),lineIcon:()=>'<svg></svg>',
  activeTrip:{key:'example',timezone:'Asia/Singapore'},localDate:'2099-01-01',tripData:{sections:{weather:{Example:['Example','示例',1,2]},weatherHistory:{hoursByDate:{[day.date]:hours.map(h=>h.temperature)}}}},
  discoverAppSync:async()=>{discovered++;},appManagedEndpoint:(trip,service)=>{assert.equal(trip,'example');assert.equal(service,'weather');return active?'https://synthetic.test/api/trips/example/weather':'';},
  appSyncState:()=>({error,verified:!unknown,legacy404:false}),
  fetch:async()=>{directCalls++;throw Error('Direct provider must not be queried');},historicalHours:async()=>{directCalls++;return [];},
  createManagedWeather:options=>{assert.deepEqual(clone(options),{trip:'example',endpoint:'https://synthetic.test/api/trips/example/weather'});return {read:async(d,location)=>{managedCalls++;assert.equal(d.date,day.date);assert.deepEqual(clone(location),{latitude:1,longitude:2,timezone:'Asia/Singapore'});if(broken)throw Error('Outage');return clone(saved);}};}
 });
 vm.runInContext('const weatherCache=new Map();\n'+functions.map(fn).join('\n'),context);
 return {context,document,dom,saved,get directCalls(){return directCalls;},get managedCalls(){return managedCalls;},get discovered(){return discovered;}};
}
(async()=>{
 for(const language of ['en','zh-Hans']){
  const f=fixture({language}),report=await f.context.weatherReport(day);assert.equal(report.kind,'forecast');assert.equal(report.hours.length,24);assert.equal(f.managedCalls,1);assert.equal(f.directCalls,0,'Retained past-date D1 forecast never hits direct providers');
  assert.match(f.context.weatherReportLabel(report),language==='en'?/Saved forecast/:/已保存预报/);assert.match(f.context.weatherReportDetails(report),language==='en'?/Out of date/:/已过期/);
  f.context.addDayWeather(day,true);await new Promise(resolve=>setTimeout(resolve,0));const tile=f.document.querySelector('.weather-tile');assert.match(tile.querySelector('summary').getAttribute('aria-label'),language==='en'?/Saved forecast/:/已保存预报/);assert.match(tile.textContent,/9°–21°/);
  tile.open=true;tile.dispatchEvent(new f.dom.window.Event('toggle'));await new Promise(resolve=>setTimeout(resolve,0));assert.match(tile.querySelector('.weather-detail').textContent,language==='en'?/Saved forecast · Out of date/:/已保存预报 · 已过期/);assert.match(tile.querySelector('.weather-chart').getAttribute('aria-label'),language==='en'?/forecast/:/预报/);assert.equal(f.directCalls,0);f.dom.window.close();
 }
 for(const options of [{active:true,broken:true},{active:false,error:true},{active:false,unknown:true}]){const f=fixture(options),report=await f.context.weatherReport(day);assert.equal(report.unavailable,true);assert.equal(report.hours.length,0,'Unavailable active authority cannot use bundled legacy data');assert.equal(f.directCalls,0);f.dom.window.close();}
 const legacy=fixture({active:false}),report=await legacy.context.weatherReport(day);assert.equal(report.forecast,null);assert.equal(report.hours.length,24,'Verified inactive authority keeps supported prepared legacy climate');assert.equal(legacy.directCalls,0);legacy.dom.window.close();
 const climate=fixture();climate.saved.forecast=null;climate.saved.kind='climate';climate.saved.stale=false;assert.match(climate.context.weatherReportDetails(await climate.context.weatherReport(day)),/Historical averages/);climate.dom.window.close();
 for(const language of ['en','zh-Hans']){
  const f=fixture({language}),c=f.context;let release;
  c.discoverAppSync=()=>new Promise(resolve=>{release=resolve;});c.todayPanel=f.document.createElement('div');f.document.body.append(c.todayPanel);
  Object.assign(c,{map:null,panel:{innerHTML:''},dateNav:{},window:{scrollTo:()=>{}},selectView:()=>{},bilingual:(en,zh)=>c.local(en,zh),text:value=>Array.isArray(value)?c.local(...value):value,trip:[{...day,label:'Thu 2 Jan',summary:'Walk'}],translatedDay:day=>day,overnightLabel:()=>'',image:()=>'',formatTimes:value=>value,quizLaunch:()=>'',overviewRouteMap:()=>'',mountOverviewRouteMap:()=>{},show:()=>{}});
  c.activeTrip.name='Example';c.activeTrip.nameZh='示例';c.tripData.sections.overview={};
  c.dayTitle=day=>day.title;
  vm.runInContext(fn('tripWeatherRange')+'\n'+fn('overview'),c);c.overview();
  assert.equal(c.todayPanel.querySelector('.overview-weather').hidden,true,'Never seed legacy temperatures while discovery is held');assert.equal(f.managedCalls,0);
  f.saved.hours=[];f.saved.forecast=null;f.saved.unavailable=true;release();await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(c.todayPanel.querySelector('.overview-weather').hidden,true,'Unavailable D1 does not reveal legacy climate');assert.equal(f.directCalls,0);f.dom.window.close();
 }
 console.log('Managed weather renderer: D1 authority, no provider fallback, retained forecast/climate distinction, bilingual saved/stale labels and existing compact disclosure passed. DOM only.');
})().catch(error=>{console.error(error);process.exitCode=1;});
