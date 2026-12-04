// Fictional source-owned journey meals: arrival lunch after transport, island
// lunch before transport, and composite dinner/hotel returns on both days.
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture({withPool=false}={}){
 const original=require('../test-schedule-flex.cjs').fixture().filter(row=>!row[14]),rows=original.filter(row=>!/^stop-\d-[12]$/.test(row[10]??'')),cr=rows.find(row=>row[11]==='itineraryRules'),config=JSON.parse(cr[12]),rules=config.scheduling,meals={},anchors={};
 for(const [index,day]of rules.days.entries()){
  const rr=rows.find(row=>row[11]==='route '+day.date),route=JSON.parse(rr[12]),source=rows.find(row=>row[10]==='stop-'+index+'-0'),anchor=clone(source);anchor[10]='fixed-anchor-'+index;anchor[7]='Retained hotel rest '+index;anchor[20]='保留酒店休息'+index;anchor[6]=anchor[28]='14:00';anchor[9]='Distinct source hotel-rest guidance';anchor[21]='独特酒店休息说明';for(const col of [11,12,14,15,16,17,24,25,26,27,30,31])anchor[col]='';anchor[5]=2;rows.splice(rows.indexOf(source)+1,0,anchor);anchors[day.date]=anchor[10];
  const primary=route.stops[0],overlay={...clone(primary),sourceId:anchor[10],sourceOrder:2,time:['14:00','14:00'],timing:{start:'14:00',minutes:60},guide:{about:['Retained rest details','保留休息详情']}};
  route.stops=[primary,overlay];rr[12]=JSON.stringify(route);
  const base=rules.stops.find(stop=>stop.id===primary.sourceId);rules.stops.push({...clone(base),id:anchor[10],kind:'fixed'});
  meals[day.date]=route.journey.flatMap(group=>group.meals??[]);
  const lunch={id:'stop-'+index+'-1',kind:'lunch',title:['Retained lunch '+index,'保留午餐'+index],note:['Unique lunch logistics and meal guidance','独特午餐安排说明'],placement:index?'before':'after',timing:{start:'12:00',minutes:90}};
  const dinner={id:'stop-'+index+'-2',kind:'dinner',title:['Retained dinner '+index,'保留晚餐'+index],note:['Unique dinner and return guidance','独特晚餐及返程说明'],placement:'after',timing:{start:'18:00',minutes:60}};meals[day.date]=[lunch,dinner];
  for(const rule of rules.stops)if(['lunch','dinner'].includes(rule.kind))rule.minimumMinutes=1;
 }
 const names=new Map(rows.filter(row=>/^\d{4}-/.test(String(row[0]))).map(row=>[row[10],[row[7],row[20]]]));names.set('hotel',['Example Hotel','示例酒店']);for(const ms of Object.values(meals))for(const meal of ms)names.set(meal.id,meal.title);
 const all=[...names.keys()],physical=all.filter(id=>!Object.values(meals).flat().some(meal=>meal.id===id));
 rules.links=rules.days.flatMap((day,index)=>all.flatMap(from=>all.filter(to=>to!==from).map(to=>({date:day.date,from,to,minutes:(index?to===meals[day.date][0].id:from===meals[day.date][0].id&&to===anchors[day.date])?0:10}))));
 const templates=[];for(const day of rules.days)for(const from of physical)for(const to of physical.filter(id=>id!==from)){
  const paths=[[],...(to===anchors[day.date]?[[meals[day.date][0]]]:[]),...(to==='hotel'?[[meals[day.date][1]]]:[])];
  for(const selected of paths){const index=templates.length;templates.push({date:day.date,from,to,...(selected.length?{through:selected.map(meal=>meal.id)}:{}),journey:{id:'meal-route-'+index,title:['Prepared journey '+index,'备妥路线'+index],note:['Retained transport provenance '+index,'保留交通依据'+index],...(selected.length?{meals:clone(selected)}:{}),legs:[{from:names.get(from),to:names.get(to),mode:['Walk','步行'],duration:['Verified synthetic allowance','已核实示例时长'],map:'https://www.google.com/maps/?q=synthetic-meal-'+index}]}});}
 }
 if(withPool)config.foodPool={v:1,restaurants:[],areas:[],meals:[],travel:[],aliases:[]};config.schedulingRoutes=templates;cr[12]=JSON.stringify(config);
 const plan=rules.days.flatMap(day=>[...JSON.parse(rows.find(row=>row[11]==='route '+day.date)[12]).stops.map(stop=>({id:stop.sourceId,timing:stop.timing})),...meals[day.date]].map(stop=>({id:stop.id,date:day.date,start:stop.timing.start,minutes:stop.timing.minutes,skipped:false})));
 const groups=require('../../scripts/schedule-routes.cjs').journeys(plan,rules,templates,{journeyMeals:Object.values(meals).flat().map(meal=>meal.id)});
 for(const rr of rows.filter(row=>String(row[11]).startsWith('route '))){const r=JSON.parse(rr[12]);r.journey=groups.get(rr[11].slice(6));rr[12]=JSON.stringify(r);}
 return rows;
}
module.exports={fixture};
