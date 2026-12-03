const assert=require('node:assert/strict');
const {assemble}=require('../scripts/connector-sheet-pages.cjs');
const value={values:[['Synthetic heading','中文'],['Synthetic private value with \\ and " braces }',{value:'Synthetic chip'}]],chips:{B2:{value:'Synthetic chip',chips:[]}}};
const raw=JSON.stringify(value),cuts=[raw.slice(0,19),raw.slice(19,63),raw.slice(63)];
const captures=cuts.map((fragment,i)=>({content:[{type:'text',text:'{"page_number":'+(i+1)+',"total_number_of_pages":3,"content":'+fragment+'}'}]}));
assert.deepEqual(assemble(captures),value);
assert.deepEqual(assemble([captures[2],captures[0],captures[1]]),value);
assert.deepEqual(assemble([raw]),value);
assert.deepEqual(assemble([JSON.stringify(value.values)]),value.values);
assert.deepEqual(assemble([{content:[{type:'text',text:raw}]}]),value);
for(const invalid of [[],captures.slice(0,2),[captures[0],captures[0],captures[2]],
  [captures[0],JSON.stringify(value),captures[2]],
  [captures[0],captures[1],{content:[{type:'text',text:captures[2].content[0].text.replace('page_number":3','page_number":4')}]}],
  [captures[0],captures[1],{content:[{type:'text',text:captures[2].content[0].text.replace('pages":3','pages":4')}]}],
  [{isError:true,content:[{type:'text',text:raw}]}],
  [{content:[{type:'text',text:raw},{type:'text',text:'unexpected'}]}],
  [JSON.stringify({values:[['x']],unexpected:true})],[JSON.stringify({values:['not a row']})],
  [JSON.stringify({values:[],chips:[]})],
])assert.throws(()=>assemble(invalid));
assert.throws(()=>assemble(['{"values":[["Synthetic private value'] ),e=>!e.message.includes('Synthetic private value'));
console.log('Connector page assembly passed: raw JSON fragment boundaries, Unicode/escapes, chips, reordered complete pages, bare rows, missing/duplicate/mixed/error rejection and value-free parse errors. Completeness is not an atomic snapshot or paired-read release evidence.');
