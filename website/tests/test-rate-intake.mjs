import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRateIntake,rateSourceDigest} from '../worker/rate-intake.mjs';
import {RATE_HEADERS,REQUEST_HEADERS,validateRequestRows} from '../worker/rates.mjs';
const copy=v=>JSON.parse(JSON.stringify(v)),rev='a'.repeat(40),at='2099-01-01T00:00:00.000Z';
async function capture({duplicate=false,blank=true}={}){
 const archive=['2098-12-31','JPY','SGD','visa',0.008,'archive','2098-12-31',at,`https://raw.githubusercontent.com/cary17/daily-exchange-rates/${rev}/history/2098/12/visa/2098-12-31.json`,rev,'Retained private comparison'];
 const manual=['2098-12-30','MYR','SGD','mastercard',0.3,'manual','','','','','Manual override'];
 const estimate=['2098-12-29','CNY','SGD','visa',0.19,'ecb-estimate','2098-12-29',at,'https://api.frankfurter.dev/v2/rates?base=CNY','','Estimate'];
 const rates=[RATE_HEADERS.slice(),archive,...(blank?[[]]:[]),manual,estimate,...(duplicate?[archive.slice()]:[])],requests=[REQUEST_HEADERS.slice(),['2098-12-31','JPY',false,true],[],['2098-12-30','MYR',true,false],['2098-12-29','CNY',false,true],['2098-12-28','JPY',true,true],['2098-12-28','JPY',true,false]];
 const values=[{range:'Sheet1!A1:A1',majorDimension:'ROWS',values:[]},{range:'Requests!A1:D20',majorDimension:'ROWS',values:requests},{range:'Rates!A1:K20',majorDimension:'ROWS',values:rates}];
 const formatted=copy(values);for(const row of formatted[2].values.slice(1))if(row.length)row[4]=Number(row[4]).toFixed(12);
 const c={v:1,at,readOnly:true,accountVerified:true,archive:{metadata:{spreadsheetId:'SYNTHETIC_SOURCE',properties:{title:'Private rates'},sheets:['Sheet1','Requests','Rates'].map((title,sheetId)=>({properties:{title,sheetId}}))},values:{spreadsheetId:'SYNTHETIC_SOURCE',valueRanges:values},formulas:{spreadsheetId:'SYNTHETIC_SOURCE',valueRanges:copy(values)},formatted:{spreadsheetId:'SYNTHETIC_SOURCE',valueRanges:formatted}},digest:'',quotes:[],requests:validateRequestRows(requests)};
 c.quotes=rates.slice(1).flatMap((row,i)=>row.length?[{row:copy(row),rawDecimal:formatted[2].values[i+1][4]}]:[]);c.digest=await rateSourceDigest(c.archive);return c;
}
function fixture(options={}){const db=createMockD1();for(const file of ['0006_rates.sql','0008_rate_source_archive.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));return {db,intake:createRateIntake(db,{authorizeOwner:async()=>true,validateCapture:async()=>true,...options})};}
async function withFixture(run,options){const f=fixture(options);try{await run(f);}finally{f.db.close();}}
const rejected=async(p,code)=>assert.rejects(p,error=>error.message===code);
test('Full archive preserves blanks, duplicate history, manual and estimate provenance; projections retain exact decimals and request rows',async()=>withFixture(async({db,intake})=>{
 const c=await capture({duplicate:true}),before=JSON.stringify(c),r=await intake.prepare(c);assert.deepEqual(r,{mode:'prepared',digest:c.digest,quotes:3,requests:6,resumed:false});assert.equal(JSON.stringify(c),before);
 const saved=await intake.readback({digest:c.digest});assert.deepEqual(saved.capture,c);assert.equal(saved.capture.quotes.length,4);assert.equal(saved.capture.archive.values.valueRanges[2].values[2].length,0);
 const rows=db.sqlite.prepare('SELECT * FROM managed_rate_quotes ORDER BY requested_date').all();assert.deepEqual(rows.map(r=>r.rate_type),['ecb-estimate','manual','archive']);assert.equal(rows[2].raw_decimal,'0.008000000000');
 const jobs=db.sqlite.prepare('SELECT * FROM managed_rate_requests ORDER BY owner,network').all();assert.equal(jobs.length,6);assert.equal(jobs.filter(j=>j.status==='done').length,2);assert.equal(jobs.filter(j=>j.owner==='row-5'||j.owner==='row-6').length,3);assert.ok(jobs.every(j=>j.attempts===0&&j.original_json));
}));
test('Identical prepared resume has zero writes; wrong expected digest fails',async()=>withFixture(async({db,intake})=>{
 const c=await capture();await intake.prepare(c);const n=db.batches.length;assert.equal((await intake.prepare(c,{expectedDigest:c.digest})).resumed,true);assert.equal(db.batches.length,n);await rejected(intake.prepare(c),'rate_intake_stale');
}));
test('Owner authorization gates both import and private archive reads',async()=>withFixture(async({intake})=>{
 const c=await capture();await rejected(intake.prepare(c),'rate_intake_owner_required');await rejected(intake.readback({digest:c.digest}),'rate_intake_owner_required');
},{authorizeOwner:async()=>false}));
test('Required independent capture verifier cannot be omitted or bypassed',async()=>{
 const db=createMockD1();try{assert.throws(()=>createRateIntake(db,{authorizeOwner:async()=>true}));}finally{db.close();}
 await withFixture(async({intake,db})=>{await rejected(intake.prepare(await capture()),'rate_intake_validation_required');assert.equal(db.batches.length,0);},{validateCapture:async()=>false});
});
test('Digest, raw-decimal derivation, headers, formula rate, derived rows and full metadata inventory must match source',async()=>{
 for(const mutate of [c=>c.digest='0'.repeat(64),c=>c.quotes[0].rawDecimal='0.008',c=>c.archive.values.valueRanges[2].values[0][0]='Wrong',c=>c.archive.formulas.valueRanges[2].values[1][4]='=A1',c=>c.requests.pop(),c=>c.archive.metadata.sheets.pop(),c=>c.archive.formatted.spreadsheetId='WRONG'])await withFixture(async({intake,db})=>{const c=await capture();mutate(c);if(c.digest!=='0'.repeat(64))c.digest=await rateSourceDigest(c.archive);await assert.rejects(intake.prepare(c));assert.equal(db.batches.length,0);});
});
test('Conflicting duplicate history is preserved in input but blocks arbitrary quote selection',async()=>withFixture(async({intake,db})=>{
 const c=await capture({duplicate:true}),last=c.archive.values.valueRanges[2].values.at(-1);last[4]=0.009;c.archive.formulas.valueRanges[2].values.at(-1)[4]=0.009;c.archive.formatted.valueRanges[2].values.at(-1)[4]='0.009';c.quotes.at(-1).row[4]=0.009;c.quotes.at(-1).rawDecimal='0.009';c.digest=await rateSourceDigest(c.archive);await rejected(intake.prepare(c),'rate_intake_ambiguous');assert.equal(db.batches.length,0);
}));
test('Active and paused rate authority cannot be imported or reset',async()=>{
 for(const mode of ['active','paused'])await withFixture(async({intake,db})=>{const c=await capture();db.sqlite.prepare('INSERT INTO managed_rate_service VALUES(1,?,?)').run(mode,c.digest);const before=db.sqlite.prepare('SELECT * FROM managed_rate_service').all();await rejected(intake.prepare(c),'rate_intake_not_prepared');assert.deepEqual(db.sqlite.prepare('SELECT * FROM managed_rate_service').all(),before);assert.equal(db.batches.length,0);});
});
test('Newer history or changed request retry state blocks resume without overwriting it',async()=>{
 for(const sql of ['UPDATE managed_rate_quotes SET revision=revision+1','UPDATE managed_rate_requests SET attempts=1'])await withFixture(async({intake,db})=>{const c=await capture();await intake.prepare(c);db.sqlite.exec(sql);const n=db.batches.length;await rejected(intake.prepare(c,{expectedDigest:c.digest}),'rate_intake_conflict');assert.equal(db.batches.length,n);});
});
test('Transaction SQL fence rejects concurrent activation and rolls back all intake rows',async()=>withFixture(async({intake,db})=>{
 const c=await capture(),original=db.batch;db.batch=async statements=>{db.sqlite.prepare("INSERT INTO managed_rate_service VALUES(1,'active',?)").run(c.digest);return original(statements);};await rejected(intake.prepare(c),'rate_intake_stale');assert.equal(db.sqlite.prepare('SELECT count(*) n FROM managed_rate_quotes').get().n,0);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM managed_rate_source_archive').get().n,0);
}));
test('Injected partial batch failure is atomic; retry with unchanged source completes',async()=>withFixture(async({intake,db})=>{
 const c=await capture();db.failAt=5;await rejected(intake.prepare(c),'rate_intake_save_unknown');assert.equal(db.sqlite.prepare('SELECT count(*) n FROM managed_rate_service').get().n,0);db.failAt=null;assert.equal((await intake.prepare(c)).resumed,false);
}));
test('Corrupt archive chunks fail exact private readback and resume',async()=>withFixture(async({intake,db})=>{
 const c=await capture();await intake.prepare(c);db.sqlite.exec("UPDATE managed_rate_source_chunks SET data='corrupt' WHERE position=0");await rejected(intake.readback({digest:c.digest}),'rate_intake_corrupt');await rejected(intake.prepare(c,{expectedDigest:c.digest}),'rate_intake_corrupt');
}));
test('Async verifier cannot mutate frozen capture or alter caller data used after await',async()=>{
 const c=await capture(),original=copy(c);await withFixture(async({intake})=>{const task=intake.prepare(c);c.quotes[0].rawDecimal='99';const r=await task;assert.equal(r.digest,original.digest);assert.deepEqual((await intake.readback({digest:r.digest})).capture,original);},{validateCapture:async c=>{assert(Object.isFrozen(c));assert.throws(()=>{c.quotes[0].rawDecimal='99';});return true;}});
});
test('Readback failure after commit resumes identical state without duplicate writes',async()=>withFixture(async({intake,db})=>{
 const c=await capture();let fired=false;db.afterBatch=()=>{db.beforeRead=sql=>{if(!fired&&sql.includes('managed_rate_source_chunks')){fired=true;throw Error('lost_readback');}};};await assert.rejects(intake.prepare(c));db.beforeRead=null;db.afterBatch=null;const n=db.batches.length;assert.equal((await intake.prepare(c,{expectedDigest:c.digest})).resumed,true);assert.equal(db.batches.length,n);
}));
test('UTF8 archive chunks retain full characters and enforce bounded import budget',async()=>withFixture(async({intake,db})=>{
 const c=await capture();c.archive.metadata.properties.note='旅'.repeat(25000);c.digest=await rateSourceDigest(c.archive);await intake.prepare(c);assert.deepEqual((await intake.readback({digest:c.digest})).capture,c);assert(db.sqlite.prepare('SELECT count(*) n FROM managed_rate_source_chunks').get().n>1);
}));
test('Changed source and orphan prior history cannot be adopted as a new empty import',async()=>{
 await withFixture(async({intake,db})=>{const c=await capture();db.sqlite.prepare("INSERT INTO managed_rate_service VALUES(1,'prepared',?)").run('0'.repeat(64));await rejected(intake.prepare(c),'rate_intake_stale');assert.equal(db.batches.length,0);});
 await withFixture(async({intake,db})=>{const c=await capture(),q=c.quotes[0];db.sqlite.prepare('INSERT INTO managed_rate_quotes VALUES(?,?,?,1,?,?,?)').run(q.row[0],q.row[1],q.row[3],q.row[5],q.rawDecimal,JSON.stringify(q.row));await rejected(intake.prepare(c),'rate_intake_conflict');assert.equal(db.batches.length,0);});
});
test('Activation during import acknowledgement prevents a false prepared receipt',async()=>withFixture(async({intake,db})=>{
 const c=await capture();db.afterBatch=()=>db.sqlite.exec("UPDATE managed_rate_service SET mode='active'");await rejected(intake.prepare(c),'rate_intake_save_unknown');assert.equal(db.sqlite.prepare('SELECT mode FROM managed_rate_service').get().mode,'active');assert.equal(db.sqlite.prepare('SELECT count(*) n FROM managed_rate_quotes').get().n,3);
}));
test('Bounded statement/byte budgets reject oversized source atomically',async()=>{
 await withFixture(async({intake,db})=>{const c=await capture();c.archive.metadata.properties.note='x'.repeat(4194304);c.digest=await rateSourceDigest(c.archive);await rejected(intake.prepare(c),'rate_intake_limit');assert.equal(db.batches.length,0);});
 await withFixture(async({intake,db})=>{const c=await capture(),rows=c.archive.values.valueRanges[1].values;for(let i=0;i<90;i++)rows.push(['2098-12-27','JPY',true,true]);c.archive.formulas.valueRanges[1].values=copy(rows);c.archive.formatted.valueRanges[1].values=copy(rows);c.requests=validateRequestRows(rows);c.digest=await rateSourceDigest(c.archive);await rejected(intake.prepare(c),'rate_intake_limit');assert.equal(db.batches.length,0);});
});
test('RATEINTAKE1: a newer quote during awaited resume archive readback refuses acknowledgement without writes',async()=>withFixture(async({intake,db})=>{
 const c=await capture();await intake.prepare(c);const batches=db.batches.length;let changed=false;
 db.beforeRead=sql=>{if(!changed&&sql.includes('managed_rate_source_chunks')){changed=true;db.sqlite.exec('UPDATE managed_rate_quotes SET revision=1');}};
 await rejected(intake.prepare(c,{expectedDigest:c.digest}),'rate_intake_conflict');assert.equal(changed,true);assert.equal(db.batches.length,batches);assert.ok(db.sqlite.prepare('SELECT revision FROM managed_rate_quotes').all().every(r=>r.revision===1));
}));
test('RATEINTAKE1: a quote changed between separate new-import projection reads refuses acknowledgement and preserves revision',async()=>withFixture(async({intake,db})=>{
 const c=await capture();let changed=false;db.afterBatch=()=>{db.beforeRead=sql=>{if(!changed&&sql==='SELECT * FROM managed_rate_requests'){changed=true;db.sqlite.exec('UPDATE managed_rate_quotes SET revision=1');}};};
 await rejected(intake.prepare(c),'rate_intake_conflict');assert.equal(changed,true);assert.equal(db.batches.length,1);assert.ok(db.sqlite.prepare('SELECT revision FROM managed_rate_quotes').all().every(r=>r.revision===1));
}));
test('Final coherent snapshot detects late head, archive, quote and request mutations for import and zero-write resume',async()=>{
 for(const resume of [false,true])for(const [mutation,code]of [["UPDATE managed_rate_service SET mode='active'",'rate_intake_stale'],["UPDATE managed_rate_source_archive SET capture_hash='0000000000000000000000000000000000000000000000000000000000000000'",'rate_intake_conflict'],["UPDATE managed_rate_source_chunks SET data='changed' WHERE position=0",'rate_intake_conflict'],['UPDATE managed_rate_quotes SET revision=1','rate_intake_conflict'],['UPDATE managed_rate_requests SET attempts=1','rate_intake_conflict']])await withFixture(async({intake,db})=>{
  const c=await capture();if(resume)await intake.prepare(c);const before=db.batches.length;let changed=false;
  db.beforeRead=sql=>{if(!changed&&sql.includes('/* rate_intake_final_snapshot */')){changed=true;db.sqlite.exec(mutation);}};
  await rejected(intake.prepare(c,resume?{expectedDigest:c.digest}:{}),code);assert.equal(changed,true);assert.equal(db.batches.length,before+(resume?0:1));
 });
});
