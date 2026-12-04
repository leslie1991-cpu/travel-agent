const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const {prepare,compile}=require('../scripts/workbook-reading.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const rows=tripRows(0);for(const row of rows.slice(1))if(/^(route|arrival) /.test(String(row[11]))){const c=JSON.parse(row[12]);for(const k of ['cityGuide','regionGuide','topicGuides'])delete c[k];row[12]=JSON.stringify(c);}const r=rows.findIndex(row=>String(row[11]).startsWith('route ')),config=JSON.parse(rows[r][12]);
const article=id=>({id,name:['New reading '+id,'新读物'+id],shortName:[id,'读'+({city:1,region:2,'topic-one':3,'topic-two':4}[id])],icon:'globe',overview:['Overview','概览'],history:['History','历史'],culture:['Culture','文化'],significance:['Significance','意义'],knownFor:[['First claim','第一要点'],['Second claim','第二要点']],facts:[['Interesting detail','有趣细节']],sources:[{url:'https://example.org/reference-one',label:['First source','第一来源']},{url:'https://example.org/reference-two',label:['Second source','第二来源']}],optional:false});
config.cityGuide=article('city');config.regionGuide=article('region');config.topicGuides=[article('topic-one'),article('topic-two')];rows[r][12]=JSON.stringify(config);
const original=structuredClone(rows),stage=prepare(rows,'example'),next=compile(stage,rows,'example');
assert.deepEqual(rows,original);assert.equal(digest(importTrip(next,'example')),digest(importTrip(rows,'example')));assert.equal(stage.tables.Reading.length,5);assert.equal(stage.tables['Article Notes'].length,13);assert.equal(stage.tables['Article Sources'].length,9);
const formatted=structuredClone(stage);for(const table of Object.values(formatted.tables))for(const row of table.slice(1))for(let c=0;c<row.length;c++)row[c]=String(row[c]);assert.equal(digest(importTrip(compile(formatted,rows,'example'),'example')),digest(importTrip(rows,'example')));
const sorted=structuredClone(stage);for(const table of Object.values(sorted.tables))table.splice(1,table.length-1,...table.slice(1).reverse());assert.equal(digest(importTrip(compile(sorted,rows,'example'),'example')),digest(importTrip(rows,'example')));
const edited=structuredClone(stage),h=stage.tables.Reading[0];edited.tables.Reading[1][h.indexOf('History')]='A newly prepared history';const changed=compile(edited,rows,'example');assert.equal(JSON.parse(changed[r][12]).cityGuide.history[0],'A newly prepared history');assert.deepEqual(JSON.parse(changed[r][12]).stops,config.stops,'Attraction cards/guides are a separate untouched family');
for(let n=0;n<rows.length;n++)if(n!==r)assert.deepEqual(changed[n],rows[n],'No quiz, booking, finance or unrelated source changes');
for(const mutate of [
 s=>s.tables.Reading.pop(),s=>s.tables.Reading.push(structuredClone(s.tables.Reading[1])),s=>s.tables.Reading[0].push('Unexpected'),
 s=>s.tables.Reading[1][h.indexOf('Kind')]='topicGuides',s=>s.tables.Reading[1][h.indexOf('Article key')]='renamed-identity',
 s=>s.tables.Reading[1][h.indexOf('Optional')]='maybe',s=>s.tables.Reading[1][h.indexOf('Order')]='1e2',
 s=>s.tables['Article Notes'][1][0]='orphan',s=>s.tables['Article Notes'][1][1]='unknown-section',
 s=>s.tables['Article Sources'][1][1]='another-article',s=>s.tables['Article Sources'].pop(),
 s=>s.bindings.articles[stage.tables.Reading[1][0]].fields.unexpected='string',
]){const invalid=structuredClone(stage);mutate(invalid);assert.throws(()=>compile(invalid,rows,'example'));}
const stale=structuredClone(rows);stale[1][9]+=' newer';assert.throws(()=>compile(stage,stale,'example'),/Source changed/);assert.throws(()=>compile(stage,rows,'other'),/Wrong trip/);
console.log('City/region/topic article columns passed: all bilingual prose, notes, citations, optional flags and stable identities preserved; physical sorting and valid prose edits; strict source/reference checks; rich attraction guides remain separate; no writes/activation.');
