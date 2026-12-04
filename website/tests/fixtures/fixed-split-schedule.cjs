// Fictional fixed primary/part appointment sharing one retained source row.
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const rows=require('../test-schedule-flex.cjs').fixture().filter(row=>!row[14]),rr=rows.find(row=>String(row[11]).startsWith('route ')),date=rr[11].slice(6),route=JSON.parse(rr[12]),primary=route.stops[0],id=primary.sourceId+'-part-museum';
 const part={...clone(primary),sourcePart:'museum',title:['Fixed museum appointment','固定博物馆预约'],time:['10:30','10:30'],timing:{start:'10:30',minutes:60},guide:{about:['Distinct retained part details','保留分段详情']}};route.stops.splice(1,0,part);rr[12]=JSON.stringify(route);
 const cr=rows.find(row=>row[11]==='itineraryRules'),config=JSON.parse(cr[12]),rules=config.scheduling,base=rules.stops.find(stop=>stop.id===primary.sourceId);base.kind='fixed';rules.stops.push({...clone(base),id});
 const names=new Map(rows.filter(row=>/^\d{4}-/.test(String(row[0]))).map(row=>[row[10],[row[7],row[20]]]));names.set('hotel',['Example Hotel','示例酒店']);names.set(id,part.title);
 const points=[...names.keys()];rules.links=rules.days.flatMap(day=>points.flatMap(from=>points.filter(to=>to!==from).map(to=>({date:day.date,from,to,minutes:from===primary.sourceId&&to===id?0:10}))));
 config.schedulingRoutes=rules.links.flatMap((link,index)=>link.from===primary.sourceId&&link.to===id?[]:[{date:link.date,from:link.from,to:link.to,journey:{id:'split-edge-'+index,title:[names.get(link.from)[0]+' to '+names.get(link.to)[0],names.get(link.from)[1]+'到'+names.get(link.to)[1]],note:['Retained split travel '+index,'保留分段路线'+index],legs:[{from:names.get(link.from),to:names.get(link.to),mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://www.google.com/maps/?q=synthetic-split-'+index}]}}]);cr[12]=JSON.stringify(config);
 const plan=rows.filter(row=>String(row[11]).startsWith('route ')).flatMap(row=>JSON.parse(row[12]).stops.map(stop=>({id:stop.sourcePart?stop.sourceId+'-part-'+stop.sourcePart:stop.sourceId,date:row[11].slice(6),start:stop.timing.start,minutes:stop.timing.minutes,skipped:false})));
 const groups=require('../../scripts/schedule-routes.cjs').journeys(plan,rules,config.schedulingRoutes,{fixedParts:{[id]:primary.sourceId}});
 for(const row of rows.filter(row=>String(row[11]).startsWith('route '))){const r=JSON.parse(row[12]);r.journey=groups.get(row[11].slice(6));row[12]=JSON.stringify(r);}
 return rows;
}
module.exports={fixture};
