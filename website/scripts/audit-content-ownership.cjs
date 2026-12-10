const assert=require('node:assert/strict');
const {importTrip}=require('./import-website-data.cjs');
const {digest}=require('./itinerary-diff.cjs');
const column=n=>{let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
const cell=(r,c)=>'Website Data!'+column(c)+(r+1);
function audit(rows,trip,{storedAssetPaths}={}){
 const imported=importTrip(rows,trip,{storedAssetPaths}),configs=new Map(),owners=[],overlaps=[];
 for(const [r,row]of rows.entries())if(r&&row[11])configs.set(row[11],cell(r,12));
 const add=(path,source,kind='sheet')=>owners.push({path,source,kind});
 for(const [key,root]of configs){const [section,date]=key.split(' ');add('sections.'+section+(date?'.'+date:''),root);}
 for(const [i,day]of imported.days.entries()){
  const source=rows.map((row,r)=>({row,r})).filter(x=>x.row[0]===day.date),first=source[0].r;
  for(const [field,c]of Object.entries({date:0,dayNumber:1,title:2,summary:3,lodging:4,titleZh:18,summaryZh:19}))add('days['+i+'].'+field,cell(first,Number(c)));
  add('days['+i+'].label',cell(first,0),'derived');
  const recommendation=source.find(x=>x.row[22]||x.row[23]);if(recommendation)add('days['+i+'].recommendation',cell(recommendation.r,22)+':X'+(recommendation.r+1));
  for(const [j,item]of source.entries())for(const [field,c]of Object.entries({id:10,time:6,timeZh:28,title:7,titleZh:20,type:8,typeZh:29,note:9,noteZh:21}))if(item.row[c]!==undefined&&item.row[c]!=='')add('days['+i+'].stops['+j+'].'+field,cell(item.r,Number(c)));
  const route=imported.sections.route[day.date];
  for(const [index,overlay]of (route?.stops??[]).entries()){
   const order=overlay.sourceId?day.stops.findIndex(stop=>stop.id===overlay.sourceId)+1:overlay.sourceOrder;
   if(!order)continue;const base=day.stops[order-1],sourceRow=source[order-1].r;
   for(const [field,c]of Object.entries({title:7,time:6,type:8,note:9}))if(overlay[field]!==undefined){
    const visible=Array.isArray(overlay[field])?overlay[field][0]:overlay[field];
    overlaps.push({date:day.date,card:index,field,effective:configs.get('route '+day.date)+'#/stops/'+index+'/'+field,retained:cell(sourceRow,Number(c)),status:visible===base[field]?'duplicate-display-value':'distinct-display-override'});
   }
  }
 }
 for(const [r,row]of rows.entries())if(r){if(row[24])add('images.'+row[24],cell(r,24)+':AF'+(r+1));if(row[14])add('schedules.'+row[14]+'.'+row[15],cell(r,14)+':R'+(r+1));}
 const unowned=[];for(const section of Object.keys(imported.sections))if(!owners.some(x=>x.path==='sections.'+section||x.path.startsWith('sections.'+section+'.'))&&Object.keys(imported.sections[section]??{}).length)unowned.push('sections.'+section);
 assert.equal(unowned.length,0,'Imported source section has no owner');
 return {v:1,trip,sourceDigest:digest(imported),owners,overlaps,
  external:[{area:'media-files',owner:'website assets',sheetRole:'paths, bilingual alt text and references'},
   {area:'travel-atlas',owner:'approved travel-history input and generated assets',sheetRole:'not currently managed by the trip workbook'},
   {area:'live-weather',owner:'weather provider',sheetRole:'destination coordinates and prepared historical data'},
   {area:'ui-preferences-and-unshared-progress',owner:'browser storage',sheetRole:'no shared result until acknowledged by results service'}],
  counts:{days:imported.days.length,stops:imported.days.flatMap(d=>d.stops).length,configurations:configs.size,owners:owners.length,overlaps:overlaps.length},
  scope:'Source mapping and structural overlaps only; not live-site parity or semantic equivalence certification.'};
}
module.exports={audit,column};
