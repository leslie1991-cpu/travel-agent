import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMockD1} from './helpers/mock-d1.mjs';
import {RATE_HEADERS,REQUEST_HEADERS,createRateStore,decimalRate1e8,readPublicRate,planRateDates,tripRateWindow,validateRequestRows,parseArchiveQuotes} from '../worker/rates.mjs';
import {createRateCollector} from '../worker/rate-collector.mjs';
const revision='a'.repeat(40),day='2026-12-04',now='2026-12-08T00:00:00.000Z';
function row({type='archive',rate=0.0080906432,network='visa',currency='JPY'}={}){
 return [day,currency,'SGD',network,rate,type,day,now,type==='archive'?`https://raw.githubusercontent.com/cary17/daily-exchange-rates/${revision}/history/2026/12/${network}/${day}.json`:type==='ecb-estimate'?`https://api.frankfurter.dev/v2/rates?base=${currency}&quotes=SGD&providers=ECB&date=${day}`:'',type==='archive'?revision:'','Private source note'];
}
function harness(mode='active'){
 const db=createMockD1();db.sqlite.exec(readFileSync(new URL('../worker/migrations/0006_rates.sql',import.meta.url),'utf8'));db.sqlite.prepare('INSERT INTO managed_rate_service VALUES(1,?,?)').run(mode,'b'.repeat(64));
 const h={db,store:createRateStore(db),sqlNow:Date.parse('2026-12-04T00:00:00.000Z'),close:()=>db.close()};db.sqlite.function('strftime',(format,input)=>{assert.equal(format,'%Y-%m-%dT%H:%M:%fZ');assert.equal(input,'now');return new Date(h.sqlNow).toISOString();});return h;
}
function archive({network='visa',currencies=['JPY'],rate='0.0080906432'}={}){
 const rows=currencies.map(currency=>`{"baseCur":"SGD","transCur":${JSON.stringify(currency)},"rateData":${rate}}`),sources=currencies.map(currency=>network==='visa'?`https://www.visa.com.sg/cmsapi/fx/rates?fromCurr=SGD&toCurr=${currency}&exchangedate=12%2F04%2F2026&utcConvertedDate=12%2F04%2F2026&fee=0&amount=1`:`https://www.mastercard.com/marketingservices/public/mccom-services/currency-conversions/conversion-rates?exchange_date=${day}&transaction_currency=${currency}&cardholder_billing_currency=SGD&bank_fee=0.0&transaction_amount=1`);
 return {network,day,currencies,revision,body:`{"curDate":"${day}","exchangeRateJson":[${rows.join(',')}]}`,metadata:{provider:network,requested_date:day,rate_direction:'base currency per one transaction currency',pair_count:rows.length,source_urls:sources,fetched_at_utc:now,response_dates:currencies.map(()=>({fields:network==='visa'?{'originalValues.asOfDate':Date.parse(day)/1000}:{'data.fxDate':day}}))},retrievedAt:now};
}
test('exact raw decimals remain separate from rounded immutable ledger rate scale',()=>{
 assert.equal(decimalRate1e8('0.0080906432'),809064);assert.equal(decimalRate1e8('0.000000005'),1);assert.equal(decimalRate1e8('1.000000005'),100000001);assert.equal(decimalRate1e8('8.0906432e-3'),809064);
 for(const value of ['NaN','-1','0','Infinity','1e999','1e-999',' 1','1.2.3'])assert.throws(()=>decimalRate1e8(value));
});
test('archive evidence pins exact requested date/direction/zero fee and preserves original decimal token',()=>{
 const value=parseArchiveQuotes(archive())[0];assert.equal(value.rawDecimal,'0.0080906432');assert.equal(value.row[4],0.0080906432);assert.equal(value.row[9],revision);
 assert.equal(parseArchiveQuotes(archive({network:'mastercard',currencies:['CNY','MYR'],rate:'0.1946365000'}))[0].rawDecimal,'0.1946365000');
});
test('archive rejects changed source dates, fee, direction, duplicates, mismatched metadata and malformed raw rate',()=>{
 for(const change of [x=>x.metadata.provider='mastercard',x=>x.metadata.pair_count=2,x=>x.metadata.source_urls[0]=x.metadata.source_urls[0].replace('fee=0','fee=1'),x=>x.metadata.response_dates[0].fields['originalValues.asOfDate']=Date.parse('2026-12-05')/1000,x=>x.metadata.response_dates[0].fields['originalValues.asOfDate']=Date.parse('2026-11-01')/1000,x=>x.metadata.fetched_at_utc='2026-12-09T00:00:00.000Z',x=>x.body=x.body.replace('"baseCur":"SGD"','"baseCur":"USD"'),x=>x.body=x.body.replace('0.0080906432','"0.0080906432"'),x=>x.revision='main']){const input=archive();change(input);assert.throws(()=>parseArchiveQuotes(input));}
 const duplicate=archive({currencies:['JPY','CNY']});duplicate.body=duplicate.body.replace('"transCur":"CNY"','"transCur":"JPY"');assert.throws(()=>parseArchiveQuotes(duplicate));
});
test('rate storage retains full private row/raw precision while public response sanitizes private notes',async()=>{
 const h=harness();try{
  const input=row();assert.equal((await h.store.save(input)).revision,0);const saved=await h.store.load(day,'JPY','visa');assert.deepEqual(saved.row,input);assert.equal(saved.rawDecimal,'0.0080906432');
  const reply=await readPublicRate(new Request(`https://family.example/api/rates?v=1&from=JPY&date=${day}&provider=visa`),h.store,{now:()=>Date.parse(now)});
  assert.deepEqual(reply.rows[0],RATE_HEADERS);assert.equal(reply.rows[1][4],'0.0080906432');assert.equal(reply.rows[1][10],'User calculator display matched (6dp)');assert.doesNotMatch(JSON.stringify(reply),/Private source note|b{64}/);
  const batches=h.db.batches.length;await h.store.save(input,{expectedRevision:0});await h.store.load(day,'JPY','visa');assert.equal(h.db.batches.length,batches,'Unchanged save and reads do not write');
 }finally{h.close();}
});
test('manual/confirmed quotes never automatically change; estimates improve under exact CAS',async()=>{
 for(const type of ['manual','archive']){const h=harness();try{await h.store.save(row({type}));await assert.rejects(()=>h.store.save(row({type,rate:0.009}),{expectedRevision:0}),/rates_final/);assert.equal((await h.store.load(day,'JPY','visa')).row[4],0.0080906432);}finally{h.close();}}
 const h=harness();try{await h.store.save(row({type:'ecb-estimate'}));await assert.rejects(()=>h.store.save(row(),{expectedRevision:1}),/rates_stale/);assert.equal((await h.store.save(row(),{expectedRevision:0})).revision,1);assert.equal((await h.store.load(day,'JPY','visa')).row[5],'archive');}finally{h.close();}
});
test('failure during CAS rolls back quote/head and guards; paused/prepared modes cannot silently fall back',async()=>{
 const h=harness();try{await h.store.save(row({type:'ecb-estimate'}));h.db.failAt=1;await assert.rejects(()=>h.store.save(row(),{expectedRevision:0}),/Injected/);h.db.failAt=null;assert.equal((await h.store.load(day,'JPY','visa')).revision,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_rate_guards').get().n,0);h.db.sqlite.exec("UPDATE managed_rate_service SET mode='paused'");await assert.rejects(()=>h.store.load(day,'JPY','visa'),/rates_paused/);}finally{h.close();}
 const prepared=harness('prepared');try{await assert.rejects(()=>prepared.store.load(day,'JPY','visa'),/rates_not_active/);await prepared.store.save(row(),{allowPrepared:true});assert.equal((await prepared.store.load(day,'JPY','visa',{allowPrepared:true})).revision,0);}finally{prepared.close();}
});
test('query is single exact bounded quote, no manual/estimate disclosure or public writes',async()=>{
 const h=harness();try{await h.store.save(row({type:'manual'}));const url=`https://family.example/api/rates?v=1&from=JPY&date=${day}&provider=visa`,opts={now:()=>Date.parse(now)};assert.deepEqual(await readPublicRate(new Request(url),h.store,opts),{v:1,rows:[RATE_HEADERS]});for(const request of [new Request(url+'&from=CNY'),new Request(url+'&extra=1'),new Request(url,{method:'POST'}),new Request(url.replace(day,'2026-12-09'))])await assert.rejects(()=>readPublicRate(request,h.store,opts));}finally{h.close();}
});
test('bounded cursor catchup does not rescan retained years; completed trip produces no dates',()=>{
 let through=null,total=0;for(let run=0;run<3;run++){const result=planRateDates({today:'2026-12-08',currency:'MYR',start:'2026-12-05',end:'2026-12-08',through,limit:2});through=result.through;total+=result.dates.length;}assert.equal(total,4);assert.equal(through,'2026-12-08');
 assert.deepEqual(planRateDates({today:'2026-12-08',currency:'JPY',start:'2020-01-01',end:'2026-12-08',through:null,completed:true}),{dates:[],through:null});
 assert.equal(planRateDates({today:'2026-12-08',currency:'JPY',start:'2027-01-01',end:'2027-01-10'}).dates.length,0);
 assert.deepEqual(tripRateWindow({id:'example',currency:'JPY',start:'2026-12-10',end:'2026-12-20',completed:false}),{currency:'JPY',start:'2026-12-09',end:'2026-12-21',completed:false});
});
test('Requests retains original duplicate rows/checkbox states; no inferred flags or future deletion',()=>{
 const rows=[REQUEST_HEADERS,[day,'JPY',true,false],[day,'JPY',true,false],['2027-01-01','CNY','',true]];const before=JSON.stringify(rows);assert.deepEqual(validateRequestRows(rows).map(item=>item.row),rows.slice(1));assert.equal(JSON.stringify(rows),before);assert.throws(()=>validateRequestRows([REQUEST_HEADERS,[day,'JPY','TRUE',false]]));
});
test('rate SQL and store leave existing result schema, revisions and states untouched',async()=>{
 const h=harness();try{h.db.sqlite.prepare('INSERT INTO app_state_heads VALUES(?,?,?,?,?,?,?)').run('quiz','example',11,'retained','c'.repeat(64),20,1);const before=h.db.sqlite.prepare('SELECT * FROM app_state_heads').all();await h.store.save(row());assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM app_state_heads').all(),before);assert.ok(h.db.queries.every(item=>!item.sql.includes('app_state_')));}finally{h.close();}
});
function seedRequest(h,{origin='manual',owner='original-row-2',network='visa',currency='JPY',attempts=0}={}){
 h.db.sqlite.prepare("INSERT INTO managed_rate_requests(origin,owner,requested_date,currency,network,attempts,due_at,status,original_json) VALUES(?,?,?,?,?,?,?,'pending',?)").run(origin,owner,day,currency,network,attempts,'2026-12-04T00:00:00.000Z',JSON.stringify([day,currency,network==='mastercard',network==='visa']));
}
function collector(h,options={}){
 return createRateCollector({db:h.db,enabled:true,loadTrips:async()=>[],fetchRevision:async()=>revision,fetchArchive:async()=>{const value=archive();value.metadata.fetched_at_utc='2026-12-04T00:00:00.000Z';return value;},now:()=>Date.parse('2026-12-04T00:00:00.000Z'),...options});
}
test('disabled collector has no queries/provider calls; one enabled batch pins one revision and preserves archive precision',async()=>{
 const h=harness();try{
  let sources=0;const before=h.db.queries.length;assert.deepEqual(await collector(h,{enabled:false,fetchRevision:async()=>{sources++;}}).run(),{active:false,generated:0,groups:0,saved:0});assert.equal(h.db.queries.length,before);assert.equal(sources,0);
  seedRequest(h);const report=await collector(h,{fetchRevision:async()=>{sources++;return revision;}}).run();assert.equal(report.saved,1);assert.equal(report.groups,1);assert.equal(sources,1);assert.equal((await h.store.load(day,'JPY','visa')).rawDecimal,'0.0080906432');assert.equal(h.db.sqlite.prepare('SELECT status FROM managed_rate_requests').get().status,'done');assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_rate_runs').get().n,0);
 }finally{h.close();}
});
test('collector coalesces currencies per date/network and does not refetch confirmed/manual history',async()=>{
 const h=harness();try{seedRequest(h);seedRequest(h,{owner:'original-row-3',currency:'CNY'});let calls=0;
  const service=collector(h,{fetchArchive:async args=>{calls++;assert.deepEqual(args.currencies,['JPY','CNY']);const value=archive({currencies:args.currencies});value.metadata.fetched_at_utc='2026-12-04T00:00:00.000Z';return value;}});
  assert.equal((await service.run()).saved,2);assert.equal(calls,1);seedRequest(h,{owner:'original-row-4'});assert.equal((await service.run()).groups,0);assert.equal(calls,1);
 }finally{h.close();}
});
test('completed trip requests stop without fetch; lifecycle change during provider wait prevents save',async()=>{
 const trip={id:'example',currency:'JPY',start:'2026-12-10',end:'2026-12-20',completed:true};
 const h=harness();try{seedRequest(h,{origin:'trip',owner:'example'});let calls=0;const report=await collector(h,{loadTrips:async()=>[trip],fetchRevision:async()=>{calls++;return revision;}}).run();assert.equal(report.generated,0);assert.equal(calls,0);assert.equal(h.db.sqlite.prepare('SELECT status FROM managed_rate_requests').get().status,'stopped');assert.equal(await h.store.load(day,'JPY','visa'),null);}finally{h.close();}
 const race=harness();try{seedRequest(race,{origin:'trip',owner:'example'});let complete=false;await collector(race,{loadTrips:async()=>[{...trip,completed:complete}],fetchArchive:async()=>{complete=true;const value=archive();value.metadata.fetched_at_utc='2026-12-04T00:00:00.000Z';return value;}}).run();assert.equal(await race.store.load(day,'JPY','visa'),null);assert.equal(race.db.sqlite.prepare('SELECT status FROM managed_rate_requests').get().status,'stopped');}finally{race.close();}
});
test('global MYR policy remains independent of completed trips, with bounded incremental cursor',async()=>{
 const h=harness();try{
  const service=collector(h,{now:()=>Date.parse(now),maxNewDates:1,fetchArchive:async()=>null});assert.equal((await service.run()).generated,2);assert.equal((await service.run()).generated,2);assert.equal(h.db.sqlite.prepare('SELECT through_date FROM managed_rate_cursors').get().through_date,'2026-12-06');assert.equal(h.db.sqlite.prepare("SELECT count(*) n FROM managed_rate_requests WHERE origin='global' AND currency='MYR'").get().n,4);
 }finally{h.close();}
});
test('failed archives retain estimates and bound retries; exhausted and busy jobs never restart on read',async()=>{
 const h=harness();try{seedRequest(h,{attempts:7});await h.store.save(row({type:'ecb-estimate'}));await collector(h,{fetchArchive:async()=>null}).run();assert.equal(h.db.sqlite.prepare('SELECT status,attempts FROM managed_rate_requests').get().status,'exhausted');assert.equal((await h.store.load(day,'JPY','visa')).row[5],'ecb-estimate');assert.equal((await collector(h).run()).groups,0);
  h.db.sqlite.prepare('INSERT INTO managed_rate_runs VALUES(1,?,?)').run('another-run','2026-12-05T00:00:00.000Z');assert.equal((await collector(h).run()).busy,true);assert.equal(h.db.sqlite.prepare('SELECT token FROM managed_rate_runs').get().token,'another-run');
 }finally{h.close();}
});
test('validated rate snapshot cannot change while service and prior quote reads await',async()=>{
 const h=harness();try{const input=row(),original=JSON.stringify(input);let changed=false;h.db.beforeRead=sql=>{if(!changed&&sql.includes('FROM managed_rate_service')){changed=true;input[4]=0.5;input[10]='Changed caller input';}};const saved=await h.store.save(input);assert.equal(JSON.stringify(saved.row),original);assert.equal(JSON.stringify((await h.store.load(day,'JPY','visa')).row),original);}finally{h.close();}
});
test('rate quote SQL batch fences expired/replaced collector lease at execution time',async()=>{
 for(const replace of [false,true]){const h=harness();try{h.db.sqlite.prepare('INSERT INTO managed_rate_runs VALUES(1,?,?)').run('old-run','2026-12-04T00:01:00.000Z');const batch=h.db.batch;h.db.batch=async statements=>{h.sqlNow=Date.parse('2026-12-04T00:01:01.000Z');if(replace)h.db.sqlite.exec("UPDATE managed_rate_runs SET token='new-run',lease_until='2026-12-04T00:02:00.000Z'");return batch(statements);};await assert.rejects(()=>h.store.save(row(),{collectorLease:{token:'old-run',now:()=>Date.parse('2026-12-04T00:00:00.000Z')}}),/rates_stale/);assert.equal(await h.store.load(day,'JPY','visa'),null);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_rate_guards').get().n,0);}finally{h.close();}}
});
test('revision success OR failure rechecks completed status before any archive fetch/retry',async()=>{
 for(const fail of [false,true]){const h=harness();try{seedRequest(h,{origin:'trip',owner:'example'});let completed=false,calls=0;const trip={id:'example',currency:'JPY',start:'2026-12-10',end:'2026-12-20'};await collector(h,{loadTrips:async()=>[{...trip,completed}],fetchRevision:async()=>{completed=true;if(fail)throw Error('Unavailable');return revision;},fetchArchive:async()=>{calls++;throw Error('must not fetch');}}).run();assert.equal(calls,0);const state=h.db.sqlite.prepare('SELECT status,attempts FROM managed_rate_requests').get();assert.equal(state.status,'stopped');assert.equal(state.attempts,0);}finally{h.close();}}
});
test('policy cursor round-robin reserves bounded work for current trips during old global catchup',async()=>{
 const h=harness();try{h.sqlNow=Date.parse('2027-02-01T00:00:00.000Z');const trip={id:'current-trip',currency:'JPY',start:'2027-01-31',end:'2027-02-04',completed:false};const service=collector(h,{now:()=>h.sqlNow,maxNewDates:1,loadTrips:async()=>[trip],fetchArchive:async()=>null});for(let run=0;run<3;run++)await service.run();assert.equal(h.db.sqlite.prepare("SELECT count(*) n FROM managed_rate_requests WHERE origin='trip' AND owner='current-trip'").get().n,2);assert.equal(h.db.sqlite.prepare("SELECT count(*) n FROM managed_rate_requests WHERE origin='global'").get().n,4);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_rate_requests').get().n,6);}finally{h.close();}
});
