// Explicit fictional constraint preparation for the isolated dummy workbook.
// Never called by a production reader; never infers verified opening hours.
const assert=require('node:assert/strict');
const {headers}=require('./table-schedule.cjs');
const {inspect}=require('./trip-template-contract.cjs');
function prepare(envelope,now=new Date().toISOString()){
 assert.equal(envelope.trip,'demo');const e=structuredClone(envelope),m=inspect(e.tabs,{sharedProfiles:e.sharedProfiles}).model;
 assert.ok(e.tabs.Availability.slice(1).every(r=>['synthetic','unverified'].includes(r[6])),'Do not replace real evidence');
 const n=s=>Number(s.slice(0,2))*60+Number(s.slice(3)),time=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0');
 e.tabs['Schedule policy']=[headers['Schedule policy'],['Evidence','synthetic-demo'],['Verified at',now],['Valid until',new Date(Date.parse(now)+7*86400000).toISOString()]];
 e.tabs['Meal exceptions']=[headers['Meal exceptions']];
 e.tabs['Schedule days']=[headers['Schedule days']];e.tabs['Schedule followers']=[headers['Schedule followers']];
 const flights=new Map(m.tables.Flights.map(f=>[f['Flight ID'],f]));
 e.tabs.Availability=[e.tabs.Availability[0]];
 for(const d of m.tables.Days){
  const events=m.events.filter(s=>s.date===d.Date).sort((a,b)=>a.Order-b.Order),first=events[0],last=events.at(-1);
  e.tabs['Schedule days'].push([d['Day ID'],first.start,'23:00',first['Flight ID']?flights.get(first['Flight ID'])['From place']:first['Place ID'],last['Flight ID']?flights.get(last['Flight ID'])['To place']:last['Place ID']]);
  for(const s of events){
   const editable=s.Party==='all'&&['attraction','rest','lunch','dinner'].includes(s.Kind);
   const dates=s.Kind==='attraction'&&editable?m.tables.Days.filter(candidate=>candidate['City ID']===d['City ID']&&m.tables.Stays.some(stay=>stay['Check-in date']<=d.Date&&stay['Check-out date']>d.Date&&stay['Check-in date']<=candidate.Date&&stay['Check-out date']>candidate.Date)):[d];
   for(const candidate of dates){const min=!editable?s.minutes:s.Kind==='lunch'?45:s.Kind==='attraction'?60:s.Kind==='rest'?15:s.minutes;
    e.tabs.Availability.push([s['Event ID'],candidate.Date,editable||s.Kind==='hotel_return'?'09:00':s.start,editable||s.Kind==='hotel_return'?time((s.Kind==='hotel_return'?23*60:s.Kind==='dinner'?22*60:21*60)-min):s.start,String(min),editable?'yes':'no','synthetic','https://example.org/fictional-scheduling-only',now,(s.State==='optional'?'Optional. ':'')+'Fictional demo only; not verified hours or travel.']);
   }
   if(s.Kind==='lunch')e.tabs['Meal exceptions'].push([s['Event ID'],'Fictional short-break example; allow at least 45 minutes and retain connecting travel. A usual sit-down lunch remains 90 minutes.','虚构的短休息示例：至少预留45分钟，并保留衔接交通时间；通常坐下来吃午餐仍预留90分钟。','synthetic','https://example.org/fictional-scheduling-only']);
   if(s.Kind==='hotel_return'){const dinner=events.find(p=>p.Kind==='dinner');assert.ok(dinner);e.tabs['Schedule followers'].push([s['Event ID'],dinner['Event ID'],String(n(s.start)-n(dinner.start))]);}
  }
 }
 const used=new Set(m.events.map(s=>s['Place ID']).filter(Boolean));for(const f of m.tables.Flights){used.add(f['From place']);used.add(f['To place']);}
 const direct=new Map();for(const d of m.tables.Days){const all=m.events.filter(s=>s.date===d.Date&&!['skipped','deferred'].includes(s.State));for(const group of ['all','couple','parents']){const lane=all.filter(s=>s.Party==='all'||s.Party===group).sort((a,b)=>a.Order-b.Order);for(let i=1;i<lane.length;i++){const a=lane[i-1],b=lane[i];if(!a['Flight ID']&&!b['Flight ID']&&!['transfer','hotel_return'].includes(b.Kind))direct.set(JSON.stringify([d['Day ID'],a['Place ID'],b['Place ID']]),Math.min(15,Math.max(0,n(b.start)-n(a.start)-a.minutes)));}}}
 const original=envelope.tabs['Travel links'].slice(1),links=[envelope.tabs['Travel links'][0]];
 for(const d of m.tables.Days)for(const from of used)for(const to of used){if(from===to)continue;const prior=original.find(r=>r[0]===from&&r[1]===to);const airport=m.tables.Places.find(p=>p['Place ID']===from)?.Kind==='airport'||m.tables.Places.find(p=>p['Place ID']===to)?.Kind==='airport';links.push([from,to,d['Day ID'],String(direct.has(JSON.stringify([d['Day ID'],from,to]))?direct.get(JSON.stringify([d['Day ID'],from,to])):prior?Number(prior[3]):airport?45:15),'walk','synthetic','https://example.org/fictional-scheduling-only']);}
 e.tabs['Travel links']=links;return e;
}
module.exports={prepare};
