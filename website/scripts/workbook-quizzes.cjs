// Readable quiz content tables. Results/progress and Google services are untouched.
const assert=require('node:assert/strict');
const {inventory}=require('./workbook-contract.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {shapes}=require('./website-schema.cjs');
const headers={
 'Quiz Banks':['Bank ID','Source field','Quiz ID','Title','标题'],
 'Quiz Questions':['Bank ID','Question ID','Order','Question','题目',...['A','B','C','D'].flatMap(x=>[x,x+' (中文)']),'Answer (0–3)','Explanation','解释','Source section','Source path','Source label','来源说明'],
 'Quiz Themes':['Theme row ID','State','Order','Theme ID','Title','标题','Icon'],
 'Quiz Links':['Kind','Parent ID','Order','Value'],
 'Quiz Settings':['Setting','Value'],
};
const same=(a,b,label)=>assert.deepEqual(a.slice().sort(),b.split(' ').sort(),label);
function coverage(){
 same(['id','prompt','options','answer','explanation','source'],shapes['overview.quiz.questions[]'],'Review question columns');
 assert.equal(shapes['overview.quiz.questions[]'],shapes['quiz.*.questions[]']);
 same(['section','path','label'],shapes['overview.quiz.questions[].source'],'Review reading reference columns');
 assert.equal(shapes['overview.quiz.questions[].source'],shapes['quiz.*.questions[].source']);
 same(['id','title','questions'],shapes['quiz.*'],'Review quiz bank columns');
 same(['id','title','questions','versionIds','themes','archivedThemes','sync','resultsEpoch'],shapes['overview.quiz'],'Review overview quiz columns');
 for(const p of ['overview.quiz.themes[]','overview.quiz.archivedThemes[]'])same(['id','title','icon','questionIds'],shapes[p],'Review theme columns');
 same(['endpoint'],shapes['overview.quiz.sync'],'Review quiz endpoint columns');
}
const fields=value=>Object.keys(value??{});
const integer=value=>{if(typeof value==='string'&&/^(?:0|[1-9]\d*)$/.test(value))value=Number(value);assert.ok(Number.isSafeInteger(value)&&value>=0,'Expected a canonical nonnegative integer');return value;};
const ordered=list=>{const sorted=list.slice().sort((a,b)=>a.Order-b.Order);sorted.forEach((r,i)=>assert.equal(r.Order,i+1,'Missing or duplicate quiz order'));return sorted;};
function prepare(rows,trip,{storedAssetPaths}={}){
 coverage();inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
 const tables=Object.fromEntries(Object.entries(headers).map(([name,h])=>[name,[h.slice()]])),bindings={banks:{},questions:{},themes:{},overview:null};
 for(const [r,row]of rows.entries())if(r&&(row[11]==='overview'||String(row[11]).startsWith('quiz '))){
  const section=JSON.parse(row[12]),quiz=row[11]==='overview'?section.quiz:section;if(!quiz)continue;
  const id='bank-'+(Object.keys(bindings.banks).length+1);bindings.banks[id]={row:r,source:row[11]};
  tables['Quiz Banks'].push([id,row[11],quiz.id,...quiz.title]);
  quiz.questions.forEach((q,i)=>{
   bindings.questions[id+'\0'+q.id]={fields:fields(q),source:fields(q.source)};
   tables['Quiz Questions'].push([id,q.id,i+1,...q.prompt,...q.options.flat(),q.answer,...q.explanation,q.source?.section??'',q.source?.path??'',...(q.source?.label??['',''])]);
  });
  if(row[11]!=='overview')continue;
  bindings.overview={bank:id,fields:fields(quiz)};
  for(const [state,key]of [['active','themes'],['archived','archivedThemes']])for(const [i,theme]of (quiz[key]??[]).entries()){
   const tid=state+'-'+(i+1);bindings.themes[tid]={state,fields:fields(theme)};
   tables['Quiz Themes'].push([tid,state,i+1,theme.id,...theme.title,theme.icon??'']);
   theme.questionIds.forEach((qid,n)=>tables['Quiz Links'].push(['question',tid,n+1,qid]));
  }
  (quiz.versionIds??[]).forEach((version,n)=>tables['Quiz Links'].push(['version',id,n+1,version]));
  if(quiz.sync)tables['Quiz Settings'].push(['Results endpoint',quiz.sync.endpoint]);
  if(quiz.resultsEpoch!==undefined)tables['Quiz Settings'].push(['Results epoch',quiz.resultsEpoch]);
 }
 assert.ok(Object.keys(bindings.banks).length,'No prepared quiz banks');
 return {version:1,scope:'quiz-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
function compile(stage,rows,trip){
 assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since quizzes staging');
 const baseline=prepare(rows,trip),patches=decodeTables(stage,baseline),next=require('./workbook-table-assembly.cjs').applyPatches(rows,patches);
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function decodeTables(stage,baseline){
 const trip=baseline.trip;
 assert.deepEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort(),'Unexpected quiz staging envelope');
 assert.equal(stage.version,1);assert.equal(stage.scope,'quiz-table-staging');assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,baseline.sourceRevision,'Source changed since quiz staging');
assert.deepEqual(stage.bindings,baseline.bindings,'Quiz bindings changed');assert.deepEqual(Object.keys(stage.tables).sort(),Object.keys(headers).sort(),'Unknown quiz tables');
 const data={};for(const [name,header]of Object.entries(headers)){
  const table=stage.tables[name];assert.ok(Array.isArray(table)&&table.length<=10000,'Invalid quiz table');assert.deepEqual(table[0],header,'Unexpected quiz columns');
  data[name]=table.slice(1).map(row=>{assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid quiz cells');const out=Object.fromEntries(header.map((k,i)=>[k,row[i]??'']));for(const k of ['Order','Answer (0–3)'])if(Object.hasOwn(out,k))out[k]=integer(out[k]);return out;});
 }
 function indexed(name,key,expected){const map=new Map();for(const row of data[name]){const id=key(row);assert.ok(!map.has(id),'Duplicate quiz identity');map.set(id,row);}assert.deepEqual([...map.keys()].sort(),Object.keys(expected).sort(),'Missing or unexpected quiz identity');return map;}
 const banks=indexed('Quiz Banks',r=>r['Bank ID'],stage.bindings.banks),questions=indexed('Quiz Questions',r=>r['Bank ID']+'\0'+r['Question ID'],stage.bindings.questions),themes=indexed('Quiz Themes',r=>r['Theme row ID'],stage.bindings.themes);
 const links=new Map();for(const row of data['Quiz Links']){
  assert.ok(['version','question'].includes(row.Kind),'Unknown quiz link kind');const parent=row['Parent ID'];
  assert.ok(row.Kind==='version'?parent===stage.bindings.overview?.bank:themes.has(parent),'Unknown quiz link parent');
  assert.equal(typeof row.Value,'string');const key=row.Kind+'\0'+parent,list=links.get(key)??[];list.push(row);links.set(key,list);
 }
 const list=(kind,parent)=>ordered(links.get(kind+'\0'+parent)??[]).map(r=>r.Value);
 const settings=new Map();for(const row of data['Quiz Settings']){assert.ok(['Results endpoint','Results epoch'].includes(row.Setting),'Unknown quiz setting');assert.ok(!settings.has(row.Setting),'Duplicate quiz setting');if(row.Setting==='Results endpoint')assert.equal(typeof row.Value,'string');else assert.ok(integer(row.Value)>0,'Expected positive quiz results epoch');settings.set(row.Setting,row.Value);}
 assert.ok(!settings.size||stage.bindings.overview,'Quiz settings require an overview quiz');
 const patches=[];
 for(const [bid,bank]of banks){
  const binding=stage.bindings.banks[bid];assert.equal(bank['Source field'],binding.source,'Cannot redirect a quiz bank source');
  const quiz={};
  quiz.id=bank['Quiz ID'];quiz.title=[bank.Title,bank['标题']];
  quiz.questions=ordered([...questions.values()].filter(q=>q['Bank ID']===bid)).map(row=>{
   const binding=stage.bindings.questions[bid+'\0'+row['Question ID']],q={id:row['Question ID'],prompt:[row.Question,row['题目']],options:['A','B','C','D'].map(k=>[row[k],row[k+' (中文)']]),answer:row['Answer (0–3)'],explanation:[row.Explanation,row['解释']]};
   const source={};for(const [field,col]of [['section','Source section'],['path','Source path']])if(row[col]!==''||binding.source.includes(field))source[field]=row[col];
   if(row['Source label']!==''||row['来源说明']!==''||binding.source.includes('label'))source.label=[row['Source label'],row['来源说明']];
   if(Object.keys(source).length||binding.fields.includes('source'))q.source=source;return q;
  });
  if(binding.source==='overview'){
   const present=stage.bindings.overview.fields;
   if(present.includes('versionIds')||list('version',bid).length)quiz.versionIds=list('version',bid);
   for(const [state,key]of [['active','themes'],['archived','archivedThemes']]){
    const selected=[...themes.values()].filter(t=>{assert.equal(t.State,stage.bindings.themes[t['Theme row ID']].state,'Cannot silently change archived theme state');return t.State===state;});
    if(selected.length||present.includes(key))quiz[key]=ordered(selected).map(t=>{
     const tid=t['Theme row ID'],theme={id:t['Theme ID'],title:[t.Title,t['标题']],questionIds:list('question',tid)};
     if(t.Icon!==''||stage.bindings.themes[tid].fields.includes('icon'))theme.icon=t.Icon;return theme;
    });
   }
   if(settings.has('Results endpoint'))quiz.sync={endpoint:settings.get('Results endpoint')};
   else assert.ok(!present.includes('sync'),'Prepared quiz results endpoint cannot silently disappear');
   if(settings.has('Results epoch'))quiz.resultsEpoch=integer(settings.get('Results epoch'));
   else assert.ok(!present.includes('resultsEpoch'),'Prepared quiz results epoch cannot silently disappear');
  }
  patches.push({row:binding.row,path:binding.source==='overview'?['quiz']:[],value:quiz});
 }
 return patches;
}
function structure(stage){return require('./workbook-table-assembly.cjs').structure(stage,{});}

module.exports={prepare,compile,decodeTables,structure,headers,coverage};
