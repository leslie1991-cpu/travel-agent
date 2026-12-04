const a=require('node:assert/strict'),{analyze}=require('../scripts/attraction-preferences.cjs');
const records=[{id:'a',city:'North',ratings:{one:0,two:10},mustDo:{}},{id:'b',city:'North',ratings:{one:8},mustDo:{}},{id:'c',city:'South',ratings:{one:null},mustDo:{one:true}},{id:'d',city:'South',ratings:{one:7},mustDo:{two:true}}],copy=structuredClone(records);
const result=analyze(records,{traveller:'one',selectedIds:['b','c']});
a.equal(result.all.count,3);a.equal(result.all.total,15);a.equal(result.all.median,7);a.equal(result.cities.North.mean,4);a.equal(result.cities.South.count,1);
a.deepEqual(result.mustDo,['c']);a.deepEqual(result.coverage,{selected:1,available:2,selectedPoints:8,availablePoints:15});a.deepEqual(records,copy);
a.equal(analyze(records,{traveller:'two'}).all.count,1);a.deepEqual(analyze(records,{traveller:'two'}).mustDo,['d']);
a.equal(analyze(records,{traveller:'new'}).all.mean,null);a.equal(analyze(records,{traveller:'new'}).all.median,null);
for(const bad of [-1,11,1.5,'8',undefined]){const rows=structuredClone(records);rows[0].ratings.one=bad;a.throws(()=>analyze(rows,{traveller:'one'}));}
a.throws(()=>analyze([...records,records[0]],{traveller:'one'}));a.throws(()=>analyze([{...records[0],city:''}],{traveller:'one'}));a.throws(()=>analyze([{...records[0],extra:true}],{traveller:'one'}));
a.throws(()=>analyze(records,{traveller:'one',selectedIds:['unknown']}));a.throws(()=>analyze(records,{traveller:'one',selectedIds:['a','a']}));
console.log('Private attraction analysis passed: stable IDs, independent individual ratings/must-dos, zero versus unrated, rating bounds, derived city statistics, selected coverage and immutable resumable inputs.');
