// Synthetic scheduling fixture; importing it performs no tests or build.
const {snapshot}=require('./site.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
function fixture(){
 const rows=copy(snapshot().example),overview=rows.find(r=>r[11]==='overview');const config=JSON.parse(overview[12]);config.timelineTiming='planned';overview[12]=JSON.stringify(config);
 const result=[rows[0],...rows.slice(1).filter(r=>!r[0]&&!String(r[11]).startsWith('route '))];
 for(const [day,source]of rows.slice(1).filter(r=>r[0]).entries()){
  const date=source[0],route={stops:[],journey:[{id:'start-'+day,placement:'start',suggestedStart:'08:30',title:['Hotel to visit','酒店到景点'],legs:[{from:['Example Hotel','示例酒店'],to:['Example Garden','示例花园'],mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://example.org/map'}]},
   {id:'end-'+day,placement:'end',suggestedStart:'19:00',suggestedArrival:'19:30',title:['Return to hotel','返回酒店'],legs:[{from:['Example Dinner','示例晚餐'],to:['Example Hotel','示例酒店'],mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://example.org/map'}]}]};
  for(const [index,start]of ['09:00','12:00','18:00'].entries()){
   const row=copy(source);row[4]='Example Hotel';row[5]=index+1;row[6]=start;row[7]=['Example Garden','Example Lunch','Example Dinner'][index]+' '+day;row[8]=index?'Food':'Visit';row[9]='Synthetic fixed description '+index;row[10]='stop-'+day+'-'+index;row[20]=['示例花园','示例午餐','示例晚餐'][index]+day;row[21]='示例固定说明'+index;row[28]=start;row[29]=index?'用餐':'游览';result.push(row);
   route.stops.push({sourceOrder:index+1,timing:{start,minutes:60},...(index?{meal:index===1?'lunch':'dinner'}:{photo:'example-photo',guide:{about:['Fixed guide content','固定指南内容']}})});
  }
  result.push([...Array(11).fill(''),'route '+date,JSON.stringify(route)]);
 }
 return result;
}
module.exports={fixture};
