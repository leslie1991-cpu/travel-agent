import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createExternalProviders} from '../worker/external-providers.mjs';
test('archive and provenance use the exact same pinned revision and retain raw numeric tokens',async()=>{
 const calls=[],revision='a'.repeat(40),raw='{"rateData":0.0080906432}';const provider=createExternalProviders({fetchImpl:async(url,options)=>{calls.push({url,options});return calls.length===1?Response.json({sha:revision}):calls.length===2?new Response(raw):Response.json({provider:'visa'});}});
 assert.equal(await provider.fetchRevision(),revision);assert.deepEqual(await provider.fetchArchive({network:'visa',day:'2026-12-04',currencies:['JPY'],revision}),{body:raw,metadata:{provider:'visa'}});
 assert.ok(calls[1].url.endsWith('/'+revision+'/history/2026/12/visa/2026-12-04.json'));assert.ok(calls[2].url.endsWith('/'+revision+'/metadata/history/2026/12/visa/2026-12-04.json'));assert.ok(calls.every(({options})=>options.credentials==='omit'&&options.redirect==='error'&&options.method==='GET'));
});
test('missing archive never invents a quote or fetches metadata',async()=>{let calls=0;const p=createExternalProviders({fetchImpl:async()=>{calls++;return new Response('',{status:404});}});assert.equal(await p.fetchArchive({network:'mastercard',day:'2026-12-04',currencies:['CNY'],revision:'a'.repeat(40)}),null);assert.equal(calls,1);});
test('ECB estimate retains exact requested pair/network, raw precision and truthful fallback label',async()=>{
 let source;const p=createExternalProviders({now:()=>Date.parse('2026-12-07T01:00:00Z'),fetchImpl:async url=>{source=url;return new Response('[{"base":"JPY","quote":"SGD","date":"2026-12-04","rate":0.008123456789}]');}}),quote=await p.fetchEstimate({day:'2026-12-06',currency:'JPY',network:'visa'});
 assert.equal(quote.rawDecimal,'0.008123456789');assert.equal(quote.row[3],'visa');assert.equal(quote.row[5],'ecb-estimate');assert.equal(quote.row[8],source);assert.equal(new URL(source).searchParams.get('providers'),'ECB');
});
test('existing forecast adapter sends one bounded destination date range with supplied cancellation',async()=>{
 let call;const signal=new AbortController().signal,p=createExternalProviders({fetchImpl:async(url,options)=>{call={url:new URL(url),options};return Response.json({daily:{time:['2026-12-25']}});}});
 await p.fetchForecast({provider:'open-meteo-forecast',latitude:35,longitude:139,timezone:'Asia/Tokyo',startDate:'2026-12-25',endDate:'2026-12-26',signal});assert.equal(call.url.hostname,'api.open-meteo.com');assert.equal(call.options.signal,signal);assert.equal(call.url.searchParams.get('hourly'),'temperature_2m,precipitation_probability');assert.equal(call.url.searchParams.get('end_date'),'2026-12-26');
});
test('invalid arguments, future/stale ECB evidence, changed pairs and oversized streamed responses reject',async()=>{
 const p=createExternalProviders({fetchImpl:async()=>Response.json({sha:'bad'})});await assert.rejects(p.fetchRevision());await assert.rejects(p.fetchArchive({network:'visa',day:'2026-99-99',currencies:['JPY'],revision:'a'.repeat(40)}));
 for(const row of [{base:'JPY',quote:'SGD',date:'2026-12-07',rate:0.01},{base:'JPY',quote:'SGD',date:'2026-11-20',rate:0.01},{base:'JPY',quote:'USD',date:'2026-12-04',rate:0.01}]){const q=createExternalProviders({fetchImpl:async()=>Response.json([row])});await assert.rejects(q.fetchEstimate({day:'2026-12-06',currency:'JPY',network:'visa'}));}
 const huge=createExternalProviders({fetchImpl:async()=>new Response('x'.repeat(65537))});await assert.rejects(huge.fetchEstimate({day:'2026-12-06',currency:'JPY',network:'visa'}));
});
