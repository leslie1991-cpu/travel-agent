const fs=require('node:fs');
const path=require('node:path');
const {execFile}=require('node:child_process');const {promisify}=require('node:util');const curl=promisify(execFile);
const output=path.resolve(__dirname,'../dist');
const data=JSON.parse(fs.readFileSync(path.join(output,'trips.json')));
const shift=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
async function build({key,timezone}){
 const {days,sections}=data.trips[key];
 const entries=days.flatMap(({date,title})=>{const p=sections.weather?.[date]??sections.weather?.[title];return p?[[date,p.slice(2,4)]]:[];});
 if(!entries.length)return [key,{}];
 const coords=[...new Map(entries.map(([,p])=>[p.join(','),p])).values()];
 const first=entries[0][0];
 const jobs=[2023,2024,2025].map(async year=>{
  const convert=date=>String(year+Number(date.slice(0,4))-Number(first.slice(0,4)))+date.slice(4);
  const params=new URLSearchParams({latitude:coords.map(p=>p[0]).join(','),longitude:coords.map(p=>p[1]).join(','),timezone,hourly:'temperature_2m',start_date:shift(convert(first),-3),end_date:shift(convert(entries.at(-1)[0]),3)});
  const {stdout}=await curl('curl',['-fsSL','--retry','1','-m','20','https://historical-forecast-api.open-meteo.com/v1/forecast?'+params],{maxBuffer:3000000});
  const raw=JSON.parse(stdout);const sites=Array.isArray(raw)?raw:[raw];
  if(sites.length!==coords.length)throw Error('Missing coordinates: '+key);
  return Object.fromEntries(entries.map(([date,pos])=>{
   const {time,temperature_2m:temps}=sites[coords.findIndex(p=>p.join(',')===pos.join(','))].hourly;
   const start=shift(convert(date),-3),end=shift(convert(date),3);
   const hours=Array.from({length:24},()=>[]);
   time.forEach((t,i)=>{if(t.slice(0,10)>=start&&t.slice(0,10)<=end&&Number.isFinite(temps[i]))hours[Number(t.slice(11,13))].push(temps[i]);});
   if(hours.some(x=>x.length!==7))throw Error('Incomplete hourly samples: '+date);
   return [date,hours];
  }));
 });
 const sets=await Promise.all(jobs);
 return [key,Object.fromEntries(entries.map(([date])=>[date,sets[0][date].map((_,h)=>{
  const values=sets.flatMap(s=>s[date][h]);return Math.round(10*values.reduce((a,b)=>a+b,0)/values.length)/10;
 })]))];
}
Promise.all(data.registry.map(build)).then(rows=>{
 for(const [key,hoursByDate] of rows){
  console.log(key+'\t'+JSON.stringify({source:'Open-Meteo Historical Forecast API',referenceSeasons:[2023,2024,2025],hoursByDate}));
 }
}).catch(e=>{console.error(e.message);process.exitCode=1;});
