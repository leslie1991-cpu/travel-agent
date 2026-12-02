// Consolidated source prerequisites. Never emits labels, URLs or private values.
const {importTrip}=require('./import-website-data.cjs');
function audit(rows,trip){
 const data=importTrip(rows,trip),find=key=>{const i=rows.findIndex(r=>r[11]===key);return i<0?'Website Data!L:M':'Website Data!M'+(i+1);};
 const findings=[],add=(code,path,source,owner='source')=>findings.push({code,path,source,owner});
 const overview=data.sections.overview,rules=data.sections.itineraryRules??{};
 for(const [name,config]of [['quiz',overview.quiz?.sync],['dinner',overview.dinnerVoting],['feed',overview.dataFeed],['editor',overview.scheduleEditor]])
  if(!config?.endpoint)add(name+'-endpoint-missing','sections.overview.'+({quiz:'quiz.sync',dinner:'dinnerVoting',feed:'dataFeed',editor:'scheduleEditor'}[name]),find('overview'),'google-activation');
 if(overview.quiz?.themes?.length!==6)add('six-active-themes-required','sections.overview.quiz.themes',find('overview'));
 if(overview.timelineTiming!=='planned')add('complete-timeline-required','sections.overview.timelineTiming',find('overview'));
 for(const name of ['scheduling','schedulingJourneys','schedulingRoutes'])if(!rules[name])add('verified-'+name+'-missing','sections.itineraryRules.'+name,find('itineraryRules'));
 const ids=new Set();
 for(const [r,row]of rows.entries())if(/^\d{4}-\d\d-\d\d$/.test(String(row[0]))){
  if(!row[10])add('stable-stop-id-missing','days['+row[0]+'].stops['+(Number(row[5])-1)+'].id','Website Data!K'+(r+1));
  else if(ids.has(row[10]))add('stable-stop-id-duplicate','days['+row[0]+'].stops.id','Website Data!K'+(r+1));
  else ids.add(row[10]);
 }
 for(const day of data.days){
  const route=data.sections.route?.[day.date],path='sections.route['+day.date+']',cell=find('route '+day.date);
  if(!route){add('route-source-integration-required',path,cell,'implementation');continue;}
  if(route.dinner)add('separate-dinner-source-integration',path+'.dinner',cell,'implementation');
  if(data.sections.arrival?.[day.date]?.journey?.length)add('arrival-source-integration','sections.arrival['+day.date+'].journey',find('arrival '+day.date),'implementation');
  if(route.stops?.length!==day.stops.length)add('split-or-unbound-source-integration',path+'.stops',cell,'implementation');
  for(const [i,stop]of (route.stops??[]).entries()){
   const p=path+'.stops['+i+']';
   if(!stop.sourceId)add('explicit-stop-binding-required',p+'.sourceId',cell);
   for(const field of ['sourcePart','parallelGroup','leg'])if(stop[field]!==undefined)add('structured-stop-source-integration',p+'.'+field,cell,'implementation');
   if(!stop.timing)add('stop-timing-required',p+'.timing',cell);
  }
  for(const [i,group]of (route.journey??[]).entries())if(group.meals?.length)add('journey-meal-source-integration',path+'.journey['+i+'].meals',cell,'implementation');
 }
 return {v:1,trip,stableStops:ids.size,findings,counts:findings.reduce((counts,f)=>{counts[f.owner]=(counts[f.owner]??0)+1;return counts;},{}),
  scope:'Source prerequisites and known adapter gaps only. Endpoint presence does not prove deployment, authorization, verified constraints or live synchronization.'};
}
module.exports={audit};
