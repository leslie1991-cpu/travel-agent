// Read-only diagnostics. It never invents constraints, modifies a source or
// turns code readiness into account/deployment/browser activation.
const assert=require('node:assert/strict');
const feed=require('./entity-table-feed.cjs'),schedule=require('./entity-time-schedule.cjs');
function inspect(envelope,{now=Date.now(),publicFlightDetails=false}={}){
 const validated=feed.read(envelope,{publicFlightDetails}),trip=validated.source.tripSource.trips[envelope.trip],issues=[];
 const add=(owner,code,location,field,message)=>issues.push({owner,code,location,field,message});
 if(trip.sections.overview?.timelineTiming!=='planned')add('source','timeline_not_prepared',{table:'Trip Context',field:'Timeline timing'},'overview.timelineTiming','Prepare the complete timeline before direct scheduling.');
 const rules=trip.sections.itineraryRules;
 if(!rules?.scheduling)add('source','constraints_absent',{sheet:'Planning',section:'Schedule fields'},'itineraryRules.scheduling','Verified day endpoints, availability, visit minima, evidence expiry and connecting travel allowances are absent.');
 if(!rules?.schedulingJourneys)add('source','journey_bindings_absent',{sheet:'Planning',section:'Schedule fields'},'itineraryRules.schedulingJourneys','Explicit retained journey/meal edge bindings are absent.');
 const header=envelope.tabs.Plan?.[0],idColumn=header?.indexOf('Declared source ID');
 assert.ok(idColumn>=0,'Missing Plan identity column');
 for(const row of envelope.tabs.Plan.slice(1))if(!row[idColumn])add('source','explicit_stop_id_absent',{table:'Plan',rowId:row[0],field:'Declared source ID'},'declaredSourceId','An explicit stable source ID is needed; do not join scheduling records by translated names.');
 for(const [date,arrival]of Object.entries(trip.sections.arrival??{}))if(arrival!==null&&arrival!==undefined)add('code','arrival_adapter_pending',{date,section:'arrival'},'arrival.'+date,'Arrival layouts still need a source-preserving scheduling adapter; do not remove or flatten them to activate saves.');
 // Structural day/skip capability is a separate implementation gap, even when
 // time-only source readiness succeeds. Never mislabel it as a data request.
 const capabilities={sameDayTime:false,crossDay:false,skipRestore:false};
 let diagnostic=null;
 try{schedule.factory(now,{publicFlightDetails}).describe(schedule.encode(envelope));capabilities.sameDayTime=true;}
 catch(error){diagnostic=error.message;}
 if(diagnostic&&!issues.length)add('source_or_adapter','constraint_or_shape_check_failed',{sheet:'Planning',section:'Schedule fields'},'scheduling',diagnostic);
 return {v:1,trip:envelope.trip,sourceRevision:validated.sourceRevision,manifestDigest:envelope.manifestDigest,capabilities,writesEnabled:false,issues,remainingCode:['Cross-day moves/reordering and reversible skip/restore need structural source transactions.'],activation:['Verified current source constraints and supported source layouts','Google two-editor authentication/protection and actual save/read-back','Existing host refresh and approved browser verification']};
}
if(require.main===module){
 const args=process.argv.slice(2);if(args.length!==2||args[0]!=='--source')throw Error('Usage: node website/scripts/entity-schedule-readiness.cjs --source <private-current-envelope.json>');
 const envelope=JSON.parse(require('node:fs').readFileSync(args[1],'utf8'));console.log(JSON.stringify(inspect(envelope,{publicFlightDetails:true}),null,2));
}
module.exports={inspect};
