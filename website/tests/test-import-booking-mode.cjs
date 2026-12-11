// Synthetic loader wiring only; real source codecs and transport have separate suites.
const assert=require('node:assert/strict');
const {loadSheets}=require('../scripts/import-website-data.cjs');
const entity=require('../scripts/entity-sheet-source.cjs');
const registryId='10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M';
const header=['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'];
const archive=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename']];
let passed=0;
async function scenario(name,fn){await fn();passed++;console.log('PASS '+name);}
function harness(keys){
 const calls=[],loads=[],sources=Object.fromEntries(keys.map(key=>[key,{sourceFormat:entity.format,workbook:'synthetic_'+key,registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64),finance:null}]));
 const fetchImpl=async url=>{const range=decodeURIComponent(url.pathname.split('/values/')[1]);calls.push(range);if(range==="'Trip Registry'!A:G")return {ok:true,json:async()=>({values:[header,...keys.map(key=>[key,key.toUpperCase(),key,'旅行','','Asia/Singapore','synthetic_'+key])]})};if(range==="'Past Trips'!A:G")return {ok:true,json:async()=>({values:archive})};throw Error('Unexpected physical source read: '+range);};
 return {calls,loads,sources,fetchImpl};
}
(async()=>{
 const original=entity.load;
 try{
  await scenario('unchanged default sends no booking client to either Sheet itinerary',async()=>{
   const h=harness(['japan','penang7']);entity.load=async(route,io)=>{h.loads.push(io);return {trip:io.trip};};
   const result=await loadSheets({token:'synthetic',sources:h.sources,fetchImpl:h.fetchImpl,bookingSourceMode:'sheets'});
   assert.deepEqual(h.loads.map(io=>[io.trip,Boolean(io.bookingSource)]),[['japan',false],['penang7',false]]);assert.deepEqual(result.japan,{trip:'japan'});
  });
  await scenario('per-trip opt-in gives the private client only to the selected trip',async()=>{
   const h=harness(['japan','penang7']);entity.load=async(route,io)=>{h.loads.push(io);return {trip:io.trip};};
   await loadSheets({token:'synthetic',sources:h.sources,fetchImpl:h.fetchImpl,bookingSourceMode:JSON.stringify({v:1,trips:{japan:'d1',penang7:'sheets'}}),bookingSourceToken:'1'.repeat(64)});
   assert.deepEqual(h.loads.map(io=>[io.trip,Boolean(io.bookingSource)]),[['japan',true],['penang7',false]]);
  });
  await scenario('native China refuses the complete import before any trip source starts',async()=>{
   const h=harness(['japan','china']);entity.load=async()=>{h.loads.push(true);throw Error('Archive must not load');};
   await assert.rejects(loadSheets({token:'synthetic',sources:h.sources,fetchImpl:h.fetchImpl,bookingSourceMode:{v:1,trips:{japan:'d1',china:'native'}}}),/Native trip authority cannot be imported from Sheets/);
   assert.equal(h.loads.length,0);assert.equal(h.calls.length,2);
  });
  await scenario('malformed routing is rejected before any Google read',async()=>{
   const h=harness(['japan']);await assert.rejects(loadSheets({token:'synthetic',sources:h.sources,fetchImpl:h.fetchImpl,bookingSourceMode:{v:1,trips:{japan:'d1',unknown:'sheets'}}}),/table_booking_config/);assert.equal(h.calls.length,0);
  });
  await scenario('selected booking authority cannot fall back to legacy Website Data',async()=>{
   const h=harness(['japan']);await assert.rejects(loadSheets({token:'synthetic',sources:{},fetchImpl:h.fetchImpl,bookingSourceMode:{v:1,trips:{japan:'d1'}},bookingSourceToken:'1'.repeat(64)}),/D1 booking source requires reviewed entity routing/);assert.equal(h.calls.length,2);
  });
 }finally{entity.load=original;}
 console.log(JSON.stringify({suite:'import-booking-mode',passed,remoteOperations:0}));
})().catch(error=>{console.error(error);process.exitCode=1;});
