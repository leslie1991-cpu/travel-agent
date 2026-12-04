// Drafts are real Registry rows with ordinary validation, not active feeds.
const assert=require('node:assert/strict'),registry=require('../scripts/registry-trips.cjs'),routes=require('../scripts/registry-service-routes.cjs'),registration=require('../scripts/entity-feed-registration.cjs');
const row=(slug,code,type='trip',book='synthetic-'+slug)=>[code,'Example '+slug,'示例行程','2099-04-01','2099-04-03','Upcoming',book?'Sheet linked':'Not added',book,'',slug,'','Asia/Singapore','',type];
const active=row('existing','EX'),draft=row('proposed','NEW','draft'),archive=['OLD','Earlier example','以前示例','','','Past','Planner only','','earlier.pdf','earlier','','','2098-06','archive'];
const baseline=[registry.headers,active,archive],withDraft=[registry.headers,active,archive,draft],now=Date.parse('2099-03-01T00:00:00Z'),copy=value=>structuredClone(value);
assert.deepEqual(registry.legacyRows(registry.read(withDraft,{now})),registry.legacyRows(registry.read(baseline,{now})),'A valid draft changes neither public trip nor archive projections');
assert.equal(registry.read(withDraft,{now}).at(-1).recordType,'draft');assert.equal(registry.read(withDraft,{now}).at(-1).status,'Upcoming');assert.deepEqual(withDraft.at(-1),draft,'No source rows or stored summaries changed');
const stale=copy(withDraft);stale.at(-1)[5]='Past';assert.equal(registry.read(stale,{now}).at(-1).status,'Upcoming','Draft travel status stays derived');
const undated=copy(withDraft);undated.at(-1)[3]=undated.at(-1)[4]='';assert.equal(registry.read(undated,{now}).at(-1).status,'Unknown','Missing dates are not invented');
assert.deepEqual(registration.trips(withDraft,now).map(record=>record.key),['existing'],'Feed discovery ignores draft workbooks');
for(const [label,edit]of [
 ['active slug',rows=>rows.at(-1)[9]=active[9]],['active code',rows=>rows.at(-1)[0]=active[0]],['active workbook',rows=>rows.at(-1)[7]=active[7]],
 ['archive slug',rows=>rows.at(-1)[9]=archive[9]],['archive code',rows=>rows.at(-1)[0]=archive[0]],
 ['draft slug',rows=>rows.push(row('proposed','OTHER','draft','synthetic-other'))],['draft code',rows=>rows.push(row('another','NEW','draft'))],['draft workbook',rows=>rows.push(row('another','OTHER','draft',draft[7]))],
 ['reserved slug',rows=>rows.at(-1)[9]='images'],['missing bilingual name',rows=>rows.at(-1)[2]=''],['missing workbook',rows=>{rows.at(-1)[7]='';rows.at(-1)[6]='Not added';}],['bad workbook',rows=>rows.at(-1)[7]='bad/workbook'],['bad timezone',rows=>rows.at(-1)[11]='bad/timezone'],['incomplete dates',rows=>rows.at(-1)[4]=''],['reversed dates',rows=>rows.at(-1)[4]='2099-03-01'],['invalid date',rows=>rows.at(-1)[3]='2099-02-31']
]){const invalid=copy(withDraft);edit(invalid);assert.throws(()=>registry.read(invalid,{now}),undefined,label+' cannot bypass validation through draft state');}
const registryId='syntheticRegistry0123456789',route=(slug,state='Reviewed')=>[slug,'normalized-entity-tables-v1','Source layout','','a'.repeat(64),'','','Enabled','Enabled','Enabled',state];
const original=routes.read([routes.headers,route('existing')],withDraft,{registryId,kind:'website',now});assert.deepEqual(Object.keys(original.routes),['existing']);
assert.throws(()=>routes.read([routes.headers,route('existing'),route('proposed')],withDraft,{registryId,kind:'website',now}),/Unknown or duplicate service trip/,'A draft cannot self-activate by adding a service route');
const promoted=copy(withDraft);promoted.at(-1)[13]='trip';assert.equal(registry.legacyRows(registry.read(promoted,{now})).registry.length,3,'Explicit promotion exposes the prepared trip to normal routing');
const prepared=routes.read([routes.headers,route('existing'),route('proposed','Prepared')],promoted,{registryId,kind:'website',now});assert.deepEqual(Object.keys(prepared.routes),['existing'],'Promotion does not turn Prepared into Reviewed');assert.deepEqual(prepared.pending,['proposed']);
const reviewed=routes.read([routes.headers,route('existing'),route('proposed')],promoted,{registryId,kind:'website',now});assert.deepEqual(Object.keys(reviewed.routes),['existing','proposed']);
assert.equal(registry.read([registry.headers,draft],{now}).length,1,'Draft-only Registry can be prepared before a first live trip');
console.log('Registry drafts passed: unchanged live/archive projections, derived status, strict shared identities and workbook metadata, ignored discovery, explicit promotion and reviewed-route requirement. No Google writes.');
