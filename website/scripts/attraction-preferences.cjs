// Private planning analysis only. Never included in the public trip projection.
const assert=require('node:assert/strict');
function analyze(records,{traveller,selectedIds=[]}={}){
 assert.ok(Array.isArray(records)&&typeof traveller==='string'&&traveller.trim(),'Preference records and traveller required');
 const ids=new Set(),selected=new Set(selectedIds);assert.equal(selected.size,selectedIds.length,'Duplicate selected attraction');
 for(const record of records){
  assert.ok(record&&Object.keys(record).every(k=>['id','city','ratings','mustDo'].includes(k)),'Unknown preference field');
  assert.ok(typeof record.id==='string'&&record.id.trim()&&!ids.has(record.id),'Stable unique attraction ID required');ids.add(record.id);
  assert.ok(typeof record.city==='string'&&record.city.trim(),'Attraction city required');
  assert.ok(record.ratings&&typeof record.ratings==='object'&&!Array.isArray(record.ratings),'Individual ratings required');
  for(const [person,score]of Object.entries(record.ratings))assert.ok(person.trim()&&(score===null||Number.isInteger(score)&&score>=0&&score<=10),'Rating must be null or an integer from 0 to 10');
  assert.ok(record.mustDo&&typeof record.mustDo==='object'&&!Array.isArray(record.mustDo),'Individual must-do flags required');
  for(const [person,flag]of Object.entries(record.mustDo))assert.ok(person.trim()&&typeof flag==='boolean','Invalid individual must-do flag');
 }
 for(const id of selected)assert.ok(ids.has(id),'Selected attraction is absent from inventory');
 const summarize=list=>{
  const scores=list.map(r=>r.ratings[traveller]).filter(Number.isInteger).sort((a,b)=>a-b),count=scores.length,total=scores.reduce((s,n)=>s+n,0);
  return {count,total,mean:count?total/count:null,median:count?(scores[Math.floor((count-1)/2)]+scores[Math.floor(count/2)])/2:null,bands:{high:scores.filter(n=>n>=7).length,veryHigh:scores.filter(n=>n>=9).length,medium:scores.filter(n=>n>=4&&n<=6).length,low:scores.filter(n=>n<=3).length}};
 };
 const high=records.filter(r=>Number.isInteger(r.ratings[traveller])&&r.ratings[traveller]>=7),retained=high.filter(r=>selected.has(r.id));
 return {traveller,all:summarize(records),cities:Object.fromEntries([...new Set(records.map(r=>r.city))].map(city=>[city,summarize(records.filter(r=>r.city===city))])),mustDo:records.filter(r=>r.mustDo[traveller]===true).map(r=>r.id),coverage:{selected:retained.length,available:high.length,selectedPoints:retained.reduce((n,r)=>n+r.ratings[traveller],0),availablePoints:high.reduce((n,r)=>n+r.ratings[traveller],0)}};
}
module.exports={analyze};
