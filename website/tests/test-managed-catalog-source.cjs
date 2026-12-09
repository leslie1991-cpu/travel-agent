const assert=require('node:assert/strict');
const {snapshot}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs');
const {validatePublicRuntime,verifyManagedRuntime,prepareManagedPayload,prepareTranslationBaseline}=require('../scripts/managed-catalog-source.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
const runtime=copy(projectExport({trips:{example:importTrip(snapshot().example,'example')}}).trips.example);
const options={trip:'example',includePublicFlightDetails:true};
const payload=prepareManagedPayload(runtime,options);assert.deepEqual(payload.runtime,runtime);assert.equal(payload.source.revision,0);assert.equal(payload.managed.revision,0);
assert.equal(verifyManagedRuntime(payload.runtime,{trip:'example',source:payload.source,managed:payload.managed,bundle:payload.bundle},{includePublicFlightDetails:true}),true);
const current={v:1,trip:'example',mode:'active',revision:1,payload};assert.deepEqual(prepareManagedPayload(runtime,{...options,current}),payload);
const sourceChanged=copy(runtime);sourceChanged.days[0].stops[0].note+=' Unique new operating information.';
const refreshed=prepareManagedPayload(sourceChanged,{...options,current});assert.equal(refreshed.source.revision,1);assert.equal(refreshed.managed.revision,1);assert.match(refreshed.runtime.days[0].stops[0].note,/Unique new operating information/);
const bad=copy(runtime);bad.sections.bookings.hotel.voucher='private';assert.throws(()=>validatePublicRuntime(bad,options));
const tampered=copy(payload);tampered.bundle.records[0].value='tampered';assert.throws(()=>verifyManagedRuntime(runtime,{trip:'example',source:payload.source,managed:payload.managed,bundle:tampered.bundle},{includePublicFlightDetails:true}));
assert.throws(()=>prepareManagedPayload(runtime,{...options,current:{...current,trip:'other'}}),/Wrong current trip/);
// An incoming old Sheet quiz copy cannot overwrite the current managed values.
const quizModel=copy(runtime);quizModel.sections.overview.places=['Synthetic reading','示例文章'];quizModel.sections.overview.quiz={id:'example-quiz',title:['Fresh title','新标题'],questions:Array.from({length:10},(_,i)=>({id:'q-'+i,prompt:['Question '+i,'问题 '+i],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']],answer:i%4,explanation:['Useful explanation','有用的解释'],source:{section:'overview',path:'/places',label:['Reading','文章']}})),resultsEpoch:2};
const quizPayload=prepareManagedPayload(quizModel,options),quizCurrent={...current,payload:quizPayload};
const stale=copy(quizModel);stale.sections.overview.quiz.title=['Old title','旧标题'];assert.deepEqual(prepareManagedPayload(stale,{...options,current:quizCurrent}).runtime.sections.overview.quiz,quizModel.sections.overview.quiz);
assert.equal(prepareManagedPayload(stale,{...options,current:quizCurrent}).runtime.sections.overview.quiz.resultsEpoch,2);
for(const part of ['source','managed']){const malformed=copy(current);malformed.payload[part].revision=-5;assert.throws(()=>prepareManagedPayload(runtime,{...options,current:malformed}),/Invalid managed component revision/);}
const translated=copy(runtime);translated.sections.overview.title=['Prepared heading','生成标题'];
const provenance=['/sections/overview/title'],generated=prepareManagedPayload(translated,{...options,generatedTranslations:provenance}),generatedCurrent={...current,payload:generated};
const overridden=copy(translated);overridden.sections.overview.title[1]='手工标题';
assert.throws(()=>prepareManagedPayload(overridden,{...options,current:generatedCurrent,manualTranslations:provenance}),/Manual translation override changes managed provenance/);
assert.throws(()=>prepareManagedPayload(translated,{...options,current:generatedCurrent,generatedTranslations:[]}),/Generated translation provenance changed/);
assert.throws(()=>prepareManagedPayload(translated,{...options,current,generatedTranslations:provenance}),/Generated translation provenance changed/);
const translationBaseline=prepareTranslationBaseline(translated,{...options,generatedTranslations:provenance}),baselineOptions={...options,current:generatedCurrent,generatedTranslations:provenance,translationBaseline};
assert.deepEqual(prepareManagedPayload(translated,baselineOptions).runtime,translated);
assert.throws(()=>prepareManagedPayload(translated,{...baselineOptions,translationBaseline:undefined}),/baseline required/);
const before=copy(overridden);assert.throws(()=>prepareManagedPayload(overridden,baselineOptions),/Source Chinese changed/);assert.deepEqual(overridden,before,'Implicit manual override cannot be stripped');
const newGenerated=copy(translated);newGenerated.sections.overview.title[1]='新的生成标题';const changedGenerated=prepareManagedPayload(newGenerated,{...options,generatedTranslations:provenance}),newCurrent={...generatedCurrent,payload:changedGenerated};
assert.equal(prepareManagedPayload(translated,{...baselineOptions,current:newCurrent}).runtime.sections.overview.title[1],'新的生成标题','D1 generation may change over the preserved original source');
assert.throws(()=>prepareManagedPayload(newGenerated,{...baselineOptions,current:newCurrent}),/Source Chinese changed/,'Matching new generated text is not proof of original source provenance');
const englishChanged=copy(translated);englishChanged.sections.overview.title[0]='Changed source English';assert.throws(()=>prepareManagedPayload(englishChanged,baselineOptions),/Managed source changed/,'Changed source invalidates generated text rather than serving it stale');
for(const mutate of [v=>v.trip='other',v=>v.extra=true,v=>v.values={},v=>v.values[Object.keys(v.values)[0]]='bad']){const invalid=copy(translationBaseline);mutate(invalid);assert.throws(()=>prepareManagedPayload(translated,{...baselineOptions,translationBaseline:invalid}));}
console.log('Managed catalog intake: shared release/privacy/extractor verification, source refresh, stale managed-copy protection and epoch preservation passed; no source/D1 writes.');
