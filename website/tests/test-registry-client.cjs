const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const createRegistryClient=require('../src/registry-client.js');
const origin='https://travel.example';
const copy=structuredClone;
const trip=(key='example')=>({code:key.toUpperCase(),name:'New '+key,nameZh:'新旅程 '+key,start:'2027-01-01',end:'2027-01-05',filename:'',key,flag:'🇸🇬',timezone:'Asia/Singapore',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'});
const archive=()=>({...trip('archive'),start:'',end:'',filename:'Archive.html',timezone:'',month:'2025-12',recordType:'archive',status:'Past',websiteState:'Planner only'});
const image=(name='portrait')=>({path:'https://images.example/'+name+'.webp',alt:['New portrait','新头像'],credit:'Photographer',source:'https://images.example/source'});
const roster=(key='example',revision=7)=>({v:1,ok:true,trip:key,mode:'active',revision,participants:[{id:'bea',name:['New Bea','新小贝'],image:'new-portrait'},{id:'alex',name:['New Alex','新小亚']}],images:{'new-portrait':image()}});
function directory(keys=['example','island']){
 const registry=keys.map((key,i)=>({key,code:key.toUpperCase(),name:'Old '+key,nameZh:'旧旅程',flag:'',timezone:'Asia/Singapore',href:i?'/'+key+'/':'/'}));
 const trips=Object.fromEntries(keys.map(key=>[key,{days:[{date:'2027-01-01',title:['Day','天']}],schedules:{privateHistory:'kept'},images:{'old-portrait':{path:'/old.webp',alt:['Old','旧']},attraction:{path:'/attraction.webp',alt:['Sight','景']}},sections:{overview:{participants:[{id:'alex',name:['Old Alex','旧小亚'],image:'old-portrait'}],title:['Prepared overview','准备概要'],editor:{roles:['existing-private-local-field']}},route:{'2027-01-01':{stops:[{id:'visit',timing:{start:'09:00',minutes:60}}]}},stays:{hotel:{cost:{currency:'JPY',totalMinor:12345,travellers:2,nights:3}}},bookings:{prepared:'kept'},finances:{actual:42},managed:{checksum:'unchanged'},weather:{archive:'kept'},quiz:{questions:['keep']}}}]));
 return {updated:'2026-12-08T00:00:00Z',sourceVerifiedAt:'2026-12-08T00:00:00Z',snapshotVersion:3,registry,pastTrips:[{key:'archive',code:'ARCHIVE',name:'Old archive',nameZh:'旧档案',flag:'',month:'2025-12',filename:'Old.html'}],trips,sourceConfig:{preserve:true}};
}
function harness({keys=['example','island'],clock=1000}={}){
 const f={data:directory(keys),catalog:{v:1,ok:true,revision:7,trips:[...keys.map(key=>trip(key)),archive()]},rosters:Object.fromEntries(keys.map(key=>[key,roster(key)])),calls:[],clock,handler:null};
 f.fetch=async(url,options)=>{f.calls.push({url,options});if(f.handler)return f.handler(url,options);return Response.json(url===origin+'/api/registry'?f.catalog:f.rosters[url.split('/')[5]]);};
 f.client=createRegistryClient({origin,fetchImpl:f.fetch,now:()=>f.clock});return f;
}
const result=async f=>f.client.compose(f.data);
const pause=()=>new Promise(resolve=>setImmediate(resolve));
function readonly(value){if(value&&typeof value==='object'){Object.values(value).forEach(readonly);Object.freeze(value);}return value;}

test('prepared composition starts discovery immediately and overlays the actual later native directory once',async()=>{
 const f=harness(),handle=f.client.prepare();assert(Object.isFrozen(handle));assert.deepEqual(Object.keys(handle),['compose']);assert.equal(f.calls.length,1);
 await pause();assert.equal(f.calls.length,4);const native=copy(f.data);native.trips.example.images.native={path:'/native-only.webp',alt:['Native','原生']};native.trips.example.days[0].title=['Native day','原生日期'];
 const reply=await handle.compose(native);assert.equal(reply.revision,7);assert.equal(reply.stale,false);assert.deepEqual(reply.data.trips.example.images.native,native.trips.example.images.native);assert.deepEqual(reply.data.trips.example.days,native.trips.example.days);
 assert.deepEqual(reply.data.trips.example.sections.overview.participants,f.rosters.example.participants);assert.equal(f.calls.length,4);assert.equal(f.calls.filter(v=>v.url.endsWith('/api/registry')).length,2);
 assert.throws(()=>handle.compose(native),/registry_stale_read/);await result(f);assert.equal(f.calls.length,4,'prepared success enters the ordinary guarded cache');
});

test('prepared and ordinary concurrent composition share existing discovery, roster and final-fence reads',async()=>{
 const f=harness();let release;const waiting=new Promise(resolve=>release=resolve);f.handler=async url=>{await waiting;return Response.json(url.endsWith('/api/registry')?f.catalog:f.rosters[url.split('/')[5]]);};
 const handle=f.client.prepare(),ordinary=result(f),prepared=handle.compose(f.data);release();const replies=await Promise.all([ordinary,prepared]);assert(replies.every(v=>v.revision===7&&!v.stale));assert.equal(f.calls.length,4);
});

test('abandoned prepared transport failure is observed and does not prevent a subsequent ordinary retry',async()=>{
 const f=harness();f.handler=async()=>{throw TypeError('offline');};f.client.prepare();await pause();await pause();assert.equal(f.calls.length,1);f.handler=null;assert.equal((await result(f)).revision,7);assert.equal(f.calls.length,5);
});

test('prepared handle rejects an older snapshot after a newer revision has been accepted',async()=>{
 const f=harness(),handle=f.client.prepare();await pause();f.catalog.revision=8;Object.values(f.rosters).forEach(value=>value.revision=8);assert.equal((await f.client.compose(f.data,{force:true})).revision,8);
 await assert.rejects(handle.compose(f.data),/registry_stale_read/);assert.equal(f.calls.length,8);f.catalog.revision=7;Object.values(f.rosters).forEach(value=>value.revision=7);await assert.rejects(result(f),/registry_stale_read/);
});

test('prepared handle cannot publish after a newer read starts, including between its consumption awaits',async()=>{
 for(const consumeFirst of [false,true]){const f=harness(),handle=f.client.prepare();await pause();f.catalog.revision=8;Object.values(f.rosters).forEach(value=>value.revision=8);
  let release,rosterStarted=false;const waiting=new Promise(resolve=>release=resolve);f.handler=async url=>{if(!url.endsWith('/api/registry')){rosterStarted=true;await waiting;}return Response.json(url.endsWith('/api/registry')?f.catalog:f.rosters[url.split('/')[5]]);};
  const old=consumeFirst?handle.compose(f.data):null,refresh=f.client.compose(f.data,{force:true});
  // Attach before yielding: the old handle may reject at its post-await fence.
  const rejected=assert.rejects(old??handle.compose(f.data),/registry_stale_read/);await pause();assert(rosterStarted);await rejected;release();assert.equal((await refresh).revision,8);assert.equal(f.calls.length,8);
  assert.equal((await result(f)).revision,8);assert.equal(f.calls.length,8,'newer completed read remains the only reusable success');
 }
});

test('a failed later read cannot make an older prepared handle valid again',async()=>{
 for(const failure of ['http','transport']){const f=harness(),handle=f.client.prepare();await pause();f.handler=async()=>{if(failure==='transport')throw TypeError('offline');return new Response('',{status:503});};
  await assert.rejects(f.client.compose(f.data,{force:true}));await assert.rejects(handle.compose(f.data),/registry_stale_read/);assert.equal(f.calls.length,5);
 }
});

test('prepared handle expires at thirty seconds and rejects clocks before its creation',async()=>{
 for(const clock of [30999,31000,999]){const f=harness(),handle=f.client.prepare();await pause();f.clock=clock;if(clock===30999)assert.equal((await handle.compose(f.data)).revision,7);else await assert.rejects(handle.compose(f.data),/registry_stale_read/);assert.equal(f.calls.length,4);}
});

test('delayed prepared consumption does not restart the thirty-second cache window',async()=>{
 const f=harness(),handle=f.client.prepare();await pause();assert.equal(f.calls.length,4);
 f.clock=30000;assert.equal((await handle.compose(f.data)).revision,7);
 f.clock=32000;await result(f);assert.equal(f.calls.length,8,'read again when the original prepared snapshot is older than thirty seconds');
});

test('prepared freshness is checked after awaited loading and backwards movement during consumption is rejected',async()=>{
 for(const clock of [31000,1500]){const f=harness();let release;const waiting=new Promise(resolve=>release=resolve);f.handler=async url=>{await waiting;return Response.json(url.endsWith('/api/registry')?f.catalog:f.rosters[url.split('/')[5]]);};
  const handle=f.client.prepare();f.clock=2000;const pending=handle.compose(f.data);f.clock=clock;release();await assert.rejects(pending,/registry_stale_read/);f.handler=async()=>{throw TypeError('offline');};await assert.rejects(result(f),/registry_transport/,'expired reads do not become a reusable cache');
 }
});

test('prepared malformed roster or final discovery cannot establish a successful cache',async()=>{
 for(const failed of ['roster','final']){const f=harness();let discoveries=0;f.handler=async url=>{if(url.endsWith('/api/registry')){const value=copy(f.catalog);if(++discoveries===2&&failed==='final')value.revision++;return Response.json(value);}const value=copy(f.rosters[url.split('/')[5]]);if(failed==='roster')value.mode='paused';return Response.json(value);};
  const handle=f.client.prepare();await assert.rejects(handle.compose(f.data));f.handler=async()=>{throw TypeError('offline');};await assert.rejects(result(f),/registry_transport/);assert.equal(f.data.trips.example.sections.overview.participants[0].name[0],'Old Alex');
 }
});

test('composes canonical display, ordered profiles and referenced portraits while preserving all other source content',async()=>{
 const f=harness(),original=copy(f.data);readonly(f.data);const reply=await result(f);
 assert.deepEqual(Object.keys(reply),['data','revision','stale']);assert.equal(reply.revision,7);assert.equal(reply.stale,false);
 assert.deepEqual(reply.data.registry,[{key:'example',code:'EXAMPLE',name:'New example',nameZh:'新旅程 example',flag:'🇸🇬',timezone:'Asia/Singapore',href:'/'},{key:'island',code:'ISLAND',name:'New island',nameZh:'新旅程 island',flag:'🇸🇬',timezone:'Asia/Singapore',href:'/island/'}]);
 assert.deepEqual(reply.data.pastTrips,[{key:'archive',code:'ARCHIVE',name:'New archive',nameZh:'新旅程 archive',flag:'🇸🇬',month:'2025-12',filename:'Archive.html'}]);
 for(const key of ['example','island']){assert.deepEqual(reply.data.trips[key].sections.overview.participants,f.rosters[key].participants);assert.deepEqual(reply.data.trips[key].images['new-portrait'],image());const restored=copy(reply.data.trips[key]);restored.sections.overview.participants=original.trips[key].sections.overview.participants;delete restored.images['new-portrait'];assert.deepEqual(restored,original.trips[key]);}
 const restored=copy(reply.data);restored.registry=original.registry;restored.pastTrips=original.pastTrips;restored.trips=original.trips;assert.deepEqual(restored,original);assert.deepEqual(f.data,original);
 assert.equal(f.calls.filter(call=>call.url.endsWith('/api/registry')).length,2);assert.equal(f.calls.length,4);
 for(const {url,options}of f.calls){assert(url.startsWith(origin+'/api/'));assert.deepEqual(Object.keys(options).sort(),['method','credentials','cache','redirect','referrerPolicy','headers','signal'].sort());assert.equal(options.method,'GET');assert.equal(options.credentials,'same-origin');assert.equal(options.redirect,'error');assert.deepEqual(options.headers,{Accept:'application/json'});assert(!options.body);}
});

test('30-second cache, force and concurrent reads coalesce and results never expose mutable cached records',async()=>{
 const f=harness();const [a,b]=await Promise.all([result(f),result(f)]);assert.equal(f.calls.length,4);a.data.trips.example.sections.overview.participants[0].name[0]='corrupt';a.data.registry[0].name='corrupt';assert.equal(b.data.registry[0].name,'New example');
 f.clock+=29999;assert.equal((await result(f)).stale,false);assert.equal(f.calls.length,4);
 f.clock++;await result(f);assert.equal(f.calls.length,8);
 await Promise.all([f.client.compose(f.data,{force:true}),f.client.compose(f.data,{force:true})]);assert.equal(f.calls.length,12);
 const composed=(await result(f)).data;await f.client.compose(composed);assert.equal(f.calls.length,12);
});

test('fresh output overlays the latest supplied itinerary; caller mutation during a request cannot alter captured input',async()=>{
 const f=harness();let release;const waiting=new Promise(resolve=>release=resolve);f.handler=async url=>{await waiting;return Response.json(url.endsWith('/api/registry')?f.catalog:f.rosters[url.split('/')[5]]);};
 const pending=result(f);f.data.trips.example.days[0].title[0]='Changed during fetch';release();const reply=await pending;assert.equal(reply.data.trips.example.days[0].title[0],'Day');
 f.handler=null;f.data.trips.example.sections.route['2027-01-01'].stops[0].timing.start='10:30';const fresh=await result(f);assert.equal(fresh.data.trips.example.days[0].title[0],'Changed during fetch');assert.equal(fresh.data.trips.example.sections.route['2027-01-01'].stops[0].timing.start,'10:30');assert.equal(f.calls.length,4);
});

test('transport alone may reuse a fully validated compatible snapshot, explicitly stale, and retry remains stale-aware',async()=>{
 const f=harness();await result(f);f.handler=async()=>{throw TypeError('offline');};const stale=await f.client.compose(f.data,{force:true});assert.equal(stale.stale,true);assert.equal(stale.revision,7);
 const calls=f.calls.length;assert.equal((await result(f)).stale,true);assert.equal(f.calls.length,calls+1);
 f.handler=null;assert.equal((await result(f)).stale,false);
});

test('no initial fallback; changed Registry or member identity prevents transport stale reuse',async()=>{
 const f=harness();f.handler=async()=>{throw TypeError('offline');};await assert.rejects(result(f),/registry_transport/);
 f.handler=null;await result(f);f.clock+=30000;f.handler=async()=>{throw Error('offline');};
 for(const change of [d=>d.registry[0].code='DIFFERENT',d=>d.registry[0].timezone='Asia/Tokyo',d=>d.trips.example.sections.overview.participants.push({id:'other',name:['Other','其他']}),d=>d.trips.example.sections.overview.participants[0].image='different']){const d=copy(f.data);change(d);await assert.rejects(f.client.compose(d),/registry_transport/);}
 assert.equal((await result(f)).stale,true);
});

test('observing a newer or changed discovery prevents stale even if a subsequent roster transport fails',async()=>{
 for(const change of [v=>v.revision++,v=>v.trips[0].name='A newer name']){const f=harness();await result(f);f.clock+=30000;change(f.catalog);f.handler=async url=>{if(url.endsWith('/api/registry'))return Response.json(f.catalog);throw TypeError('offline');};await assert.rejects(result(f),/registry_(?:transport|stale_read)/);f.handler=async()=>{throw TypeError('offline');};await assert.rejects(result(f),/registry_transport/);}
});

test('HTTP, revoked authority, malformed JSON, schema and revision failures never use prior success',async()=>{
 const bad=[()=>new Response('',{status:503}),()=>new Response('',{status:403}),()=>new Response('not json',{status:200}),()=>Response.json({v:1,ok:false,error:'registry_paused'}),()=>Response.json({v:1,ok:true,revision:7,trips:[]})];
 for(const response of bad){const f=harness();await result(f);f.handler=async()=>response();await assert.rejects(f.client.compose(f.data,{force:true}));f.handler=async()=>{throw TypeError('offline');};await assert.rejects(result(f),/registry_transport/);}
 const f=harness();await result(f);f.rosters.example.revision++;await assert.rejects(f.client.compose(f.data,{force:true}));
});

test('public discovery requires exact fields, valid bilingual metadata, real dates and safe archive filenames',async()=>{
 const changes=[v=>v.private='secret',v=>v.trips[0].spreadsheet='private',v=>v.trips.push(copy(v.trips[0])),v=>v.trips[0].recordType='draft',v=>v.trips[0].timezone='Invalid/Zone',v=>v.trips[0].start='2027-02-30',v=>v.trips[0].end='2026-01-01',v=>v.trips[0].nameZh='',v=>v.trips[0].status='Enabled',v=>v.trips[0].key='constructor',v=>v.trips[2].filename='../private.html',v=>v.trips[2].filename='https:%2fsecret',v=>v.revision='7'];
 for(const change of changes){const f=harness();change(f.catalog);await assert.rejects(result(f));assert(!f.calls.some(c=>c.url.endsWith('/roster')));}
});

test('rosters reject wrong trip/revision, duplicate or private identities, unreferenced portraits and malformed image metadata',async()=>{
 const changes=[v=>v.trip='island',v=>v.revision++,v=>v.mode='paused',v=>delete v.ok,v=>v.participants.push(copy(v.participants[0])),v=>v.participants[0].role='owner',v=>v.participants[0].participation='attended',v=>v.participants[0].name=['One'],v=>v.participants[0].image='missing',v=>v.images.other=image('other'),v=>v.images['new-portrait'].path='javascript:alert(1)',v=>v.images['new-portrait'].source='https://user:pass@images.example/source',v=>v.images['new-portrait'].alt=['Only'],v=>v.images['new-portrait'].private='secret',v=>v.participants=[]];
 for(const change of changes){const f=harness();change(f.rosters.example);await assert.rejects(result(f));}
});

test('final discovery must retain revision and complete metadata after all roster reads',async()=>{
 for(const change of [v=>v.revision++,v=>v.trips.reverse(),v=>v.trips[0].name='Changed']){const f=harness();let discoveries=0;f.handler=async url=>{if(url.endsWith('/api/registry')){const value=copy(f.catalog);if(++discoveries===2)change(value);return Response.json(value);}return Response.json(f.rosters[url.split('/')[5]]);};await assert.rejects(result(f),/registry_stale_read/);assert.equal(discoveries,2);}
});

test('unknown new current trip without prepared model fails; lost registered records cannot silently disappear',async()=>{
 const f=harness();f.catalog.trips.push(trip('new-trip'));f.rosters['new-trip']=roster('new-trip');await assert.rejects(result(f),/registry_identity_changed/);assert.equal(f.data.registry.length,2);assert(!f.data.trips['new-trip']);
 const g=harness();g.catalog.trips=g.catalog.trips.filter(t=>t.key!=='island');await assert.rejects(result(g),/registry_identity_changed/);assert(g.data.trips.island);
});

test('extra model snapshots remain intact and reordered authoritative trips map to canonical navigation',async()=>{
 const f=harness();f.data.trips.retired={bookings:['preserved'],images:{old:{path:'/old.webp'}}};f.catalog.trips=[f.catalog.trips[1],f.catalog.trips[2],f.catalog.trips[0]];
 const reply=await result(f);assert.deepEqual(reply.data.trips.retired,f.data.trips.retired);assert.deepEqual(reply.data.registry.map(t=>[t.key,t.href]),[['island','/'],['example','/example/']]);
});

test('new Registry portraits cannot overwrite unrelated images, while referenced portrait changes remain supported',async()=>{
 const f=harness();f.rosters.example.participants[0].image='attraction';f.rosters.example.images={attraction:image()};await assert.rejects(result(f),/registry_identity_changed/);assert.equal(f.data.trips.example.images.attraction.path,'/attraction.webp');
 const g=harness();g.rosters.example.participants[0].image='old-portrait';g.rosters.example.images={'old-portrait':image()};const reply=await result(g);assert.deepEqual(reply.data.trips.example.images['old-portrait'],image());
});

test('body size and stream limits reject before a source snapshot can be cached',async()=>{
 for(const response of [()=>new Response('{}',{headers:{'content-length':'1048577'}}),()=>new Response('x'.repeat(1048577)),()=>({ok:true,status:200,headers:new Headers(),text:async()=> 'x'.repeat(1048577)})]){const f=harness();f.handler=async()=>response();await assert.rejects(result(f));}
 const f=harness();f.handler=async()=>({ok:true,status:200,headers:new Headers({'content-length':'abc'}),text:async()=>JSON.stringify(f.catalog)});await assert.rejects(result(f));
});

test('stream transport failure can use prior snapshot, but redirected response cannot',async()=>{
 const f=harness();await result(f);f.handler=async()=>new Response(new ReadableStream({start(controller){controller.error(Error('network lost'));}}));assert.equal((await f.client.compose(f.data,{force:true})).stale,true);
 f.handler=async()=>({ok:true,status:200,redirected:true,text:async()=>JSON.stringify(f.catalog)});await assert.rejects(f.client.compose(f.data,{force:true}));
});

test('actual browser origin cannot be overridden and later navigation revokes an existing client before fetch',async()=>{
 const previous=globalThis.location;
 try{globalThis.location={origin};let calls=0;const fetchImpl=async()=>{calls++;throw Error('never');};assert.throws(()=>createRegistryClient({origin:'https://other.example',fetchImpl}));assert.equal(calls,0);const client=createRegistryClient({fetchImpl});globalThis.location.origin='https://other.example';await assert.rejects(client.compose(directory()));assert.equal(calls,0);}finally{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;}
 for(const bad of ['https://user:pass@travel.example','https://travel.example/','https://travel.example/path','file:///tmp/site','not an origin'])assert.throws(()=>createRegistryClient({origin:bad}));
});

test('deadline bounds the whole request including stalled body; late transport completion cannot publish a snapshot',async()=>{
 const timers=[],sandbox={module:{exports:{}},URL,Intl,Date,TextEncoder,TextDecoder,AbortController,Uint8Array,structuredClone,setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout:()=>{}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/registry-client.js'),'utf8'),sandbox);
 let release,calls=0;const f=harness(),waiting=new Promise(resolve=>release=resolve);let late=true;
 const client=sandbox.module.exports({origin,now:()=>1000,fetchImpl:async url=>{calls++;if(late){await waiting;return {ok:true,status:200,text:async()=>JSON.stringify(f.catalog)};}return {ok:true,status:200,text:async()=>JSON.stringify(url.endsWith('/api/registry')?f.catalog:f.rosters[url.split('/')[5]])};}});
 const pending=client.compose(f.data);await pause();timers[0]();await assert.rejects(pending,/registry_transport/);release();await pause();assert.equal(calls,1,'aborted late discovery must not start more requests');
 late=false;const reply=await client.compose(f.data);assert.equal(reply.revision,7);assert.equal(reply.stale,false);assert.equal(calls,5);
});

test('a normal caller joins a forced refresh instead of claiming the old cache is freshly checked',async()=>{
 const f=harness();await result(f);let release;const waiting=new Promise(resolve=>release=resolve);f.catalog.revision=8;Object.values(f.rosters).forEach(v=>v.revision=8);f.handler=async url=>{await waiting;return Response.json(url.endsWith('/api/registry')?f.catalog:f.rosters[url.split('/')[5]]);};
 const forced=f.client.compose(f.data,{force:true}),ordinary=result(f);release();const values=await Promise.all([forced,ordinary]);assert(values.every(v=>v.revision===8));assert.equal(f.calls.length,8);
});

test('total response budget bounds a multi-trip composition and roster concurrency stays at four',async()=>{
 const keys=Array.from({length:22},(_,i)=>'trip-'+i),f=harness({keys});let active=0,peak=0;
 for(const key of keys)f.rosters[key]={...roster(key),participants:Array.from({length:200},(_,i)=>({id:'person-'+i,name:['a'.repeat(1000),'乙'.repeat(300)]})),images:{}};
 f.handler=async url=>{if(url.endsWith('/api/registry'))return Response.json(f.catalog);active++;peak=Math.max(peak,active);await pause();active--;return Response.json(f.rosters[url.split('/')[5]]);};
 await assert.rejects(result(f));assert.equal(peak,4);assert.equal(f.calls.filter(v=>v.url.endsWith('/api/registry')).length,1);assert.equal(f.data.registry.length,22);
});

test('whole-operation deadline also bounds a stalled response body',async()=>{
 const timers=[],sandbox={module:{exports:{}},URL,Intl,Date,TextEncoder,TextDecoder,AbortController,Uint8Array,structuredClone,setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout:()=>{}};vm.runInNewContext(fs.readFileSync(require.resolve('../src/registry-client.js'),'utf8'),sandbox);
 let requested=0,readBody=false;const client=sandbox.module.exports({origin,now:()=>1000,fetchImpl:async()=>{requested++;return {ok:true,status:200,text:async()=>{readBody=true;return new Promise(()=>{});}};}});
 const pending=client.compose(directory());await pause();assert(readBody);timers[0]();await assert.rejects(pending,/registry_transport/);assert.equal(requested,1);
});

test('archived registered models and all archived metadata survive; missing prior archives fail closed',async()=>{
 const f=harness();f.catalog.trips[1]={...archive(),key:'island',code:'ISLAND',name:'Archived island'};const reply=await result(f);assert.deepEqual(reply.data.trips.island,f.data.trips.island);assert.equal(reply.data.registry.length,1);assert.deepEqual(reply.data.pastTrips.map(t=>t.key),['island','archive']);assert(!f.calls.some(call=>call.url.endsWith('/island/roster')));
 const g=harness();g.catalog.trips=g.catalog.trips.filter(t=>t.recordType!=='archive');await assert.rejects(result(g),/registry_identity_changed/);
});

test('accepted revision never regresses, including after cache invalidation by a protocol or HTTP error',async()=>{
 for(const fail of ['schema','http']){
  const f=harness();await result(f);f.handler=async()=>fail==='schema'?Response.json({...f.catalog,private:'forbidden'}):new Response('',{status:503});await assert.rejects(f.client.compose(f.data,{force:true}));
  f.handler=null;f.catalog.revision=6;Object.values(f.rosters).forEach(v=>v.revision=6);const n=f.calls.length;await assert.rejects(result(f),/registry_stale_read/);assert.equal(f.calls.length,n+1,'rollback is rejected before roster reads');
  f.catalog.revision=7;Object.values(f.rosters).forEach(v=>v.revision=7);assert.equal((await result(f)).revision,7,'the original accepted revision can recover without resetting its identity');
 }
});

test('same-revision discovery and complete rosters remain immutable across successful or failed refreshes',async()=>{
 const changes=[f=>f.catalog.trips[0].name='Changed',f=>f.catalog.trips.reverse(),f=>f.rosters.example.participants[0].name[0]='Changed',f=>f.rosters.example.participants.reverse(),f=>f.rosters.example.images['new-portrait'].path='https://images.example/replaced.webp'];
 for(const change of changes){const f=harness();await result(f);change(f);await assert.rejects(f.client.compose(f.data,{force:true}),/registry_stale_read/);await assert.rejects(result(f),/registry_stale_read/);f.catalog.revision=8;Object.values(f.rosters).forEach(v=>v.revision=8);assert.equal((await result(f)).revision,8,'a new revision may carry reviewed changes');}
});

test('a partially observed same-revision roster change beats a peer transport failure in either settlement order',async()=>{
 for(const delayed of ['transport','changed']){
  const f=harness();await result(f);f.rosters.example.participants[0].name[0]='Changed without revision';f.handler=async url=>{if(url.endsWith('/api/registry'))return Response.json(f.catalog);if(url.endsWith('/example/roster')){if(delayed==='changed')await pause();return Response.json(f.rosters.example);}if(delayed==='transport')await pause();throw TypeError('offline');};
  await assert.rejects(f.client.compose(f.data,{force:true}),/registry_stale_read/);
  f.handler=async()=>{throw TypeError('offline');};await assert.rejects(result(f),/registry_transport/,'a protocol conflict revokes reusable cache');
  f.handler=null;f.catalog.revision=6;Object.values(f.rosters).forEach(v=>v.revision=6);await assert.rejects(result(f),/registry_stale_read/,'accepted revision survives partial conflict');
 }
});

test('trip status alone may change at a verified trip-local date boundary while its revision remains unchanged',async()=>{
 const f=harness({clock:Date.parse('2027-01-01T15:59:00Z')});for(const t of f.catalog.trips.filter(t=>t.recordType==='trip'))t.start='2027-01-02';await result(f);
 f.clock=Date.parse('2027-01-01T16:00:00Z');for(const t of f.catalog.trips.filter(t=>t.recordType==='trip'))t.status='Current';assert.equal((await f.client.compose(f.data,{force:true})).revision,7);
 f.catalog.trips[0].status='Past';await assert.rejects(f.client.compose(f.data,{force:true}),/registry_stale_read/);f.catalog.trips[0].status='Current';assert.equal((await result(f)).revision,7);
 f.clock=Date.parse('2027-01-05T16:00:00Z');for(const t of f.catalog.trips.filter(t=>t.recordType==='trip'))t.status='Past';assert.equal((await f.client.compose(f.data,{force:true})).revision,7);
});

test('a local midnight during the initial/final discovery fence permits only the verified status change',async()=>{
 const f=harness({clock:Date.parse('2027-01-01T15:59:59Z')});for(const t of f.catalog.trips.filter(t=>t.recordType==='trip'))t.start='2027-01-02';let discoveries=0;
 f.handler=async url=>{if(url.endsWith('/api/registry')){if(++discoveries===2){f.clock+=1000;for(const t of f.catalog.trips.filter(t=>t.recordType==='trip'))t.status='Current';}return Response.json(f.catalog);}return Response.json(f.rosters[url.split('/')[5]]);};
 const reply=await result(f);assert.equal(reply.revision,7);assert.equal(discoveries,2);assert.equal(reply.stale,false);
});

test('derived status uses each trip timezone and undated trips remain Unknown',async()=>{
 const f=harness({clock:Date.parse('2027-01-01T16:00:00Z')});f.catalog.trips[0].start='2027-01-02';f.catalog.trips[0].status='Current';f.catalog.trips[1].start='2027-01-02';f.catalog.trips[1].timezone='UTC';f.catalog.trips[1].status='Upcoming';await result(f);
 f.catalog.revision=8;f.catalog.trips[0].start='';f.catalog.trips[0].end='';f.catalog.trips[0].status='Unknown';Object.values(f.rosters).forEach(v=>v.revision=8);assert.equal((await f.client.compose(f.data,{force:true})).revision,8);
 f.catalog.trips[0].status='Upcoming';await assert.rejects(f.client.compose(f.data,{force:true}),/registry_stale_read/);
});
