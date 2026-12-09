// Pure projection shared by live weather and owner migration. Callers retain
// responsibility for exact Registry/catalog validation and final coherent reads.
const check=value=>{if(!value)throw Error('weather_unavailable');};
export async function buildWeatherContext(trip,info,runtime){
 const locations=new Map();
  for(const day of runtime.days){
   const point=runtime.sections.weather?.[day.date]??runtime.sections.weather?.[day.title];
   if(!point)continue;
   check(Array.isArray(point)&&typeof point[0]==='string'&&typeof point[1]==='string'&&Number.isFinite(point[2])&&Number.isFinite(point[3]));
   // Same destination-only rule as the established browser weather template.
   if(/singapore|新加坡|changi|樟宜/i.test(point.slice(0,2).join(' ')))continue;
   const key=JSON.stringify([point[2],point[3],info.timezone]),bytes=new TextEncoder().encode(key);
   const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
   if(!locations.has(key))locations.set(key,{id:'location-'+digest.slice(0,24),latitude:point[2],longitude:point[3],dates:[]});
   locations.get(key).dates.push(day.date);
  }
 return {id:trip,startDate:info.start,endDate:info.end,timezone:info.timezone,
  status:({Past:'completed',Current:'active',Upcoming:'upcoming'})[info.status],locations:[...locations.values()]};
}
