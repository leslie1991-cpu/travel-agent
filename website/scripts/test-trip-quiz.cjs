const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const schema=require('./website-schema.cjs'),{projectExport}=require('./export-policy.cjs'),{compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs'),{checkPrivacy}=require('./privacy-check.cjs');
const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),pair=(en,zh)=>[en,zh];
function fixture(){return {days:[{date:'2099-01-01',dayNumber:1,title:'Example',titleZh:'示例',stops:[]}],sections:{overview:{places:pair('Synthetic reading','示例文章'),quiz:{id:'example-quiz',title:pair('Example quiz','示例测验'),questions:Array.from({length:10},(_,i)=>({id:'question-'+i,prompt:pair('Question '+i+'?','第'+i+'题？'),options:Array.from({length:4},(_,o)=>pair('Option '+o,'选项'+o)),answer:i%4,explanation:pair('Explanation '+i,'解释'+i),source:{section:'overview',path:'/places',label:pair('Example reading','示例文章')}}))}}}};}
const data=fixture(),original=JSON.stringify(data);schema.sectionKeys(data.sections,'example');
for(const mutate of [d=>d.sections.overview.quiz=null,d=>d.sections.overview.quiz=false,d=>d.sections.overview.quiz.questions.pop(),d=>d.sections.overview.quiz.questions[0].options.pop(),d=>d.sections.overview.quiz.questions[0].answer=4,d=>d.sections.overview.quiz.questions[0].answer=1.5,d=>d.sections.overview.quiz.questions[0].prompt=['English only'],d=>d.sections.overview.quiz.questions[0].options[1]=d.sections.overview.quiz.questions[0].options[0],d=>d.sections.overview.quiz.questions[1].id='question-0',d=>d.sections.overview.quiz.questions[1].prompt=d.sections.overview.quiz.questions[0].prompt,d=>d.sections.overview.quiz.questions[0].surprise=true,d=>d.sections.overview.quiz.extra=true,d=>d.sections.overview.quiz.questions[0].source.path='/absent',d=>d.sections.overview.quiz.questions[0].source.path='/quiz/questions/0/prompt',d=>d.sections.overview.quiz.questions[0].source.section='route 2099-01-02',d=>d.sections.overview.quiz.questions[0].source.path='/__proto__',d=>d.sections.overview.quiz.questions[0].explanation=null]){
 const invalid=structuredClone(data);mutate(invalid);assert.throws(()=>schema.sectionKeys(invalid.sections,'example'),'Invalid quiz must fail strict source validation');
}
const exported=projectExport({registry:[],trips:{example:data}});checkPrivacy(exported);
assert.deepEqual(exported.trips.example.sections.overview.quiz,data.sections.overview.quiz,'Knowledge questions/answers survive the existing public projection');
const removed=structuredClone(exported);removed.trips.example.sections.overview.quiz.questions.pop();assert.throws(()=>enforcePreservation(compareItineraries(exported,removed)),/Unapproved/,'Question removals remain protected');
const element=()=>({addEventListener(){},querySelectorAll(){return []},classList:{add(){},toggle(){}}});
const document={documentElement:{lang:'en'},getElementById:element,querySelectorAll:()=>[],querySelector:element};
const ctx=vm.createContext({document,URL,URLSearchParams,Intl,Date,AbortSignal,Map,setTimeout,clearTimeout,window:{matchMedia:()=>({matches:false})},localStorage:{getItem:()=>null},fetch:()=>Promise.reject(Error('Offline'))});
vm.runInContext(template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n'),ctx);
ctx.sourceTrip=data;vm.runInContext("tripData=sourceTrip;trip=sourceTrip.days;activeTrip={key:'example'};",ctx);
let state=ctx.quizState();assert.equal(state.answers.length,10);assert.equal(ctx.quizScore(data.sections.overview.quiz,state),0);
ctx.quizAction('submit');assert.equal(state.index,0);assert.equal(state.checked[0],false);
ctx.quizAction('select',7);assert.equal(state.answers[0],null);
function noEarlyFeedback(markup){assert.doesNotMatch(markup,/Explanation|解释|Correct answer|正确答案|Your answer|你的答案|is-correct|quiz-feedback|quiz-review|quiz-score/,'No correctness, score, explanation or answer review before completion');}
for(const language of ['en','zh-Hans']){
 document.documentElement.lang=language;const markup=ctx.quizMarkup();
 assert.equal((markup.match(/type="radio"/g)||[]).length,4);assert.match(markup,/<fieldset/);assert.match(markup,/<legend/);assert.match(markup,/data-quiz-action="submit" disabled/);noEarlyFeedback(markup);
 assert.match(ctx.quizLaunch(),/data-launch-quiz/);
}
ctx.quizAction('select',1);ctx.quizAction('select',0);noEarlyFeedback(ctx.quizMarkup());
ctx.quizAction('submit');assert.equal(state.index,1,'Submission advances immediately');assert.equal(ctx.quizScore(data.sections.overview.quiz,state),1);
assert.equal(state.answers[0],0,'Submitted answer stays locked on the previous question');
ctx.quizAction('submit');assert.equal(state.index,1,'Double submit cannot skip the unanswered next question');noEarlyFeedback(ctx.quizMarkup());
assert.strictEqual(ctx.quizState(),state,'Closing and reopening can resume the same session state');
for(let i=1;i<10;i++){
 state=ctx.quizState();assert.equal(state.index,i);
 ctx.quizAction('select',data.sections.overview.quiz.questions[i].answer);
 const before=JSON.stringify(state);document.documentElement.lang='en';const en=ctx.quizMarkup();document.documentElement.lang='zh-Hans';const zh=ctx.quizMarkup();
 assert.equal(JSON.stringify(state),before,'Language changes preserve answers and scoring');
 assert.equal((en.match(/type="radio"/g)||[]).length,4);assert.equal((zh.match(/type="radio"/g)||[]).length,4);noEarlyFeedback(en);noEarlyFeedback(zh);
 if(i===9){assert.match(en,/See results/);assert.match(zh,/查看结果/);}
 ctx.quizAction('submit');assert.equal(state.checked[i],true);
}
state=ctx.quizState();assert.equal(state.complete,true);assert.equal(ctx.quizScore(data.sections.overview.quiz,state),10);
for(const language of ['en','zh-Hans']){
 document.documentElement.lang=language;const results=ctx.quizMarkup();assert.match(results,/10 \/ 10/);assert.equal((results.match(/class="quiz-review" open/g)||[]).length,10,'All ten answers are initially visible at the end');
 assert.equal((results.match(language==='en'?/Correct answer:/g:/正确答案：/g)||[]).length,10);
 for(let i=0;i<10;i++)assert.ok(results.includes(language==='en'?'Explanation '+i:'解释'+i),'Every explanation appears in final results');
}
ctx.quizAction('submit');assert.equal(state.index,9,'Completed quiz cannot step beyond its final question');
vm.runInContext("activeTrip={key:'other'}",ctx);const other=ctx.quizState();assert.notStrictEqual(other,state);assert.equal(other.checked.filter(Boolean).length,0);
vm.runInContext("activeTrip={key:'example'}",ctx);ctx.quizAction('restart');assert.equal(ctx.quizState().complete,false);assert.equal(ctx.quizState().index,0);assert.equal(other.checked.filter(Boolean).length,0);noEarlyFeedback(ctx.quizMarkup());
for(let i=0;i<10;i++){ctx.quizAction('select',(data.sections.overview.quiz.questions[i].answer+1)%4);ctx.quizAction('submit');}
assert.equal(ctx.quizScore(data.sections.overview.quiz,ctx.quizState()),0,'All incorrect answers score zero');
assert.equal((ctx.quizMarkup().match(/Your answer:|你的答案：/g)||[]).length,10,'Incorrect selections are included in the final review');
const changed=structuredClone(data);changed.sections.overview.quiz.questions[0].prompt=pair('Changed question?','已更新的问题？');ctx.sourceTrip=changed;vm.runInContext('tripData=sourceTrip',ctx);assert.equal(ctx.quizState().checked.filter(Boolean).length,0,'Changed source content invalidates stale attempts');
ctx.sourceTrip=fixture();ctx.sourceTrip.sections.overview.quiz.questions[0].prompt=pair('<img src=x>','<script>危险</script>');vm.runInContext('tripData=sourceTrip',ctx);assert.doesNotMatch(ctx.quizMarkup(),/<img src=x>|<script>危险/,'Quiz text is escaped');
delete ctx.sourceTrip.sections.overview.quiz;assert.equal(ctx.quizLaunch(),'');assert.equal(ctx.quizMarkup(),'');
assert.equal(JSON.stringify(data),original,'Quiz attempts never alter Sheets-derived content');
assert.match(template,/overview-weather[\s\S]*?quizLaunch\(\)/,'Overview launcher comes after weather');
assert.match(template,/todayPanel\.querySelectorAll\('button\[data-index\]'\)/,'Quiz launcher cannot be mistaken for a day selector');
assert.match(template,/entry\.dayNumber\?\?index\+1\)===1/,'Day 1 is selected by day number, including a preceding Day 0');
assert.match(template,/dialog\.showModal\(\)/);assert.match(template,/aria-labelledby','trip-quiz-title'/);assert.match(template,/dialog\.addEventListener\('close'/);
// Ten source-authored versions: no shuffled copies of the same ten questions.
const collection=fixture();collection.sections.quiz={};collection.sections.overview.quiz.versionIds=[];
for(let v=2;v<=10;v++){
 const quiz=structuredClone(collection.sections.overview.quiz);delete quiz.versionIds;quiz.id='example-version-'+v;
 for(const [i,question]of quiz.questions.entries()){question.id='v'+v+'-question-'+i;question.prompt=pair('Version '+v+' question '+i+'?','版本'+v+'第'+i+'题？');}
 collection.sections.quiz[quiz.id]=quiz;collection.sections.overview.quiz.versionIds.push(quiz.id);
}
schema.sectionKeys(collection.sections,'example');
for(const mutate of [d=>d.sections.quiz=null,d=>d.sections.quiz=[],d=>d.sections.overview.quiz.versionIds.pop(),d=>d.sections.overview.quiz.versionIds[0]='example-quiz',d=>d.sections.overview.quiz.versionIds[0]='missing-version',d=>d.sections.quiz['example-version-2'].id='wrong-id',d=>d.sections.quiz['example-version-2'].extra=true,d=>d.sections.quiz['example-version-2'].questions.pop(),d=>d.sections.quiz['example-version-2'].questions[0].id='question-0',d=>d.sections.quiz['example-version-2'].questions[0].prompt=d.sections.overview.quiz.questions[0].prompt,d=>d.sections.quiz['example-version-2'].questions[0].source.path='/missing',d=>delete d.sections.overview.quiz]){
 const invalid=structuredClone(collection);mutate(invalid);assert.throws(()=>schema.sectionKeys(invalid.sections,'example'),'Invalid version collections must fail');
}
const multiExport=projectExport({registry:[],trips:{example:collection}});checkPrivacy(multiExport);assert.deepEqual(multiExport.trips.example.sections.quiz,collection.sections.quiz);
const oldSingle=projectExport({registry:[],trips:{example:fixture()}});enforcePreservation(compareItineraries(oldSingle,multiExport));
for(const mutate of [d=>delete d.trips.example.sections.quiz['example-version-2'],d=>d.trips.example.sections.quiz['example-version-2'].questions.pop()]){
 const lost=structuredClone(multiExport);mutate(lost);assert.throws(()=>enforcePreservation(compareItineraries(multiExport,lost)),/Unapproved/,'Versions, questions and version order remain protected');
}
const reordered=structuredClone(multiExport);reordered.trips.example.sections.overview.quiz.versionIds.reverse();assert.ok(compareItineraries(multiExport,reordered).changes.some(change=>change.kind==='modified'),'Version reordering is reported rather than silently ignored');
// Import separate named L:M rows, including duplicate-key rejection.
const headers=['Date','Day','City','Overview','Stay','Order','Time','Stop','Type','Details','Stop ID','Website field','Configuration (JSON)','','Date','Stop order','Start time','Duration (min)','Day title (中文)','Overview (中文)','Stop (中文)','Details (中文)','Agent recommendation (EN)','Agent recommendation (中文)','Image key','Site image path','Alt (EN)','Alt (中文)','Time (中文)','Type (中文)'];
const day=['2099-01-01',1,'Example','A synthetic visit','',1,'09:00','Example garden','Visit','Synthetic note'];
Object.assign(day,{18:'示例',19:'示例参观',20:'示例花园',21:'示例备注',28:'09:00',29:'参观'});
const config=(name,value)=>[...Array(11).fill(''),name,JSON.stringify(value)];
const rows=[headers,day,config('overview',collection.sections.overview),...Object.entries(collection.sections.quiz).map(([id,quiz])=>config('quiz '+id,quiz))];
const {importTrip}=require('./import-website-data.cjs');const imported=importTrip(rows,'example');schema.sectionKeys(imported.sections,'example');assert.deepEqual(JSON.parse(JSON.stringify(imported.sections.quiz)),collection.sections.quiz);
assert.throws(()=>importTrip([...rows,rows.at(-1)],'example'),/Duplicate configuration/);
ctx.sourceTrip=collection;vm.runInContext("tripData=sourceTrip;activeTrip={key:'versions'}",ctx);
assert.equal(ctx.quizVersions().length,10);assert.equal((ctx.quizMarkup().match(/<option value=/g)||[]).length,10);
assert.match(ctx.quizLaunch(),/10 个版本|10 versions/);
ctx.quizAction('select',0);ctx.quizAction('submit');const firstState=ctx.quizState();
ctx.quizAction('version','example-version-2');const secondState=ctx.quizState();assert.notStrictEqual(firstState,secondState);assert.equal(secondState.checked.filter(Boolean).length,0);
ctx.quizAction('select',2);ctx.quizAction('version','example-quiz');assert.strictEqual(ctx.quizState(),firstState);assert.equal(firstState.answers[0],0);
ctx.quizAction('version','not-a-version');assert.equal(ctx.currentQuiz().id,'example-quiz');
ctx.quizAction('version','example-version-2');assert.strictEqual(ctx.quizState(),secondState);assert.equal(secondState.answers[0],2,'Unchecked selection resumes too');
for(let version=1;version<=10;version++){
 const id=version===1?'example-quiz':'example-version-'+version;ctx.quizAction('version',id);ctx.quizAction('restart');
 const quiz=ctx.currentQuiz();for(const question of quiz.questions){ctx.quizAction('select',question.answer);noEarlyFeedback(ctx.quizMarkup());ctx.quizAction('submit');}
 assert.equal(ctx.quizScore(quiz,ctx.quizState()),10);assert.equal(ctx.quizState().complete,true);
 document.documentElement.lang='en';const en=ctx.quizMarkup();document.documentElement.lang='zh-Hans';const zh=ctx.quizMarkup();
 assert.equal((en.match(/class="quiz-review"/g)||[]).length,10);assert.equal((zh.match(/class="quiz-review"/g)||[]).length,10);
 assert.match(en,/10 \/ 10/);assert.match(zh,/10 \/ 10/);
 if(version<10){assert.match(en,/data-quiz-action="next-version"/);ctx.quizAction('next-version');assert.equal(ctx.currentQuiz().id,'example-version-'+(version+1));}
 else{assert.doesNotMatch(en,/data-quiz-action="next-version"/);ctx.quizAction('next-version');assert.equal(ctx.currentQuiz().id,id);}
}
ctx.quizAction('version','example-version-2');ctx.quizAction('restart');assert.equal(ctx.quizState().complete,false);
ctx.quizAction('version','example-quiz');assert.equal(ctx.quizState().complete,true,'Retake resets only its own version');
const sameFirst=ctx.quizState();ctx.sourceTrip=structuredClone(collection);ctx.sourceTrip.sections.quiz['example-version-2'].questions[0].prompt=pair('Updated second version?','第二版本已更新？');vm.runInContext('tripData=sourceTrip',ctx);
assert.strictEqual(ctx.quizState(),sameFirst,'Editing another version leaves this attempt intact');ctx.quizAction('version','example-version-2');assert.equal(ctx.quizState().checked.filter(Boolean).length,0);
vm.runInContext("activeTrip={key:'another-trip'}",ctx);assert.equal(ctx.currentQuiz().id,'example-quiz');assert.equal(ctx.quizState().checked.filter(Boolean).length,0);
console.log('Ten-version collection passed: named Sheets rows, 100 unique bilingual questions, strict references/unknown fields, additive migration, version/order preservation, isolated scoring/retake/resume, all-version language parity and stale-version reset.');
console.log('Trip quizzes passed: strict 10×4 bilingual schema/references, safe public export, preserved questions, final-only feedback, immediate progression, locked scoring, all-correct/all-wrong results, session resume, trip isolation, source refresh, retake and escaped accessible markup. Browser keyboard/geometry remains separate.');
