const assert=require('node:assert/strict');
const routes=require('../scripts/schedule-routes.cjs');
const {fixture}=require('./test-schedule-flex.cjs');
const {validateSourceField}=require('../scripts/source-metadata.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const clone=value=>structuredClone(value),rows=fixture(),config=JSON.parse(rows.find(row=>row[11]==='itineraryRules')[12]);
const verified=config.scheduling,planning=clone(verified);
planning.v=2;planning.mode='planning';planning.preparedAt=planning.verifiedAt;delete planning.verifiedAt;
planning.links.forEach(link=>link.certainty='verified');planning.stops.forEach(stop=>stop.availability='unknown');
const templates=clone(config.schedulingRoutes),missing=templates[0].journey.legs[0];
delete missing.map;missing.note=['Entrance map not verified.','入口地图尚未核实。'];
assert.throws(()=>routes.validate(templates),/fields/,'Without trusted rules maps remain mandatory');
assert.throws(()=>routes.validate(templates,{rules:verified}),/fields/,'Verified v1 remains strict');
routes.validate(templates,{rules:planning});
const invalid=clone(planning);delete invalid.preparedAt;
assert.throws(()=>routes.validate(templates,{rules:invalid}),/fields/,'A v2 label alone cannot relax map validation');
const blank=clone(templates);blank[0].journey.legs[0].map='';
routes.validate(blank,{rules:planning});
assert.equal(blank[0].journey.legs[0].map,'','Planning preserves an explicitly missing map without inventing a URL');
assert.throws(()=>routes.validate(blank,{rules:verified}),undefined,'Verified v1 still rejects a blank required map');
for(const map of [null,undefined,' ','http://example.org/map','https://user:secret@example.org/map',['https://example.org/map']]){
 const malformed=clone(templates);malformed[0].journey.legs[0].map=map;
 assert.throws(()=>routes.validate(malformed,{rules:planning}),undefined,'Present malformed maps are rejected');
}
const unexpected=clone(templates);unexpected[0].journey.legs[0].unexpected=true;
assert.throws(()=>routes.validate(unexpected,{rules:planning}),/fields/,'Planning does not permit unrelated fields');
const parent={schedulingRoutes:templates,scheduling:planning};
assert.equal(validateSourceField('itineraryRules','schedulingRoutes',templates,'rules.routes',parent),true,'Sibling rules are available regardless of property order');
assert.throws(()=>validateSourceField('itineraryRules','schedulingRoutes',templates,'rules.routes'),/fields/,'Missing parent cannot permit absent maps');
assert.throws(()=>validateSourceField('itineraryRules','schedulingRoutes',templates,'rules.routes',{scheduling:invalid}),/fields/);
const plan=require('../scripts/schedule-flex.cjs').factory('example',true,Date.parse('2026-12-02T00:00:00Z')).describe(rows).plan;
const generated=routes.journeys(plan,planning,templates),group=[...generated.values()].flat().find(group=>group.id===templates[0].journey.id);
assert.ok(group,'The mapless retained group is reconstructed');
assert.deepEqual(routes.content(group),templates[0].journey,'Full group and bilingual note survive reconstruction without a fabricated map');
assert.equal(Object.hasOwn(group.legs[0],'map'),false);
// Exercise real source-schema property traversal, not only the route helper.
const next=clone(rows),ruleRow=next.find(row=>row[11]==='itineraryRules');
ruleRow[12]=JSON.stringify({schedulingRoutes:templates,scheduling:planning});
for(const row of next)if(/^route /.test(row[11]??'')){
 const route=JSON.parse(row[12]);for(const group of route.journey??[])if(group.id===templates[0].journey.id)group.legs=clone(templates[0].journey.legs);row[12]=JSON.stringify(route);
}
projectExport({trips:{example:importTrip(next,'example')}});
require('../scripts/schedule-flex.cjs').factory('example',true,Date.parse('2026-12-02T00:00:00Z')).describe(next);
console.log('PASS: planning-only absent/blank maps preserve retained journeys; verified/malformed/context/source checks remain strict.');
