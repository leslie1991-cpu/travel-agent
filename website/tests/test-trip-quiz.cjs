const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const schema=require('../scripts/website-schema.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs'),{checkPrivacy}=require('../scripts/privacy-check.cjs');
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
const ctx=vm.createContext({document,location:{origin:'https://synthetic.invalid'},URL,URLSearchParams,Intl,Date,AbortSignal,Map,setTimeout,clearTimeout,window:{matchMedia:()=>({matches:false})},localStorage:{getItem:()=>null},fetch:()=>Promise.reject(Error('Offline'))});
vm.runInContext(template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n'),ctx);
vm.runInContext("for(const key of ['example','other','versions','another-trip','persistent','other-persistent-trip','another-board-trip'])Object.assign(appSyncState(key),{legacy404:true,checked:Date.now()});",ctx);
ctx.sourceTrip=data;vm.runInContext("registryView={registryAuthority:'legacy'};tripData=sourceTrip;trip=sourceTrip.days;activeTrip={key:'example'};",ctx);
let state=ctx.quizState();assert.equal(state.answers.length,10);assert.equal(ctx.quizScore(data.sections.overview.quiz,state),0);
ctx.quizAction('submit');assert.equal(state.index,0);assert.equal(state.checked[0],false);
ctx.quizAction('select',7);assert.equal(state.answers[0],null);
function noEarlyFeedback(markup){assert.doesNotMatch(markup,/Explanation|解释|Correct answer|正确答案|Your answer|你的答案|is-correct|quiz-feedback|quiz-review|quiz-score/,'No correctness, score, explanation or answer review before completion');}
for(const language of ['en','zh-Hans']){
 document.documentElement.lang=language;const markup=ctx.quizMarkup();
 assert.equal((markup.match(/data-quiz-answer=/g)||[]).length,4);assert.match(markup,/<fieldset/);assert.match(markup,/<legend/);assert.equal((markup.match(/data-quiz-question=/g)||[]).length,10);assert.doesNotMatch(markup,/data-quiz-action="submit"|Next question|See results/);noEarlyFeedback(markup);
 assert.match(ctx.quizLaunch(),/data-launch-quiz/);
}
ctx.quizAction('select',1);ctx.quizAction('select',0);noEarlyFeedback(ctx.quizMarkup());
ctx.quizAction('submit');assert.equal(state.index,1,'Submission advances immediately');assert.equal(ctx.quizScore(data.sections.overview.quiz,state),1);
assert.equal(state.answers[0],0,'Answer remains recorded on the previous question');
ctx.quizAction('submit');assert.equal(state.index,1,'Double submit cannot skip the unanswered next question');noEarlyFeedback(ctx.quizMarkup());
assert.strictEqual(ctx.quizState(),state,'Closing and reopening can resume the same session state');
for(let i=1;i<10;i++){
 state=ctx.quizState();assert.equal(state.index,i);
 ctx.quizAction('select',data.sections.overview.quiz.questions[i].answer);
 const before=JSON.stringify(state);document.documentElement.lang='en';const en=ctx.quizMarkup();document.documentElement.lang='zh-Hans';const zh=ctx.quizMarkup();
 assert.equal(JSON.stringify(state),before,'Language changes preserve answers and scoring');
 assert.equal((en.match(/data-quiz-answer=/g)||[]).length,4);assert.equal((zh.match(/data-quiz-answer=/g)||[]).length,4);noEarlyFeedback(en);noEarlyFeedback(zh);
 if(i===9){assert.match(en,/data-quiz-question="9" aria-current="step"/);}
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
const {importTrip}=require('../scripts/import-website-data.cjs');const imported=importTrip(rows,'example');schema.sectionKeys(imported.sections,'example');assert.deepEqual(JSON.parse(JSON.stringify(imported.sections.quiz)),collection.sections.quiz);
assert.throws(()=>importTrip([...rows,rows.at(-1)],'example'),/Duplicate configuration/);
ctx.sourceTrip=collection;vm.runInContext("tripData=sourceTrip;activeTrip={key:'versions'}",ctx);
assert.equal(ctx.quizVersions().length,10);assert.equal((ctx.quizChooserMarkup().match(/data-quiz-open=/g)||[]).length,10);
assert.doesNotMatch(ctx.quizLaunch(),/<small|versions|个版本|10 questions|10 道题/,'Launcher has no count caption');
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
 assert.match(en,/data-quiz-action="choose"/);ctx.quizAction('choose');assert.match(ctx.quizDialogMarkup(),/data-quiz-open=/);assert.doesNotMatch(ctx.quizDialogMarkup(),/data-quiz-answer=/,'Theme selection comes before questions');
}
ctx.quizAction('version','example-version-2');ctx.quizAction('restart');assert.equal(ctx.quizState().complete,false);
ctx.quizAction('version','example-quiz');assert.equal(ctx.quizState().complete,true,'Retake resets only its own version');
const sameFirst=ctx.quizState();ctx.sourceTrip=structuredClone(collection);ctx.sourceTrip.sections.quiz['example-version-2'].questions[0].prompt=pair('Updated second version?','第二版本已更新？');vm.runInContext('tripData=sourceTrip',ctx);
assert.strictEqual(ctx.quizState(),sameFirst,'Editing another version leaves this attempt intact');ctx.quizAction('version','example-version-2');assert.equal(ctx.quizState().checked.filter(Boolean).length,0);
vm.runInContext("activeTrip={key:'another-trip'}",ctx);assert.equal(ctx.currentQuiz().id,'example-quiz');assert.equal(ctx.quizState().checked.filter(Boolean).length,0);
// Theme content stays in Sheets as references; browser storage contains only quiz progress.
const themed=structuredClone(collection),bank=[themed.sections.overview.quiz,...Object.values(themed.sections.quiz)];
themed.sections.overview.participants=[{id:'alpha',name:pair('Player Alpha','玩家甲')},{id:'beta',name:pair('Player Beta','玩家乙')}];
themed.sections.overview.quiz.themes=Array.from({length:5},(_,i)=>({id:'theme-'+i,title:pair('Topic '+i,'主题'+i),icon:['food','globe','book','attraction','quiz'][i],questionIds:bank[i].questions.map(q=>q.id)}));
schema.sectionKeys(themed.sections,'example');
for(const mutate of [d=>d.sections.overview.quiz.themes.pop(),d=>d.sections.overview.quiz.themes=null,d=>d.sections.overview.quiz.themes[0].questionIds.pop(),d=>d.sections.overview.quiz.themes[0].questionIds[0]='missing',d=>d.sections.overview.quiz.themes[1].questionIds[0]='question-0',d=>d.sections.overview.quiz.themes[0].icon='unknown',d=>d.sections.overview.quiz.themes[0].extra=true,d=>d.sections.overview.quiz.themes[0].title=['English'],d=>d.sections.overview.quiz.themes[1].id='theme-0',d=>d.sections.overview.quiz.themes[1].title=d.sections.overview.quiz.themes[0].title]){
 const invalid=structuredClone(themed);mutate(invalid);assert.throws(()=>schema.sectionKeys(invalid.sections,'example'),'Invalid theme references/fields must fail');
}
const themedExport=projectExport({registry:[],trips:{example:themed}});checkPrivacy(themedExport);enforcePreservation(compareItineraries(multiExport,themedExport));
const missingTheme=structuredClone(themedExport);missingTheme.trips.example.sections.overview.quiz.themes.pop();assert.throws(()=>enforcePreservation(compareItineraries(themedExport,missingTheme)),/Unapproved/);
const stored=new Map(),storage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,String(value)),removeItem:key=>stored.delete(key)};
function freshRuntime(source=themed,backend=storage){
 const doc={documentElement:{lang:'en'},getElementById:element,querySelectorAll:()=>[],querySelector:element};
 const context=vm.createContext({document:doc,location:{origin:'https://synthetic.invalid'},URL,URLSearchParams,Intl,Date,AbortSignal,Map,setTimeout,clearTimeout,window:{matchMedia:()=>({matches:false})},localStorage:backend,fetch:()=>Promise.reject(Error('Offline'))});
 vm.runInContext(template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n'),context);
 vm.runInContext("for(const key of ['example','other','versions','another-trip','persistent','other-persistent-trip','another-board-trip'])Object.assign(appSyncState(key),{legacy404:true,checked:Date.now()});",context);
 context.sourceTrip=source;vm.runInContext("registryView={registryAuthority:'legacy'};tripData=sourceTrip;trip=sourceTrip.days;activeTrip={key:'persistent'};",context);return context;
}
// Replacing the mixed theme must preserve its identity, content and saved scores.
const six=structuredClone(themed),primarySix=six.sections.overview.quiz;
primarySix.archivedThemes=[primarySix.themes.pop()];
for(const i of [5,6])primarySix.themes.push({id:'theme-'+i,title:pair('Topic '+i,'主题'+i),icon:i===5?'book':'attraction',questionIds:bank[i].questions.map(q=>q.id)});
schema.sectionKeys(six.sections,'example');
const sixExport=projectExport({registry:[],trips:{example:six}});checkPrivacy(sixExport);
enforcePreservation(compareItineraries(themedExport,sixExport));
for(const mutate of [
 d=>{delete d.sections.overview.quiz.themes;},
 d=>{d.sections.overview.quiz.archivedThemes[0].unexpected=true;},
 d=>{d.sections.overview.quiz.archivedThemes[0].id='theme-0';},
 d=>{d.sections.overview.quiz.archivedThemes[0].questionIds[0]='missing';},
 d=>{d.sections.overview.quiz.archivedThemes[0].questionIds[1]=d.sections.overview.quiz.archivedThemes[0].questionIds[0];},
 d=>{d.sections.overview.quiz.archivedThemes[0].title=['English only'];}
]){const invalid=structuredClone(six);mutate(invalid);assert.throws(()=>schema.sectionKeys(invalid.sections,'example'));}
const archiveLost=structuredClone(sixExport);archiveLost.trips.example.sections.overview.quiz.archivedThemes=[];
assert.throws(()=>enforcePreservation(compareItineraries(sixExport,archiveLost)),/Unapproved/,'Archived themes remain protected');
const archiveStore=new Map(),archiveStorage={getItem:k=>archiveStore.get(k)??null,setItem:(k,v)=>archiveStore.set(k,String(v)),removeItem:k=>archiveStore.delete(k)};
let archiveBrowser=freshRuntime(themed,archiveStorage);archiveBrowser.quizAction('player','alpha');archiveBrowser.quizAction('version','theme-4');
const oldFingerprint=archiveBrowser.quizFingerprint(archiveBrowser.currentQuiz());
for(const question of archiveBrowser.currentQuiz().questions){archiveBrowser.quizAction('select',question.answer);archiveBrowser.quizAction('submit');}
archiveBrowser=freshRuntime(six,archiveStorage);
assert.equal(archiveBrowser.quizVersions().length,6);assert.equal(archiveBrowser.quizVersions(true).length,7);
assert.doesNotMatch(archiveBrowser.quizChooserMarkup(),/quiz-archive|Previous quizzes|data-quiz-open="theme-4"/);
archiveBrowser.quizAction('version','theme-4');
assert.equal(archiveBrowser.currentQuiz().id,'theme-0','An archived theme cannot be selected from the current chooser');
vm.runInContext("tripQuizSelections.set(activeTrip.key,'theme-4')",archiveBrowser);
assert.equal(archiveBrowser.currentQuiz().id,'theme-0','A stale archived selection falls back to an active theme');
const archivedQuiz=archiveBrowser.quizVersions(true).find(quiz=>quiz.id==='theme-4');
assert.equal(archiveBrowser.quizFingerprint(archivedQuiz),oldFingerprint);
assert.equal(archiveBrowser.quizState(archivedQuiz).best,10,'Existing progress survives theme archival and reload');
assert.equal(archiveBrowser.quizLeaderboard(archivedQuiz)[0].score,10);
assert.equal(archiveBrowser.quizLeaderboard().length,0,'Archive scores do not inflate active-theme rankings');
archiveBrowser.quizAction('version','theme-5');
for(const question of archiveBrowser.currentQuiz().questions){archiveBrowser.quizAction('select',question.answer);archiveBrowser.quizAction('submit');}
assert.equal(archiveBrowser.quizLeaderboard()[0].possible,60);assert.equal(archiveBrowser.quizLeaderboard()[0].completed,1);
archiveBrowser.document.documentElement.lang='zh-Hans';assert.doesNotMatch(archiveBrowser.quizChooserMarkup(),/quiz-archive|以前的测验|data-quiz-open="theme-4"/);
let browser=freshRuntime();
assert.equal(browser.quizVersions().length,5);assert.equal((browser.quizDialogMarkup().match(/data-quiz-open=/g)||[]).length,5);assert.doesNotMatch(browser.quizDialogMarkup(),/data-quiz-answer=|quiz-score/);
assert.match(browser.quizDialogMarkup(),/Choose a theme/);assert.doesNotMatch(browser.quizDialogMarkup(),/Playing as|data-quiz-player/);assert.match(browser.quizDialogMarkup(),/Saved in this browser/);
browser.quizAction('player','alpha');browser.quizAction('version','theme-0');browser.quizAction('select',0);browser.quizAction('submit');browser.quizAction('select',2);
const progressKey=browser.quizStorageKey(browser.currentQuiz()),record=JSON.parse(stored.get(progressKey));assert.equal(record.submitted,1);assert.equal(record.answers[1],2);assert.equal(record.complete,false);
assert.doesNotMatch(stored.get(progressKey),/Explanation|prompt|Synthetic reading|Player Alpha|玩家甲/,'No question text or participant names stored');
browser=freshRuntime();assert.equal(browser.quizPlayer(),'alpha','Player choice survives a reload');assert.match(browser.quizDialogMarkup(),/Continue/);assert.doesNotMatch(browser.quizDialogMarkup(),/data-quiz-answer=/,'Every fresh launch starts with the chooser');
browser.quizAction('version','theme-0');assert.equal(browser.quizState().index,1);assert.equal(browser.quizState().answers[1],2,'Unchecked choice survives reload');
for(let i=1;i<10;i++){browser.quizAction('select',browser.currentQuiz().questions[i].answer);noEarlyFeedback(browser.quizMarkup());browser.quizAction('submit');}
assert.equal(browser.quizState().last,10);assert.equal(browser.quizState().best,10);
browser.quizAction('choose');assert.match(browser.quizDialogMarkup(),/is-complete/);assert.match(browser.quizDialogMarkup(),/Done · 10\/10/);assert.match(browser.quizDialogMarkup(),/data-quiz-open="theme-0"/);
browser=freshRuntime();browser.quizAction('version','theme-0');assert.equal(browser.quizState().complete,true);assert.equal(browser.quizScore(browser.currentQuiz(),browser.quizState()),10);
browser.quizAction('restart');assert.equal(browser.quizState().best,10);assert.equal(browser.quizState().last,10);noEarlyFeedback(browser.quizMarkup());
for(const question of browser.currentQuiz().questions){browser.quizAction('select',(question.answer+1)%4);browser.quizAction('submit');}
assert.equal(browser.quizState().last,0);assert.equal(browser.quizState().best,10);
browser=freshRuntime();browser.quizAction('choose');assert.match(browser.quizDialogMarkup(),/Done · 0\/10/);assert.match(browser.quizDialogMarkup(),/Best 10\/10/);
browser.quizAction('player','beta');browser.quizAction('version','theme-0');assert.equal(browser.quizState().complete,false);assert.equal(browser.quizState().answers[0],null,'Players have isolated progress');
browser.quizAction('player','alpha');browser.quizAction('version','theme-0');assert.equal(browser.quizState().complete,true);
browser.quizAction('version','theme-1');assert.equal(browser.quizState().answers[0],null,'Themes have isolated progress');
vm.runInContext("activeTrip={key:'other-persistent-trip'}",browser);assert.equal(browser.quizPlayer(),'alpha','Shared profile follows the same prepared participant across trips');assert.equal(browser.quizState().complete,false,'Trips have isolated progress');
const changedThemed=structuredClone(themed);changedThemed.sections.overview.quiz.questions[0].prompt=pair('An updated fact?','已更新的知识？');
browser=freshRuntime(changedThemed);browser.quizAction('player','alpha');browser.quizAction('version','theme-0');assert.equal(browser.quizState().answers[0],null);assert.equal(browser.quizState().best,null,'Changed content invalidates obsolete saved scores');
const savedGood=stored.get(progressKey);
for(const corrupt of ['{',JSON.stringify({...JSON.parse(savedGood),submitted:11}),JSON.stringify({...JSON.parse(savedGood),answers:[0]}),JSON.stringify({...JSON.parse(savedGood),best:11}),JSON.stringify({...JSON.parse(savedGood),unexpected:true}),JSON.stringify({...JSON.parse(savedGood),complete:false}),JSON.stringify({...JSON.parse(savedGood),fingerprint:'stale'}),JSON.stringify({...JSON.parse(savedGood),answers:Array(10).fill(null)})]){
 stored.set(progressKey,corrupt);const broken=freshRuntime();broken.quizAction('player','alpha');broken.quizAction('version','theme-0');assert.equal(broken.quizState().checked.filter(Boolean).length,0,'Malformed saved records are ignored safely');
}
stored.set(progressKey,savedGood);
const blocked={getItem(){throw Error('Blocked')},setItem(){throw Error('Quota or permissions')},removeItem(){throw Error('Blocked')}};
browser=freshRuntime(themed,blocked);assert.match(browser.quizDialogMarkup(),/Storage unavailable/);browser.quizAction('version','theme-0');browser.quizAction('select',0);browser.quizAction('submit');assert.equal(browser.quizState().index,1,'Storage errors retain a working in-memory quiz');
browser.quizAction('choose');assert.match(browser.quizDialogMarkup(),/this visit only/);assert.match(browser.quizDialogMarkup(),/Continue/);
stored.clear();browser=freshRuntime();browser.quizAction('version','theme-0');assert.equal(browser.quizState().complete,false,'Clearing browser data clears progress');
// Complete the first and third themes, then reopen with only browser storage retained.
const profileRecords=new Map(),profileStorage={getItem:key=>profileRecords.get(key)??null,setItem:(key,value)=>profileRecords.set(key,String(value)),removeItem:key=>profileRecords.delete(key)};
let reopened=freshRuntime(themed,profileStorage);reopened.quizAction('player','alpha');
for(const id of ['theme-0','theme-2']){
 reopened.quizAction('version',id);
 for(const question of reopened.currentQuiz().questions){reopened.quizAction('select',question.answer);reopened.quizAction('submit');}
}
reopened=freshRuntime(themed,profileStorage);
assert.equal(reopened.quizPlayer(),'alpha');
for(const language of ['en','zh-Hans']){
 reopened.document.documentElement.lang=language;
 const chooser=reopened.quizDialogMarkup();
 assert.equal((chooser.match(/class="quiz-theme-card is-complete"/g)||[]).length,2,'Reopening restores exactly two completed themes');
 for(const id of ['theme-0','theme-2'])assert.match(chooser,new RegExp('class="quiz-theme-card is-complete" data-quiz-open="'+id+'"'));
 assert.match(chooser,/class="quiz-theme-card" data-quiz-open="theme-1"/,'Untaken second theme remains incomplete');
}
reopened.quizAction('player','beta');assert.doesNotMatch(reopened.quizDialogMarkup(),/is-complete/,'Another player sees none of the first player’s completions');
reopened=freshRuntime(themed,profileStorage);assert.equal(reopened.quizPlayer(),'beta','Reopening remembers the most recently selected player');
reopened.quizAction('player','alpha');assert.equal((reopened.quizDialogMarkup().match(/class="quiz-theme-card is-complete"/g)||[]).length,2,'Switching back restores both completed themes');
// Answer buttons advance atomically; the bar revisits answered questions without gaps.
const immediateRecords=new Map(),immediateStorage={getItem:key=>immediateRecords.get(key)??null,setItem:(key,value)=>immediateRecords.set(key,String(value)),removeItem:key=>immediateRecords.delete(key)};
let immediate=freshRuntime(themed,immediateStorage);immediate.quizAction('player','alpha');immediate.quizAction('version','theme-0');
assert.match(immediate.quizMarkup(),/data-quiz-question="9"[^>]* disabled/);
immediate.quizAction('go',9);assert.equal(immediate.quizState().index,0,'Future unanswered questions cannot be skipped');
immediate.quizAction('answer',{index:0,answer:9});assert.equal(immediate.quizState().index,0,'Invalid answer does not advance');
immediate.quizAction('answer',{index:0,answer:1});assert.equal(immediate.quizState().index,1);assert.equal(immediate.quizState().checked[0],true);noEarlyFeedback(immediate.quizMarkup());
immediate.quizAction('answer',{index:0,answer:2});assert.equal(immediate.quizState().index,1,'Stale answer event cannot answer the next question');
immediate.quizAction('answer',{index:1,answer:2});assert.equal(immediate.quizState().index,2);
immediate.quizAction('go',0);assert.equal(immediate.quizState().index,0);assert.match(immediate.quizMarkup(),/data-quiz-answer="1"[^>]*aria-pressed="true"/);
immediate=freshRuntime(themed,immediateStorage);immediate.quizAction('version','theme-0');assert.equal(immediate.quizState().index,0,'Reload retains the revisited question');
immediate.quizAction('answer',{index:0,answer:0});assert.equal(immediate.quizState().answers[0],0,'A previous answer can be changed');assert.equal(immediate.quizState().index,1);assert.equal(immediate.quizState().checked.filter(Boolean).length,2,'Revising does not double-count answered questions');
for(const language of ['en','zh-Hans']){immediate.document.documentElement.lang=language;const markup=immediate.quizMarkup();assert.match(markup,/data-quiz-question="1" aria-current="step"/);assert.equal((markup.match(/data-quiz-question=/g)||[]).length,10);noEarlyFeedback(markup);}
immediate.quizAction('go',2);
for(let index=2;index<10;index++){noEarlyFeedback(immediate.quizMarkup());immediate.quizAction('answer',{index,answer:immediate.currentQuiz().questions[index].answer});}
assert.equal(immediate.quizState().complete,true);assert.equal(immediate.quizState().last,9,'Final score uses the revised answers, once each');assert.equal((immediate.quizMarkup().match(/class="quiz-review" open/g)||[]).length,10);
immediate=freshRuntime(themed,immediateStorage);immediate.quizAction('version','theme-0');assert.equal(immediate.quizState().last,9,'Completed immediate-answer attempt survives reopening');
immediate.quizAction('go',0);immediate.quizAction('answer',{index:9,answer:0});assert.equal(immediate.quizState().last,9,'Results are final until retake');
const legacyKey=immediate.quizStorageKey(immediate.currentQuiz()),legacy=JSON.parse(immediateRecords.get(legacyKey));delete legacy.index;immediateRecords.set(legacyKey,JSON.stringify(legacy));
immediate=freshRuntime(themed,immediateStorage);immediate.quizAction('version','theme-0');assert.equal(immediate.quizState().complete,true,'Existing stored attempts without an index remain valid');
// Rankings use each prepared player's best completed theme scores in this browser.
const leaderboardSource=structuredClone(themed);leaderboardSource.sections.overview.participants.push({id:'gamma',name:pair('Player Gamma','玩家丙')},{id:'delta',name:pair('Unplayed player','未答题者')});
const boardRecords=new Map(),boardStorage={getItem:key=>boardRecords.get(key)??null,setItem:(key,value)=>boardRecords.set(key,String(value)),removeItem:key=>boardRecords.delete(key)};
let board=freshRuntime(leaderboardSource,boardStorage);
assert.equal(board.quizLeaderboard().length,0);assert.match(board.quizLeaderboardMarkup(),/No completed quizzes yet/);
function finishFor(context,player,id,score){context.quizAction('player',player);context.quizAction('version',id);context.quizAction('restart');for(const [index,question]of context.currentQuiz().questions.entries())context.quizAction('answer',{index,answer:index<score?question.answer:(question.answer+1)%4});}
finishFor(board,'alpha','theme-0',8);finishFor(board,'alpha','theme-2',6);finishFor(board,'beta','theme-0',9);finishFor(board,'beta','theme-1',5);finishFor(board,'device','theme-0',10);finishFor(board,'gamma','theme-0',0);
board.quizAction('player','alpha');board.quizAction('version','theme-1');board.quizAction('answer',{index:0,answer:0});
const ranking=()=>JSON.parse(JSON.stringify(board.quizLeaderboard())).map(({id,rank,completed,score,possible})=>({id,rank,completed,score,possible}));
assert.deepEqual(ranking(),[{id:'alpha',rank:1,completed:2,score:14,possible:50},{id:'beta',rank:1,completed:2,score:14,possible:50},{id:'device',rank:3,completed:1,score:10,possible:50},{id:'gamma',rank:4,completed:1,score:0,possible:50}],'Ties share rank; incomplete and unplayed themes do not add scores; a completed zero counts');
assert.doesNotMatch(board.quizMarkup(),/quiz-leaderboard/,'Question screens never reveal a leaderboard or running scores');
const selectedBefore=board.quizPlayer(),writesBefore=JSON.stringify([...boardRecords]);
for(const language of ['en','zh-Hans']){board.document.documentElement.lang=language;const html=board.quizLeaderboardMarkup();assert.match(html,/<caption>/);assert.equal((html.match(/data-quiz-leaderboard-player=/g)||[]).length,4);assert.match(html,/<th scope="row">/);assert.doesNotMatch(html,/Unplayed player|未答题者/);assert.match(html,/14\/50/);}
assert.equal(board.quizPlayer(),selectedBefore,'Reading all players does not switch the active profile');assert.equal(JSON.stringify([...boardRecords]),writesBefore,'Reading a leaderboard does not write or duplicate scores');
assert.deepEqual(JSON.parse(JSON.stringify(board.quizLeaderboard(board.quizVersions()[0]))).map(row=>[row.id,row.rank,row.score,row.possible]),[['device',1,10,10],['beta',2,9,10],['alpha',3,8,10],['gamma',4,0,10]],'Per-theme ranking compares the same ten questions');
finishFor(board,'alpha','theme-0',0);assert.equal(board.quizLeaderboard().find(row=>row.id==='alpha').score,14,'A lower retake never adds another score or erases the best');
assert.match(board.quizMarkup(),/quiz-leaderboard/,'Final results include this theme’s leaderboard');
finishFor(board,'alpha','theme-0',10);assert.equal(board.quizLeaderboard()[0].score,16,'A better retake replaces only that theme’s best score');
board=freshRuntime(leaderboardSource,boardStorage);assert.equal(board.quizLeaderboard()[0].score,16,'Rankings restore from existing progress records after reopening');
const malicious=structuredClone(leaderboardSource);malicious.sections.overview.participants[0].name=pair('<img src=x>','<script>危险</script>');const escapedBoard=freshRuntime(malicious,boardStorage);assert.doesNotMatch(escapedBoard.quizLeaderboardMarkup(),/<img src=x>|<script>危险/,'Leaderboard names are escaped');
const staleBoardSource=structuredClone(leaderboardSource);staleBoardSource.sections.overview.quiz.questions[0].prompt=pair('Changed for scoreboard?','排行榜题目已改？');
const staleBoard=freshRuntime(staleBoardSource,boardStorage);assert.deepEqual(JSON.parse(JSON.stringify(staleBoard.quizLeaderboard())).map(row=>[row.id,row.score]),[['alpha',6],['beta',5]],'Stale theme scores are excluded for every player');
vm.runInContext("activeTrip={key:'another-board-trip'}",board);assert.equal(board.quizLeaderboard().length,0,'Leaderboards cannot mix trips');
const memoryBoard=freshRuntime(leaderboardSource,blocked);finishFor(memoryBoard,'alpha','theme-0',7);assert.equal(memoryBoard.quizLeaderboard()[0].score,7,'Leaderboard works in memory when storage is unavailable');
assert.equal(JSON.stringify(themedExport),JSON.stringify(projectExport({registry:[],trips:{example:themed}})),'Leaderboard never modifies or exports player results into trip data');
console.log('Browser-local leaderboard passed: aggregate/per-theme bests, tie ranks, zero/partial scores, retakes, reload, profile/trip isolation, stale content, escaping and memory fallback; no shared backend or source writes.');
console.log('Immediate answer and question-bar navigation passed: revisiting/editing, stale-event guard, no skipped questions or early feedback, remembered position, legacy saves and final scoring.');
console.log('Two-theme profile scenario passed: first and third themes remain done after reopening; second stays untaken; player switching preserves separate records in both languages.');
console.log('Theme chooser and local progress passed: five source-authored reference sets, no count caption, chooser-first launch, done status, reload resume, best/latest scores, player/theme/trip isolation, stale/corrupt storage and quota/permission fallback. No account or device sync.');
console.log('Ten-version collection passed: named Sheets rows, 100 unique bilingual questions, strict references/unknown fields, additive migration, version/order preservation, isolated scoring/retake/resume, all-version language parity and stale-version reset.');
console.log('Trip quizzes passed: strict 10×4 bilingual schema/references, safe public export, preserved questions, final-only feedback, immediate progression, revisable answers, all-correct/all-wrong results, session resume, trip isolation, source refresh, retake and escaped accessible markup. Browser keyboard/geometry remains separate.');
