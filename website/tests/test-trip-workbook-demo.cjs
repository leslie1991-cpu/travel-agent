const assert=require('node:assert/strict');
const {demo,read,operations,layouts,order}=require('../scripts/trip-workbook-demo.cjs');
const workbook=demo(),before=structuredClone(workbook),model=read(workbook.tabs);
assert.equal(model.events.length,25);assert.equal(model.readyForCutover,false);
assert.deepEqual(Object.keys(workbook.tabs),order);assert.equal(order.length,25);
assert.equal(model.events.find(e=>e['Event ID']==='event-4-4-all')['Place ID'],'airport-cafe');
assert.equal(workbook.tabs['Sync log'].length,1,'No fabricated service success');
assert.equal(model.costs[0].cost.totalMinor,96000);assert.equal(model.costs[0].cost.nights,3);
const formatted=structuredClone(workbook.tabs);
for(const rows of Object.values(formatted))for(const row of rows.slice(1))for(let i=0;i<row.length;i++)if(typeof row[i]==='number')row[i]=String(row[i]);
assert.deepEqual(read(formatted),model);
const edit=structuredClone(workbook.tabs);edit.Plan[5][1]='15:00';
assert.equal(read(edit).events.find(e=>e['Event ID']==='event-1-5-all').start,'15:00');
for(const mutate of [
  w=>w.Plan[0].push('Unexpected'),
  w=>w.Plan[5][10]='missing-place',
  w=>w.Plan[4][6]='skipped',
  w=>w.Plan[5][0]='missing-day',
  w=>w.Plan[5].push('unexpected value'),
  w=>{w.Unknown=[];},
]){const invalid=structuredClone(workbook.tabs);mutate(invalid);assert.throws(()=>read(invalid));}
for(const [name,layout]of Object.entries(layouts))assert.equal(new Set(layout.fields.filter(([,field])=>field).map(([,field])=>field)).size,layout.fields.filter(([,field])=>field).length,'One column per owned field: '+name);
for(const [name,rows]of Object.entries(workbook.tabs)){
  for(const op of operations(name,rows))assert.equal(op.sheet_title,name,'Only demo tabs targeted');
  assert.ok(!JSON.stringify(rows).includes('Prototype '),'New workbook has independent local formula references');
}
assert.ok(workbook.tabs['Daily view'][1][0].formula.includes('SORT(FILTER('));
assert.ok(workbook.tabs.Plan[1][1].formula.includes("'Flights'"),'Fixed clock is derived');
assert.ok(workbook.tabs.Stays[1][10].formula.includes('DATEVALUE'));
assert.deepEqual(workbook,before);
console.log('Blank trip workbook demo passed: human-first columns, single source mappings, derived views/clocks/costs, ordinary formatted input, reference/meal checks, airport dinner, retained records and isolated synthetic writes. Not a production source.');
