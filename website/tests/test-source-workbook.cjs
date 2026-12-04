const assert=require('node:assert/strict');
const {prepare,compile,tabs}=require('../scripts/source-workbook.cjs');
const {prepare:connections}=require('../scripts/prepare-source-connections.cjs');
const {audit}=require('../scripts/audit-content-ownership.cjs');
const {fixture}=require('./test-schedule-source.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {digest,compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {checkPrivacy}=require('../scripts/privacy-check.cjs');
const migration=require('../scripts/source-migration.cjs'),{audit:readiness}=require('../scripts/audit-sync-readiness.cjs');
const clone=v=>JSON.parse(JSON.stringify(v));
const rows=fixture(),before=clone(rows),source={trips:{example:importTrip(rows,'example')}};
const workbook=prepare(rows),encoded=clone(workbook),decoded=importTrip(workbook,'example');
assert.equal(digest(source.trips.example),digest(decoded));assert.deepEqual(rows,before);assert.deepEqual(workbook,encoded,'Reading normalized tables must not mutate them');
assert.equal(enforcePreservation(compareItineraries(source,{trips:{example:decoded}})).changes.filter(c=>c.destructive).length,0);
checkPrivacy(projectExport({trips:{example:decoded}}),{includePublicFlightDetails:true});
const a=audit(rows,'example');assert.equal(a.counts.days,2);assert.ok(a.owners.every(o=>o.source.startsWith('Website Data!')));
assert.ok(!JSON.stringify(a).includes('Unique preserved route note'),'Ownership reports do not contain source prose');
const endpoint='https://script.google.com/macros/s/synthetic-verified-deployment-00001/exec';
// No live calls or fake real-person results: source preparation is pure.
const quizRows=clone(rows),overviewRow=quizRows.find(row=>row[11]==='overview'),ov=JSON.parse(overviewRow[12]);
ov.places=['Synthetic reading','示例文章'];ov.participants??=[{id:'example-person',name:['Example','示例']}];
ov.quiz={id:'example-quiz',title:['Example quiz','示例测验'],questions:Array.from({length:10},(_,i)=>({id:'question-'+i,prompt:['Question '+i+'?','第'+i+'题？'],options:Array.from({length:4},(_,j)=>['Option '+j,'选项'+j]),answer:i%4,explanation:['Explanation '+i,'解释'+i],source:{section:'overview',path:'/places',label:['Example reading','示例文章']}}))};overviewRow[12]=JSON.stringify(ov);
const connected=connections(quizRows,'example',{quizEndpoint:endpoint,stableIds:true});
assert.ok(connected.writes.some(w=>w.column===12));assert.equal(connections(connected.rows,'example',{quizEndpoint:endpoint,stableIds:true}).writes.length,0);
assert.throws(()=>connections(connected.rows,'example',{quizEndpoint:endpoint.replace('00001','00002')}),/conflicts/);
const bindingRows=clone(connected.rows);for(const row of bindingRows)if(String(row[11]).startsWith('route ')){const route=JSON.parse(row[12]);for(const stop of route.stops)delete stop.sourceId;row[12]=JSON.stringify(route);}
const bound=connections(bindingRows,'example',{bindStops:true});assert.equal(connections(bound.rows,'example',{bindStops:true}).writes.length,0);
for(const row of bound.rows)if(String(row[11]).startsWith('route '))for(const stop of JSON.parse(row[12]).stops)assert.ok(stop.sourceId);
const conflict=clone(bound.rows),conflictRow=conflict.find(row=>String(row[11]).startsWith('route ')),conflictRoute=JSON.parse(conflictRow[12]);conflictRoute.stops[0].sourceId='unknown';conflictRow[12]=JSON.stringify(conflictRoute);
assert.throws(()=>connections(conflict,'example',{bindStops:true}),/Unknown|conflicts/);
for(const mutate of [
 w=>{w.tables.Unexpected=[];},
 w=>{w.tables.Stops[0][0]='Changed header';},
 w=>{w.tables.Stops.push(clone(w.tables.Stops[1]));},
 w=>{w.tables.Stops[1][3]='code';},
 w=>{w.tables.Stops[1][0]='ZZ9999';},
 w=>{w.tables['Trip Settings'].push(['A1','attack','/__proto__','object','','']);},
 w=>{w.linkedValues.Unexpected='not-authorized';}
]){const invalid=clone(workbook);mutate(invalid);assert.throws(()=>importTrip(invalid,'example'));}
const unknown=clone(workbook),group=unknown.tables.Journeys.find(row=>row[2]===''&&row[3]==='object');
unknown.tables.Journeys.push([group[0],group[1],'/unexpected','string','Synthetic unexpected field','']);
assert.throws(()=>projectExport({trips:{example:importTrip(unknown,'example')}}),/Unsupported Website Data field/,'Normalized tabs retain existing strict unknown-field checks');
const formulaRows=clone(rows),fi=formulaRows.findIndex(row=>row[11]==='finances');formulaRows[fi][12]='=SYNTHETIC_QUERY()';
const formulaWorkbook=prepare(rows,formulaRows);assert.equal(formulaWorkbook.tables['Finance Source'][1][3],'linked');assert.equal(compile(formulaWorkbook)[fi][12],rows[fi][12]);assert.equal(formulaRows[fi][12],'=SYNTHETIC_QUERY()');
assert.ok(!JSON.stringify(formulaWorkbook.tables).includes('=SYNTHETIC_QUERY()'),'Derived tables link the finance query; never copy or replace its formula');
const packet=migration.stage(rows,formulaRows,'example');assert.equal(packet.report.cutoverReady,false);assert.equal(packet.report.formulaLinks,1);
assert.equal(migration.verify(clone(packet),rows,formulaRows,'example').sourceDigest,packet.report.sourceDigest);
assert.throws(()=>migration.verify(packet,rows,formulaRows,'other'),/Wrong migration trip/);
const stale=clone(rows);stale[1][9]+=' Updated';assert.throws(()=>migration.verify(packet,stale,formulaRows,'example'),/Source changed/);
const changedFormula=clone(formulaRows);changedFormula[fi][12]='=OTHER_QUERY()';assert.throws(()=>migration.verify(packet,rows,changedFormula,'example'),/formula source changed/);
assert.throws(()=>migration.stage(formulaRows,formulaRows,'example'),/Evaluated formula result required|Unexpected token/);
const altered=clone(packet);altered.workbook.tables.Stops.find(r=>r[2]==='Stop')[4]='Changed stop';assert.throws(()=>migration.verify(altered,rows,formulaRows,'example'),/Source cell changed/);
const report=readiness(rows,'example');assert.ok(report.findings.some(f=>f.code==='feed-endpoint-missing'));assert.equal(report.stableStops,6);
assert.ok(report.findings.some(f=>f.code==='lunch-endpoint-missing'&&f.path==='sections.overview.lunchVoting'),'Lunch synchronization is independent of dinner');
const dinnerReady=require('./test-schedule-flex-dinner.cjs');
assert.ok(!readiness(dinnerReady.fixture(),'example').findings.some(f=>f.code==='flexible-separate-dinner-source-integration'),'Implemented dinner adapters must not remain reported as missing code');
assert.ok(report.findings.every(f=>f.source.startsWith('Website Data!')));assert.ok(!JSON.stringify(report).includes('Unique preserved route note'));
const structured=clone(rows),rr=structured.find(r=>String(r[11]).startsWith('route ')),route=JSON.parse(rr[12]);route.stops[0].parallelGroup='example';rr[12]=JSON.stringify(route);
assert.ok(readiness(structured,'example').findings.some(f=>f.code==='parallel-card-constraints-required'));
const rules=require('../scripts/build-travel-rules.cjs'),path=require('node:path'),ruleRoot=path.resolve(__dirname,'../..');
const ruleRevision=require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{cwd:ruleRoot,encoding:'utf8'}).trim();
const pkg=rules.build(ruleRoot,ruleRevision);assert.equal(rules.verify(pkg,ruleRoot),true);assert.equal(pkg.manifest.externalPluginSync,'pending-unverified');
const drifted=clone(pkg);drifted.bundle+=' Changed';assert.throws(()=>rules.verify(drifted,ruleRoot),/drifted/);
console.log('Source workbook regressions passed: lossless typed-table round trip, single cell ownership, day aliases, existing strict schema/privacy/preservation, immutable inputs, linked finance, safe pointer/duplicate rejection, pure idempotent endpoint/ID preparation and value-free ownership audit. Live migration/cutover is separate.');
