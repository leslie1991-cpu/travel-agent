const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createSchedulePlayground}=require('./schedule-playground.cjs');
const {previewSchedulePlayground}=require('./preview-schedule-playground.cjs');
const api=createSchedulePlayground(),source=api.fixture(),before=JSON.stringify(source),initial=api.initial();
assert.equal(api.check(source,initial,'lanes','arrival','15:00').ok,true);
assert.deepEqual(api.options(source,initial,'lanes','departure').slots,['09:00','09:30']);
assert.deepEqual(api.options(source,initial,'lanes','next-city'),{day:'next-city',slots:[],reason:'city'});
for(const id of ['flight','transfer','station','train','hotel','dinner']){
 for(const action of [{type:'skip',id},{type:'move',id,day:'departure',start:'09:00'}])assert.throws(()=>api.apply(source,initial,action),/Fixed arrangement/);
}
assert.throws(()=>api.apply(source,initial,{type:'move',id:'lanes',day:'departure',start:'11:00'}));
assert.throws(()=>api.apply(source,initial,{type:'move',id:'lanes',day:'next-city',start:'09:00'}),/city/);
assert.throws(()=>api.apply(source,initial,{type:'rest',minutes:120}),/rest/);
const skipped=api.apply(source,initial,{type:'skip',id:'lanes'});
assert.equal(skipped.changes.lanes.status,'skipped');assert.equal(source.events.length,11,'Skip retains every record');
const rested=api.apply(source,skipped,{type:'rest',minutes:240});
assert.equal(rested.restMinutes,240);assert.throws(()=>api.apply(source,rested,{type:'move',id:'lanes',day:'arrival',start:'15:00'}),/rest/);
assert.deepEqual(api.apply(source,api.apply(source,rested,{type:'undo'}),{type:'undo'}),initial,'Undo restores rest and skipped state');
const moved=api.apply(source,initial,{type:'move',id:'lanes',day:'departure',start:'09:30'});
assert.equal(moved.changes.lanes.day,'departure');
assert.equal(api.apply(source,moved,{type:'rest',minutes:240}).restMinutes,240,'Moving the attraction frees hotel rest');
assert.deepEqual(api.apply(source,moved,{type:'undo'}),initial);
const delayed=api.apply(source,initial,{type:'move',id:'lanes',day:'arrival',start:'16:00'});
assert.equal(api.apply(source,delayed,{type:'rest',minutes:150}).restMinutes,150,'Same-day delay accommodates longer rest');
const energetic=api.fixture('energetic'),energeticBefore=JSON.stringify(energetic);
assert.equal(energetic.events.find(e=>e.id==='lanes').day,'departure','The energetic example starts with tomorrow’s original stop');
assert.deepEqual(api.options(energetic,initial,'lanes','arrival').slots,['15:00','15:30','16:00']);
const broughtForward=api.apply(energetic,initial,{type:'move',id:'lanes',day:'arrival',start:'15:30'});
assert.equal(broughtForward.changes.lanes.day,'arrival');
assert.deepEqual(api.apply(energetic,broughtForward,{type:'undo'}),initial,'Undo restores the original tomorrow plan');
assert.equal(JSON.stringify(energetic),energeticBefore,'Bringing forward preserves the original content and identity');
const tiredTomorrow=api.apply(energetic,initial,{type:'rest',minutes:240});
assert.equal(api.options(energetic,tiredTomorrow,'lanes','arrival').slots.length,0,'Earlier dates still respect rest and dinner');
assert.throws(()=>api.apply(energetic,tiredTomorrow,{type:'move',id:'lanes',day:'arrival',start:'15:00'}),/rest/);
const unknownEarlier=api.fixture('energetic');unknownEarlier.events.find(e=>e.id==='lanes').windows[0].verified=false;
assert.equal(api.options(unknownEarlier,initial,'lanes','arrival').reason,'unknown','Pulling forward also fails closed on unknown evidence');
for(const mutate of [s=>{s.events.find(e=>e.id==='lanes').windows[1].verified=false;},s=>{delete s.events.find(e=>e.id==='lanes').windows[1].beforeMinutes;}]){
 const unknown=JSON.parse(before);mutate(unknown);
 assert.equal(api.options(unknown,initial,'lanes','departure').reason,'unknown');
 assert.throws(()=>api.apply(unknown,initial,{type:'move',id:'lanes',day:'departure',start:'09:00'}),/unknown/);
}
const renamed=JSON.parse(before);renamed.events.find(e=>e.id==='lanes').title=['An unrelated label','不同标题'];
assert.deepEqual(api.options(renamed,initial,'lanes','departure'),api.options(source,initial,'lanes','departure'),'Eligibility uses explicit city identity');
assert.throws(()=>api.check(source,initial,'lanes','arrival','25:00'),/Invalid clock/);
assert.throws(()=>api.apply(source,initial,{type:'rest',minutes:300}));
assert.equal(JSON.stringify(source),before,'Information, ordering and constraints remain immutable');assert.deepEqual(initial,api.initial());
const html=previewSchedulePlayground(fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'));
new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(require('./check-design.cjs').auditSource(html).failures,[],'Prototype retains shared design contracts');
for(const text of ['Sanfang Qixiang','三坊七巷','timed-stop-card','data-timeline-icon="flight"','data-timeline-icon="train"','schedule-dotted','aria-live="polite"','No Sheet was changed','未更改表格'])assert.ok(html.includes(text)||html.includes(text.replaceAll('"','\\"')),text);
assert.ok(!html.includes('grid-column:2'),'Action rows must not create a second grid column');
assert.ok(!html.includes('google.script.run')&&!html.includes('localStorage.setItem')&&!html.includes('fetch('),'Prototype cannot save or call a backend');
// Execute the actual generated controller against a minimal synthetic DOM.
// This verifies event wiring/state only, not browser rendering or geometry.
const nodes=new Map();let targetDay=null;
function node(id){
 if(nodes.has(id))return nodes.get(id);
 const item={value:'',textContent:'',dataset:{},hidden:false,disabled:false,focus(){},querySelector:()=>({focus(){}})};
 let content='';Object.defineProperty(item,'innerHTML',{get:()=>content,set:value=>{content=value;
  if(id==='day'||id==='move-time'||id==='rest'){const choices=[...value.matchAll(/<option value="([^"]+)"([^>]*)>/g)];item.value=(choices.find(c=>c[2].includes('selected'))??choices[0])?.[1]??'';}
  if(id==='choices')targetDay=value.match(/value="([^"]+)" checked/)?.[1]??null;
 }});nodes.set(id,item);return item;
}
const document={documentElement:{dataset:{}},getElementById:node,querySelectorAll:()=>[],querySelector:selector=>selector==='[name="target-day"]:checked'&&targetDay?{value:targetDay}:null};
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{document});
const click=dataset=>node('timeline').onclick({target:{closest:()=>({dataset})}});
assert.ok(node('timeline').innerHTML.includes('data-skip="lanes"'));
assert.ok(!node('timeline').innerHTML.includes('data-skip="flight"'));
click({skip:'lanes'});assert.ok(node('timeline').innerHTML.includes('Skipped'));
assert.ok(node('timeline').innerHTML.includes('schedule-dotted'));assert.equal(node('undo').disabled,false);
node('language').onclick();assert.ok(node('timeline').innerHTML.includes('已跳过'));
node('undo').onclick();assert.ok(!node('timeline').innerHTML.includes('schedule-dotted'));
node('language').onclick();click({move:'lanes'});
assert.equal(node('move-panel').hidden,false);assert.ok(node('choices').innerHTML.includes('Outside your city stay'));
targetDay='departure';node('move-time').value='09:30';node('apply').onclick();
assert.ok(node('timeline').innerHTML.includes('Moved to Day 2'));assert.equal(node('move-panel').hidden,true);
node('day').value='departure';node('day').onchange();assert.ok(node('timeline').innerHTML.includes('Moved from Day 1'));
node('theme').onclick();assert.equal(document.documentElement.dataset.theme,'dark');
node('reset').onclick();assert.ok(!node('timeline').innerHTML.includes('schedule-dotted'));assert.equal(node('undo').disabled,true);
node('scenario').value='energetic';node('scenario').onchange();
assert.equal(node('future-panel').hidden,false);assert.ok(node('future-stops').innerHTML.includes('Move to this day'));
assert.ok(!node('timeline').innerHTML.includes('data-event="lanes"'),'Tomorrow’s stop is not already on today’s rail');
node('future-stops').onclick({target:{closest:()=>({dataset:{forward:'lanes'}})}});
assert.equal(targetDay,'arrival','Bring-forward action preselects the day being reviewed');
node('move-time').value='15:30';node('apply').onclick();
assert.ok(node('timeline').innerHTML.includes('Moved from Day 2'));assert.equal(node('future-panel').hidden,true);
assert.equal((node('timeline').innerHTML.match(/data-event="lanes"/g)??[]).length,1,'One active stop, no duplicate widget');
node('day').value='departure';node('day').onchange();assert.ok(node('timeline').innerHTML.includes('Moved to Day 1'));assert.ok(node('timeline').innerHTML.includes('schedule-dotted'));
node('language').onclick();assert.ok(node('timeline').innerHTML.includes('已移至 第1天'));
node('undo').onclick();assert.ok(!node('timeline').innerHTML.includes('schedule-dotted'));
assert.ok(node('timeline').innerHTML.includes('data-skip="lanes"'),'Undo restores tomorrow’s active stop');
console.log('Scheduling prototype: earlier/later moves, fixed locks, city boundaries, unknown constraints, route allowances, meal conflicts, rest, skip/move preservation, Undo and shared bilingual card generation passed. Browser QA remains separate.');
