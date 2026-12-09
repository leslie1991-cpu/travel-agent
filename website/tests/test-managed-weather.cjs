// Synthetic transport/unit evidence only; no provider, browser or shared writes.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const createManagedWeather=require('../src/managed-weather.js');
const copy=value=>JSON.parse(JSON.stringify(value)),origin='https://travel.test',trip='example',day='2026-12-08';
const point={latitude:35,longitude:139,timezone:'Asia/Tokyo'};
function forecast(date=day,location=point){
 const times=Array.from({length:24},(_,i)=>date+'T'+String(i).padStart(2,'0')+':00');
 return {v:1,trip,date,kind:'forecast',label:'Forecast',revision:1,provider:'open-meteo-forecast',location:{id:'location-one',...location},payload:{timezone:location.timezone,latitude:35.1,longitude:139.1,daily_units:{time:'iso8601',temperature_2m_min:'°C',temperature_2m_max:'°C',weather_code:'wmo code'},hourly_units:{time:'iso8601',temperature_2m:'°C',precipitation_probability:'%'},daily:{time:[date],temperature_2m_min:[10],temperature_2m_max:[22],weather_code:[1]},hourly:{time:times,temperature_2m:times.map(()=>18),precipitation_probability:times.map(()=>20)}},fetchedAt:1000,issuedAt:900,receivedAt:1100,refreshAfter:100000};
}
function climate(date=day,location=point){return {...forecast(date,location),kind:'climate',label:'Climate averages',provider:'open-meteo-era5-land',payload:{hours:Array(24).fill(19),referenceYears:[2024,2025],source:'Prepared synthetic climate'},fetchedAt:null,issuedAt:null,refreshAfter:null};}
function fixture({records=[forecast()],ttlMs=30000,timeoutMs=8000}={}){
 let clock=2000,calls=[],reply=()=>new Response(JSON.stringify({v:1,trip,records})),release;
 const now=()=>clock,fetchImpl=async(url,options)=>{calls.push({url,options});if(reply==='offline')throw Error('offline');if(reply==='hold')return new Promise(resolve=>release=resolve);return typeof reply==='function'?reply():reply;};
 const options={origin,trip,endpoint:origin+'/api/trips/'+trip+'/weather',fetchImpl,now,ttlMs,timeoutMs};
 return {options,client:createManagedWeather(options),calls,set reply(value){reply=value;},set time(value){clock=value;},get release(){return release;}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('factory is idle; fixed same-origin GET returns a saved forecast in existing UI shape',async()=>{
 const f=fixture();assert.equal(f.calls.length,0);const report=await f.client.read({date:day},point);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].url,origin+'/api/trips/example/weather');const o=f.calls[0].options;assert.equal(o.method,'GET');assert.equal(o.cache,'no-store');assert.equal(o.redirect,'error');assert.equal(o.credentials,'same-origin');assert.equal(o.body,undefined);
 assert.equal(report.kind,'forecast');assert.equal(report.stale,false);assert.equal(report.fetchedAt,1000);assert.equal(report.refreshAfter,100000);assert.equal(report.hours.length,24);assert.deepEqual(report.hours[0],{time:'00:00',temperature:18,rain:20});assert.deepEqual(report.forecast,forecast().payload);assert(!JSON.stringify(report).includes('observation'));
});
test('constructor rejects cross-origin, credentials, path/trip mismatch, query/hash and unbounded controls',()=>{
 const f=fixture();for(const change of [{endpoint:'https://other.test/api/trips/example/weather'},{endpoint:'/api/trips/other/weather'},{endpoint:'/api/trips/example/weather?q=1'},{endpoint:'/api/trips/example/weather#x'},{endpoint:'https://user@travel.test/api/trips/example/weather'},{trip:'../example'},{ttlMs:60001},{ttlMs:0},{timeoutMs:30001}])assert.throws(()=>createManagedWeather({...f.options,...change}),/weather_unavailable/);assert.equal(f.calls.length,0);
});
test('actual browser origin cannot be overridden; matching origin and Node-only injection remain supported',async()=>{
 const f=fixture(),context=vm.createContext({location:{origin},URL,Intl,TextEncoder,TextDecoder,AbortController,setTimeout,clearTimeout});vm.runInContext(fs.readFileSync(require.resolve('../src/managed-weather.js'),'utf8'),context);
 assert.throws(()=>context.createManagedWeather({...f.options,origin:'https://other.test',endpoint:'https://other.test/api/trips/example/weather'}),/weather_unavailable/);assert.equal(f.calls.length,0);
 for(const injected of [origin,undefined]){const client=context.createManagedWeather({...f.options,origin:injected});assert.equal((await client.read(day,point)).kind,'forecast');}
 assert.equal(f.calls.length,1);
 const node=createManagedWeather({...f.options,origin:'https://node.test',endpoint:'https://node.test/api/trips/example/weather'});assert.equal((await node.read(day,point)).kind,'forecast');assert.equal(f.calls[1].url,'https://node.test/api/trips/example/weather');
});
test('exact day, trusted coordinates and timezone match; provider grid coordinates may differ',async()=>{
 const f=fixture();for(const [d,p]of [['2026-12-09',point],[day,{...point,latitude:35.1}],[day,{...point,longitude:139.1}],[day,{...point,timezone:'Asia/Shanghai'}]]){const r=await f.client.read(d,p);assert.equal(r.kind,'unavailable');assert.equal(r.unavailable,true);assert.deepEqual(r.hours,[]);}
 assert.equal((await f.client.read(day,point)).kind,'forecast');assert.equal(f.calls.length,1);
 for(const [d,p]of [['2026-02-30',point],[day,{...point,latitude:NaN}],[day,{...point,timezone:'bad zone'}],[day,{...point,secret:true}]])await assert.rejects(f.client.read(d,p),/weather_unavailable/);
});
test('climate averages remain separate; saved forecasts are preserved beyond the forecast horizon',async()=>{
 const old='1999-01-01',f=fixture({records:[climate(),forecast(old)]});const c=await f.client.read(day,point);assert.equal(c.kind,'climate');assert.equal(c.forecast,null);assert.equal(c.hours[0].temperature,19);assert.equal(c.fetchedAt,null);assert.equal(c.stale,false);assert(!Object.hasOwn(c.hours[0],'rain'));
 const saved=await f.client.read(old,point);assert.equal(saved.kind,'forecast');assert.equal(saved.forecast.daily.time[0],old);f.time=100001;assert.equal((await f.client.read(old,point)).stale,true);
 const both=fixture({records:[climate(),forecast()]});assert.equal((await both.client.read(day,point)).kind,'forecast');
});
test('per-endpoint/trip cache coalesces factories and freezes caller/output context across late callbacks',async()=>{
 const f=fixture(),second=createManagedWeather(f.options);f.reply='hold';const moving={...point},mutableDay={date:day};const a=f.client.read(mutableDay,moving),b=second.read('2026-12-09',point);assert.equal(f.calls.length,1);moving.latitude=0;mutableDay.date='2026-12-09';f.release(new Response(JSON.stringify({v:1,trip,records:[forecast()]})));const [first,other]=await Promise.all([a,b]);assert.equal(first.kind,'forecast');assert.equal(other.kind,'unavailable');first.hours[0].temperature=-99;first.forecast.hourly.temperature_2m[0]=-99;assert.equal((await second.read(day,point)).hours[0].temperature,18);
 const distinct=createManagedWeather({...f.options,trip:'another',endpoint:origin+'/api/trips/another/weather',fetchImpl:async()=>new Response(JSON.stringify({v:1,trip:'another',records:[]}))});assert.equal((await distinct.read(day,point)).kind,'unavailable');
});
test('TTL refreshes within sixty seconds; failed refresh retains successful data explicitly stale',async()=>{
 const f=fixture({ttlMs:60000});assert.equal((await f.client.read(day,point)).stale,false);f.time=61999;await f.client.read(day,point);assert.equal(f.calls.length,1);f.time=62000;f.reply='offline';const stale=await f.client.read(day,point);assert.equal(f.calls.length,2);assert.equal(stale.kind,'forecast');assert.equal(stale.stale,true);assert.equal(stale.fetchedAt,1000);assert.equal(stale.hours[0].temperature,18);await f.client.read(day,point);assert.equal(f.calls.length,2);
 f.time=122000;f.reply=()=>new Response(JSON.stringify({v:1,trip,records:[{...forecast(),fetchedAt:121000,refreshAfter:200000}]}));const fresh=await f.client.read(day,point);assert.equal(fresh.stale,false);assert.equal(fresh.fetchedAt,121000);
});
test('empty success is explicit unavailable; initial transport/error response cannot fabricate weather',async()=>{
 for(const reply of ['offline',()=>new Response('{}',{status:404}),()=>new Response(JSON.stringify({v:1,ok:false,error:'migration_paused'}),{status:503}),()=>new Response(JSON.stringify({v:1,trip,records:[]}))]){const f=fixture();f.reply=reply;const r=await f.client.read(day,point);assert.equal(r.kind,'unavailable');assert.equal(r.unavailable,true);assert.equal(r.forecast,null);assert.deepEqual(r.hours,[]);assert.equal(f.calls.length,1);}
});
test('strict envelope/record/unit/provenance validation rejects malformed data without partial results',async()=>{
 const changes=[v=>v.extra='private',v=>v.trip='another',v=>v.records[0].extra='private',v=>v.records[0].v=2,v=>v.records[0].revision=0,v=>v.records[0].date='2026-02-30',v=>v.records[0].provider='observed-weather',v=>v.records[0].label='Observations',v=>v.records[0].location.private=true,v=>v.records[0].location.latitude=91,v=>v.records[0].location.timezone='invalid',v=>v.records[0].fetchedAt=-1,v=>v.records[0].issuedAt=1001,v=>v.records[0].refreshAfter=999,v=>v.records[0].payload.private=true,v=>v.records[0].payload.timezone='UTC',v=>v.records[0].payload.daily_units.temperature_2m_min='°F',v=>v.records[0].payload.hourly_units.private='value',v=>v.records[0].payload.hourly.precipitation_probability[0]=101,v=>v.records[0].payload.hourly.temperature_2m[0]=-101,v=>v.records[0].payload.daily.time[0]='2026-12-09',v=>v.records[0].payload.hourly.time[0]='2026-12-09T00:00',v=>v.records[0].payload.daily.weather_code[0]=100];
 for(const change of changes){const f=fixture(),value={v:1,trip,records:[forecast()]};change(value);f.reply=()=>new Response(JSON.stringify(value));const r=await f.client.read(day,point);assert.equal(r.kind,'unavailable',change.toString());assert.equal(r.stale,true);}
});
test('duplicate records and ambiguous coordinate matches fail closed; all records validate before caching',async()=>{
 for(const second of [forecast(),{...forecast(),location:{...forecast().location,id:'location-two'}},{...forecast('2026-12-09'),payload:{invalid:true}}]){const f=fixture({records:[forecast(),second]});const r=await f.client.read(day,point);assert.equal(r.kind,'unavailable');assert.equal(r.stale,true);}
 const f=fixture({records:[forecast(),{...forecast(day,{...point,latitude:36}),location:{id:'location-two',...point,latitude:36}}]});assert.equal((await f.client.read(day,point)).kind,'forecast');assert.equal((await f.client.read(day,{...point,latitude:36})).kind,'forecast');
});
test('worker-accepted DST hour counts/null values survive; invalid duplicates cannot masquerade as a full day',async()=>{
 for(const count of [23,24,25]){const r=forecast();if(count===23){for(const key of Object.keys(r.payload.hourly))r.payload.hourly[key].splice(2,1);}if(count===25){for(const key of Object.keys(r.payload.hourly))r.payload.hourly[key].splice(2,0,r.payload.hourly[key][1]);}r.payload.hourly.temperature_2m[0]=null;r.payload.hourly.precipitation_probability[0]=null;const f=fixture({records:[r]}),report=await f.client.read(day,point);assert.equal(report.kind,'forecast');assert.equal(report.hours.length,count);assert.equal(report.hours[0].temperature,null);}
 const bad=forecast();bad.payload.hourly.time[2]=bad.payload.hourly.time[1];bad.payload.hourly.time[3]=bad.payload.hourly.time[1];assert.equal((await fixture({records:[bad]}).client.read(day,point)).kind,'unavailable');
});
test('climate has exact payload shape, bounded years/source and no invented rainfall or forecasts',async()=>{
 for(const mutate of [r=>r.payload.units='°C',r=>r.payload.hours.pop(),r=>r.payload.hours[0]=null,r=>r.payload.referenceYears=[],r=>r.payload.referenceYears=[2101],r=>r.payload.source='x\nprivate',r=>r.provider='open-meteo-forecast']){const r=climate();mutate(r);assert.equal((await fixture({records:[r]}).client.read(day,point)).kind,'unavailable');}
});
test('bounded record/body limits and malformed JSON retain the prior validated snapshot as stale',async()=>{
 const f=fixture({ttlMs:1});await f.client.read(day,point);let clock=2000;
 for(const reply of [()=>new Response('{bad'),()=>new Response(JSON.stringify({v:1,trip,records:Array(733).fill(forecast())})),()=>({ok:true,status:200,headers:{get:()=>String(16*1024*1024+1)},text:async()=>{throw Error('must not read');}}),()=>({ok:true,status:200,headers:{get:()=>null},text:async()=>' '.repeat(16*1024*1024+1)})]){f.time=++clock;f.reply=reply;const r=await f.client.read(day,point);assert.equal(r.kind,'forecast');assert.equal(r.stale,true);}
});
test('deadline covers slow body and a late ignored abort never replaces newer success',async()=>{
 const f=fixture({ttlMs:1,timeoutMs:5});f.reply='hold';const a=await f.client.read(day,point);assert.equal(a.kind,'unavailable');assert.equal(a.stale,true);const late=f.release;f.time=2002;f.reply=()=>new Response(JSON.stringify({v:1,trip,records:[{...forecast(),payload:{...forecast().payload,hourly:{...forecast().payload.hourly,temperature_2m:Array(24).fill(25)}}}]}));assert.equal((await f.client.read(day,point)).hours[0].temperature,25);late(new Response(JSON.stringify({v:1,trip,records:[forecast()]})));await tick();assert.equal((await f.client.read(day,point)).hours[0].temperature,25);
 const slow=fixture({timeoutMs:5});slow.reply=()=>({ok:true,status:200,headers:{get:()=>null},text:()=>new Promise(()=>{})});assert.equal((await slow.client.read(day,point)).kind,'unavailable');
});
test('cache entries are bounded across trips, and browser global export starts no transport',async()=>{
 let calls=0;const now=()=>2000,fetchImpl=async url=>{calls++;return new Response(JSON.stringify({v:1,trip:new URL(url).pathname.split('/')[3],records:[]}));};
 const clients=Array.from({length:17},(_,i)=>createManagedWeather({origin,trip:'trip-'+i,endpoint:'/api/trips/trip-'+i+'/weather',fetchImpl,now}));for(const c of clients)await c.read(day,point);assert.equal(calls,17);await clients[0].read(day,point);assert.equal(calls,18);
 const context=vm.createContext({fetch(){throw Error('unexpected network');}});vm.runInContext(fs.readFileSync(require.resolve('../src/managed-weather.js'),'utf8'),context);assert.equal(typeof context.createManagedWeather,'function');
});
test('saturated in-flight cache refuses extra work without evicting coalesced requests',async()=>{
 const releases=[];let calls=0;const now=()=>2000,fetchImpl=url=>{calls++;return new Promise(resolve=>releases.push(()=>resolve(new Response(JSON.stringify({v:1,trip:new URL(url).pathname.split('/')[3],records:[]})))));};
 const clients=Array.from({length:17},(_,i)=>createManagedWeather({origin,trip:'busy-'+i,endpoint:'/api/trips/busy-'+i+'/weather',fetchImpl,now}));
 const jobs=clients.slice(0,16).map(c=>c.read(day,point));const repeated=clients[0].read(day,point);assert.equal(calls,16);const saturated=await clients[16].read(day,point);assert.equal(saturated.kind,'unavailable');assert.equal(saturated.stale,true);assert.equal(calls,16);for(const release of releases)release();await Promise.all([...jobs,repeated]);
});
test('real weather service SQL/read projection accepts prepared completed-day forecast and climate unchanged',async()=>{
 const {createMockD1}=await import('./helpers/mock-d1.mjs'),{createWeatherService}=await import('../worker/weather.mjs'),db=createMockD1();
 try{
  db.sqlite.exec(fs.readFileSync(require.resolve('../worker/migrations/0005_weather.sql'),'utf8'));db.sqlite.prepare("INSERT INTO weather_services VALUES(?,'active')").run(trip);
  const ctx={id:trip,status:'completed',startDate:day,endDate:day,timezone:point.timezone,locations:[{id:'location-one',latitude:point.latitude,longitude:point.longitude,dates:[day]}]},service=createWeatherService({db,enabled:true,loadTrip:async()=>copy(ctx)});
  const input=[forecast(),climate()].map(r=>({location:r.location.id,date:r.date,kind:r.kind,provider:r.provider,payload:r.payload,fetchedAt:r.fetchedAt,issuedAt:r.issuedAt,receivedAt:r.receivedAt,refreshAfter:r.refreshAfter}));assert.equal((await service.importPrepared(trip,input)).imported,2);
  const actual=await service.readTrip(trip),f=fixture();f.reply=()=>new Response(JSON.stringify(actual));const report=await f.client.read(day,point);assert.equal(report.kind,'forecast');assert.deepEqual(report.forecast,actual.records.find(r=>r.kind==='forecast').payload);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM weather_refresh').get().n,0);
 }finally{db.close();}
});
