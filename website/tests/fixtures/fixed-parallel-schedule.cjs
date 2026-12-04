// Fictional fixed branch appointments with shared meals and hotel endpoints.
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const rows=require('../test-schedule-flex.cjs').fixture().filter(row=>!row[14]);
 const rulesRow=rows.find(row=>row[11]==='itineraryRules'),config=JSON.parse(rulesRow[12]),rules=config.scheduling;
 const first=rows.find(row=>row[10]==='stop-0-0'),date=first[0],routeRow=rows.find(row=>row[11]==='route '+date),route=JSON.parse(routeRow[12]);
 const extra=clone(first);extra[10]='parallel-stop';extra[7]='Second fixed appointment';extra[20]='第二项固定安排';extra[9]='Distinct second-branch instructions';extra[21]='保留第二分支说明';
 for(const col of [14,15,16,17,24,25,26,27,30,31])extra[col]='';rows.splice(rows.indexOf(first)+1,0,extra);
 const laneA=rules.stops.find(stop=>stop.id===first[10]);laneA.kind='fixed';laneA.parallelGroup='branch-a';
 rules.stops.push({...clone(laneA),id:extra[10],parallelGroup:'branch-b'});
 route.stops[0].parallelGroup='branch-a';const branch=clone(route.stops[0]);branch.sourceId=extra[10];branch.parallelGroup='branch-b';branch.guide={about:['Separate branch appointment details','另一分支的安排详情']};route.stops.splice(1,0,branch);
 rows.filter(row=>row[0]===date).forEach((row,i)=>{row[5]=i+1;route.stops[i].sourceOrder=i+1;});routeRow[12]=JSON.stringify(route);
 const names=new Map(rows.filter(row=>/^\d{4}-/.test(String(row[0]))).map(row=>[row[10],[row[7],row[20]]]));names.set('hotel',['Example Hotel','示例酒店']);
 const points=[...names.keys()],templates=[];rules.links=rules.days.flatMap(day=>points.flatMap(from=>points.filter(to=>to!==from).map(to=>({date:day.date,from,to,minutes:10}))));
 for(const[index,link]of rules.links.entries()){
  const endpoints=[link.from,link.to].map(id=>rules.stops.find(rule=>rule.id===id)).filter(rule=>rule?.parallelGroup);
  if(endpoints.some(rule=>rows.find(row=>row[10]===rule.id)[0]!==link.date)||new Set(endpoints.map(rule=>rule.parallelGroup)).size>1)continue;
  const lane=endpoints[0]?.parallelGroup;
  templates.push({date:link.date,from:link.from,to:link.to,journey:{id:'parallel-edge-'+index,...(lane?{parallelGroup:lane}:{}),title:[names.get(link.from)[0]+' to '+names.get(link.to)[0],names.get(link.from)[1]+'到'+names.get(link.to)[1]],note:['Distinct prepared route '+index,'保留路线'+index],legs:[{from:names.get(link.from),to:names.get(link.to),mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://www.google.com/maps/?q=synthetic-parallel-'+index}]}});
 }
 config.schedulingRoutes=templates;rulesRow[12]=JSON.stringify(config);
 const plan=rows.filter(row=>/^\d{4}-/.test(String(row[0]))).map(row=>{const r=JSON.parse(rows.find(r=>r[11]==='route '+row[0])[12]),stop=r.stops.find(stop=>stop.sourceId===row[10]);return{id:row[10],date:row[0],start:stop.timing.start,minutes:stop.timing.minutes,skipped:false};});
 const groups=require('../../scripts/schedule-routes.cjs').journeys(plan,rules,templates);
 for(const row of rows.filter(row=>String(row[11]).startsWith('route '))){const route=JSON.parse(row[12]);route.journey=groups.get(row[11].slice(6));row[12]=JSON.stringify(route);}
 return rows;
}
module.exports={fixture};
