const assert=require('node:assert/strict'),crypto=require('node:crypto');
const copy=value=>JSON.parse(JSON.stringify(value));
async function main(){
 const {prepareSnapshot}=await import('../scripts/prepare-travel-sync.mjs'),engine=require('../src/shared-expenses.js')();
 const trip='example',people=[{id:'alex',name:['Alex','Alex']}],ledger=engine.initial(trip,people),raw=JSON.stringify({storageVersion:1,state:ledger,migration:null}),hash=crypto.createHash('sha256').update(raw).digest('hex');
 const quizHeaders=['Trip ID','Player ID','Quiz ID','Fingerprint','Attempt ID','Revision','Answered','Complete','Score','Updated at','Payload hash'],voteHeaders=['Trip ID','Dinner date','Fingerprint','Player ID','Choice ID','Revision','Request ID','Payload hash','Updated at'];
 const historical=['old-example','alex','old-quiz','1:a:b',crypto.randomUUID(),1,10,true,7,'2026-01-01T00:00:00.000Z','a'.repeat(64)];
 const snapshot={v:1,readAt:new Date().toISOString(),publicData:{sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:{sections:{overview:{participants:people,sharedExpenses:{currency:'JPY'},quiz:{id:'mixed',title:['Mixed','综合'],icon:'?',sync:{endpoint:'configured'},questions:Array.from({length:10},(_,i)=>({id:'q-'+i,answer:0,question:['Q','问'],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']]}))},lunchVoting:{endpoint:'configured'},dinnerVoting:{endpoint:'configured'}},quiz:{},route:{}}}}},snapshots:[{trip,tables:{'Shared Expenses':[['Kind','Trip','Revision','SHA256','Index','Data'],['ledger',trip,0,hash,1,raw.length],['chunk',trip,0,hash,0,'j:'+raw]],'Quiz Results':[quizHeaders,historical],'Lunch Votes':[voteHeaders.map(value=>value==='Dinner date'?'Lunch date':value)],'Dinner Votes':[voteHeaders]}}]};
 const result=await prepareSnapshot(snapshot);assert.equal(result.services.length,4);assert.deepEqual(result.services.find(item=>item.scope==='quiz').state.rows,[historical]);assert.deepEqual(result.services.find(item=>item.scope==='expenses').state.ledger,ledger);assert.equal(result.services.find(item=>item.scope==='expenses').config.currency,'JPY');assert.equal(snapshot.snapshots[0].tables['Shared Expenses'][1][5],raw.length);
 const withAliases=await prepareSnapshot(snapshot,{aliases:{example:{quiz:['old-example']}}});assert.deepEqual(withAliases.services.find(item=>item.scope==='quiz').aliases,['old-example']);
 const {validatePreparedSnapshot}=await import('../scripts/travel-d1.mjs');
 await validatePreparedSnapshot(result);
 const rehashed=async item=>{item.seedHash=crypto.createHash('sha256').update(JSON.stringify(item.state)).digest('hex');};
 const wrongSeed=copy(result);wrongSeed.services[0].seedHash='f'.repeat(64);await assert.rejects(validatePreparedSnapshot(wrongSeed),/seed_hash_mismatch/);
 const changedLedger=copy(result);changedLedger.services[0].state.ledger.revision=99;await rehashed(changedLedger.services[0]);await assert.rejects(validatePreparedSnapshot(changedLedger),/expense_state_not_preserved/);
 const changedMigration=copy(result);changedMigration.services[0].state.migration={id:'changed'};await rehashed(changedMigration.services[0]);await assert.rejects(validatePreparedSnapshot(changedMigration),/expense_state_not_preserved/);
 const changedResults=copy(result);changedResults.services[1].state.rows=[];await rehashed(changedResults.services[1]);await assert.rejects(validatePreparedSnapshot(changedResults),/result_rows_not_preserved/);
 const duplicate=copy(result);duplicate.services.push(copy(duplicate.services[0]));await assert.rejects(validatePreparedSnapshot(duplicate),/duplicate_service/);
 for(const mutation of [value=>value.snapshots[0].tables['Shared Expenses'][2][5]+='corrupt',value=>value.snapshots[0].tables['Lunch Votes'][0][1]='Dinner date',value=>value.snapshots[0].tables['Quiz Results']=null,value=>value.snapshots.push(copy(value.snapshots[0]))]){const altered=copy(snapshot);mutation(altered);await assert.rejects(prepareSnapshot(altered));}
 const absent=copy(snapshot);delete absent.publicData.trips[trip].sections.overview.lunchVoting;absent.snapshots[0].tables['Lunch Votes']=null;assert.equal((await prepareSnapshot(absent)).services.find(item=>item.scope==='votes-lunch').source.evidence.kind,'unconfigured-results');
 console.log('Travel sync source preparation: exact raw history/ledger preservation, Google value types, scope headers and missing-source refusal passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
