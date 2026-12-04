const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const {prepare,compile}=require('../scripts/workbook-quizzes.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const rows=tripRows(0),r=rows.findIndex(row=>row[11]==='overview'),overview=JSON.parse(rows[r][12]);
const pair=(a,b)=>[a,b],questions=bank=>Array.from({length:10},(_,n)=>({id:bank+'-q-'+n,prompt:pair(bank+' example question '+n,bank+'测试题'+n),options:Array.from({length:4},(_,i)=>pair('Answer '+i,'选项'+i)),answer:n%4,explanation:pair('Source explanation','来源说明'),source:{section:'overview',path:'/places',label:pair('Read this','阅读')}}));
overview.places=pair('Synthetic reading','示例文章');overview.participants=[{id:'example',name:pair('Example Traveller','示例旅客')}];
const primary={id:'bank-a',title:pair('Quiz','测验'),questions:questions('bank-a'),versionIds:['bank-b'],themes:[],archivedThemes:[],sync:{endpoint:'https://script.google.com/macros/s/syntheticDeploymentId1234567890/exec'}};
const extras=['b','c','d','e'].map(k=>({id:'bank-'+k,title:pair('Bank '+k,'题库'+k),questions:questions('bank-'+k)}));
primary.versionIds=extras.map(q=>q.id);
for(const q of [primary,...extras])primary.themes.push({id:q.id+'-theme',title:q.title,icon:'quiz',questionIds:q.questions.map(q=>q.id)});
overview.quiz=primary;rows[r][12]=JSON.stringify(overview);for(const extra of extras)rows.push([...Array(11).fill(''),'quiz '+extra.id,JSON.stringify(extra)]);
const before=structuredClone(rows),stage=prepare(rows,'example'),next=compile(stage,rows,'example');
const source=rows=>importTrip(rows,'example');assert.equal(digest(source(next)),digest(source(rows)));assert.deepEqual(rows,before);
assert.equal(stage.tables['Quiz Questions'].length,51);assert.equal(stage.tables['Quiz Banks'].length,6);
const formatted=structuredClone(stage);for(const table of Object.values(formatted.tables))for(const row of table.slice(1))for(let i=0;i<row.length;i++)row[i]=String(row[i]);
assert.equal(digest(source(compile(formatted,rows,'example'))),digest(source(rows)));
const sorted=structuredClone(stage);for(const table of Object.values(sorted.tables))table.splice(1,table.length-1,...table.slice(1).reverse());assert.equal(digest(source(compile(sorted,rows,'example'))),digest(source(rows)));
const edited=structuredClone(stage),header=edited.tables['Quiz Questions'][0];edited.tables['Quiz Questions'][1][header.indexOf('Question')]='An edited source question';
const epoch=structuredClone(stage);epoch.tables['Quiz Settings'].push(['Results epoch','1']);const epochRows=compile(epoch,rows,'example');assert.equal(source(epochRows).sections.overview.quiz.resultsEpoch,1);assert.deepEqual(source(epochRows).sections.overview.quiz.questions,source(rows).sections.overview.quiz.questions);
const epochStage=prepare(epochRows,'example');assert.equal(digest(source(compile(epochStage,epochRows,'example'))),digest(source(epochRows)));epochStage.tables['Quiz Settings']=epochStage.tables['Quiz Settings'].filter(row=>row[0]!=='Results epoch');assert.throws(()=>compile(epochStage,epochRows,'example'),/epoch cannot silently disappear/);
for(const value of [0,-1,1.5,'01','1e2',Number.MAX_SAFE_INTEGER+1]){const invalid=structuredClone(stage);invalid.tables['Quiz Settings'].push(['Results epoch',value]);assert.throws(()=>compile(invalid,rows,'example'));}
const changed=compile(edited,rows,'example');assert.equal(JSON.parse(changed[r][12]).quiz.questions[0].prompt[0],'An edited source question');
for(let i=0;i<rows.length;i++)if(i!==r&&!String(rows[i][11]).startsWith('quiz '))assert.deepEqual(changed[i],rows[i],'No unrelated/finance/source-only change');
for(const mutate of [
 s=>s.tables['Quiz Questions'].pop(),s=>s.tables['Quiz Questions'].push(structuredClone(s.tables['Quiz Questions'][1])),
 s=>s.tables['Quiz Banks'][1][1]='another-source',s=>s.tables['Quiz Questions'][1][header.indexOf('Answer (0–3)')]='4',
 s=>s.tables['Quiz Questions'][1][header.indexOf('Source path')]='/missing',
 s=>s.tables['Quiz Questions'][1][2]='1e2',s=>s.tables['Quiz Questions'][0].push('Unexpected'),
 s=>s.tables['Quiz Themes'][1][1]='archived',s=>s.tables['Quiz Links'][1][1]='orphan',
 s=>s.tables['Quiz Settings'].pop(),s=>s.tables['Quiz Settings'].push(structuredClone(s.tables['Quiz Settings'][1])),
 s=>s.bindings.questions['bank-1\0bank-a-q-0'].fields.push('unexpected'),
]){const invalid=structuredClone(stage);mutate(invalid);assert.throws(()=>compile(invalid,rows,'example'));}
const stale=structuredClone(rows);stale[1][9]+=' changed';assert.throws(()=>compile(stage,stale,'example'),/Source changed/);
assert.throws(()=>compile(stage,rows,'another'),/Wrong trip/);
console.log('Quiz content columns passed: all banks/questions/options/answers/themes/archives/reading references/version links/endpoint preserved, ordinary formatted cells, ordering, edits, no result writes, strict schema/references and stale-source guards. Staging only.');
