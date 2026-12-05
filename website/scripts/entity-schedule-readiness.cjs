// Read-only diagnostics. It never invents constraints, modifies a source or
// turns code readiness into account/deployment/browser activation.
const assert=require('node:assert/strict');
const feed=require('./entity-table-feed.cjs'),schedule=require('./entity-time-schedule.cjs'),structural=require('./entity-structural-schedule.cjs');
function inspect(envelope,{now=Date.now(),publicFlightDetails=false}={}){
 const validated=feed.read(envelope,{publicFlightDetails}),trip=validated.source.tripSource.trips[envelope.trip],issues=[];
 const add=(owner,code,location,field,message)=>issues.push({owner,code,location,field,message});
 if(trip.sections.overview?.timelineTiming!=='planned')add('source','timeline_not_prepared',{table:'Trip Context',field:'Timeline timing'},'overview.timelineTiming','Prepare the complete timeline before direct scheduling.');
 const rules=trip.sections.itineraryRules,scope=require('./schedule-scope.cjs').partition(trip);
 if(!rules?.scheduling)add('source','constraints_absent',{sheet:'Planning',section:'Schedule fields'},'itineraryRules.scheduling','Verified day endpoints, availability, visit minima, evidence expiry and connecting travel allowances are absent.');
 if(!rules?.schedulingJourneys&&!rules?.schedulingRoutes)add('source','journey_bindings_absent',{sheet:'Planning',section:'Schedule fields'},'itineraryRules.schedulingJourneys','Explicit retained journey/meal edge bindings are absent.');
 if(rules?.scheduling&&!rules?.schedulingRoutes)add('source','structural_routes_absent',{sheet:'Planning',section:'Schedule fields'},'itineraryRules.schedulingRoutes','Verified alternative connections are needed for cross-day moves, reorder and skip/restore.');
 const header=envelope.tabs.Plan?.[0],idColumn=header?.indexOf('Declared source ID');
 assert.ok(idColumn>=0,'Missing Plan identity column');
 for(const row of envelope.tabs.Plan.slice(1))if(!row[idColumn])add('source','explicit_stop_id_absent',{table:'Plan',rowId:row[0],field:'Declared source ID'},'declaredSourceId','An explicit stable source ID is needed; do not join scheduling records by translated names.');
 for(const date of Object.keys(trip.sections.arrival??{}))if(!scope.protectedDates.includes(date))add('code','arrival_adapter_pending',{date,section:'arrival'},'arrival.'+date,'Editing arrival layouts needs a source-preserving adapter; an explicit source schedulingScope can keep arrivals read-only while enabling prepared later days.');
 for(const [date,route]of Object.entries(trip.sections.route??{})){
  if(scope.protectedDates.includes(date))continue;
  if(route.journey?.some(group=>group.meals?.length)&&!rules?.schedulingRoutes)add('source','journey_meals_structural_pending',{date,section:'route'},'route.'+date+'.journey','Retained journey meals need prepared schedulingRoutes with explicit meal paths before structural moves or skips.');
  const constraint=stop=>rules?.scheduling?.stops.find(rule=>rule.id===(stop.sourcePart?stop.sourceId+'-part-'+stop.sourcePart:stop.sourceId)),fixed=stop=>['fixed','transfer'].includes(constraint(stop)?.kind);
  if(route.stops?.some(stop=>stop.sourcePart?(constraint(stop)&&constraint({sourceId:stop.sourceId})&&(!fixed(stop)||stop.parallelGroup||!fixed({sourceId:stop.sourceId}))):(stop.parallelGroup||stop.leg)&&constraint(stop)&&!fixed(stop)))add('code','rich_structural_pending',{date,section:'route'},'route.'+date+'.stops','Flexible split/parallel and movable embedded-transfer structural integration remains unfinished; retain all source records.');
 }
 const capabilities={sameDayTime:false,crossDay:false,skipRestore:false};
 let diagnostic=null;
 try{schedule.factory(now,{publicFlightDetails}).describe(schedule.encode(envelope));capabilities.sameDayTime=true;}
 catch(error){diagnostic=error.message;}
 try{structural.describe(envelope,{now,publicFlightDetails});capabilities.crossDay=true;capabilities.skipRestore=true;capabilities.sameDayTime=true;diagnostic=null;}catch(error){if(!diagnostic)diagnostic=error.message;}
 if(diagnostic&&!issues.length)add('source_or_adapter','constraint_or_shape_check_failed',{sheet:'Planning',section:'Schedule fields'},'scheduling',diagnostic);
 return {v:1,trip:envelope.trip,sourceRevision:validated.sourceRevision,manifestDigest:envelope.manifestDigest,supportedDates:scope.supportedDates,protectedDates:scope.protectedDates,capabilities,writesEnabled:false,issues,remainingCode:[...new Set(issues.filter(issue=>issue.owner==='code').map(issue=>issue.message))],activation:['Verified current source constraints and supported source layouts','Reviewed stored baseline layout and all downstream scheduling authority/pin readers','Google authentication for every configured editor, protection and actual save/read-back','Existing host refresh and approved browser verification']};
}
if(require.main===module){
 const args=process.argv.slice(2);if(args.length!==2||args[0]!=='--source')throw Error('Usage: node website/scripts/entity-schedule-readiness.cjs --source <private-current-envelope.json>');
 const envelope=JSON.parse(require('node:fs').readFileSync(args[1],'utf8'));console.log(JSON.stringify(inspect(envelope,{publicFlightDetails:true}),null,2));
}
module.exports={inspect};
