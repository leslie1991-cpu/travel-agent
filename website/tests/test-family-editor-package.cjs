const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const editor=path.resolve(__dirname,'../itinerary-editor'),{packageFamilyEditor,schedulingSource}=require('../itinerary-editor/family-package.cjs');
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-family-editor-'));
try{
 execFileSync(process.execPath,[path.join(editor,'build.cjs')],{stdio:'pipe'});
 const generated=path.join(editor,'generated'),ownerManifest=fs.readFileSync(path.join(generated,'appsscript.json'),'utf8'),ownerCode=fs.readFileSync(path.join(generated,'Code.gs'),'utf8'),receipt=packageFamilyEditor(generated,temporary),source=fs.readFileSync(path.join(temporary,'Code.gs'),'utf8');
 assert.equal(receipt.codeSha256,crypto.createHash('sha256').update(source).digest('hex'));assert.equal(receipt.ownerAdministrationIncluded,false);
 assert.doesNotMatch(source,/NewTripAuthority_|REGISTRY_OWNER_TOKEN|new-trip-draft|new-trip-context/,'Owner-only credential/transport never enters anonymous package');
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(temporary,'appsscript.json'))).webapp,{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'});
 assert.equal(fs.readFileSync(path.join(generated,'appsscript.json'),'utf8'),ownerManifest);assert.equal(fs.readFileSync(path.join(generated,'Code.gs'),'utf8'),ownerCode);
 for(const name of ['getEditor','saveEditor','setupImmediateScheduling_','createTrip','configureDemoEnrollment','prepareDemoEnrollment','activateDemoEnrollment','getDemoSnapshot'])assert.doesNotMatch(source,new RegExp('function '+name+'\\('),'Admin and legacy RPC omitted: '+name);
 assert.match(source,/function editorOwner_\(/);assert.match(source,/active !== effective/,'Strict owner identity guard retained');
 assert.match(source,/const EDITOR_FAMILY_DEPLOYMENT=true;/);assert.equal(fs.readFileSync(path.join(temporary,'ImmediateEditor.html'),'utf8'),fs.readFileSync(path.join(generated,'ImmediateEditor.html'),'utf8'));
 assert.equal(fs.existsSync(path.join(temporary,'Editor.html')),false);assert.equal(fs.existsSync(path.join(temporary,'Setup.gs')),false);
 assert.throws(()=>packageFamilyEditor(generated,temporary),/Refusing to overwrite/);
 // Execute the actual generated HTML's complete initialization, independently
 // of the server dispatch allowlist. No Google callback or save is invoked.
 const {JSDOM}=require('../itinerary-editor/node_modules/jsdom'),generatedHtml=fs.readFileSync(path.join(temporary,'ImmediateEditor.html'),'utf8');
 const knownParents=['https://go.emilie-travel.workers.dev','https://go.liftnest.workers.dev','https://atlas.liftnest.workers.dev','http://127.0.0.1:8082'];
 const rejectedParents=['https://evil.invalid','http://go.liftnest.workers.dev','https://go.liftnest.workers.dev:8443','https://go.liftnest.workers.dev/','https://go.liftnest.workers.dev.evil.invalid','https://unknown.liftnest.workers.dev','https://atlas.liftnest.workers.dev?parent=1','https://user@atlas.liftnest.workers.dev'];
 for(const parent of [...knownParents,...rejectedParents]){
  const config={stop:'museum',intent:'time',lang:'en',embedded:true,bridge:'a'.repeat(36),parent};
  const html=generatedHtml.replace(/(<script id="focus-config"[^>]*>)[\s\S]*?(<\/script>)/,'$1'+JSON.stringify(config)+'$2').replace('const trip=<?!= JSON.stringify(trip) ?>;','const trip="china";');
  assert.doesNotMatch(html,/<\?!=/,'all synthetic template values are rendered');
  const dom=new JSDOM(html,{url:'https://n-synthetic-script.googleusercontent.com/editor',runScripts:'outside-only'}),w=dom.window;let reads=0,commands=0;
  try{
   const rpc={withSuccessHandler(){return this;},withFailureHandler(){return this;},getImmediateEditor(trip){assert.equal(trip,'china');reads++;}};w.google={script:{run:rpc}};
   vm.runInContext([...w.document.querySelectorAll('script')].find(node=>node.type!=='application/json').textContent,dom.getInternalVMContext());
   assert.equal(reads,1,'actual initialization performs only the existing read RPC');assert.equal(w.eval('scheduleBridge!==null'),knownParents.includes(parent),'client bridge activation for '+parent);
   w.bridgeTimeCommand=()=>commands++;
   const data={v:1,bridge:config.bridge,type:'check-schedule-time'};
   w.bridgeCommand({source:w.top,origin:'https://evil.invalid',data});w.bridgeCommand({source:{},origin:parent,data});assert.equal(commands,0,'wrong message origin or window never reaches the command handler');
   w.bridgeCommand({source:w.top,origin:parent,data});assert.equal(commands,knownParents.includes(parent)?1:0,'only the exact initialized parent reaches the existing command parser');
  }finally{w.close();}
 }
 // Test the actual family dispatch against the existing strict request parser.
 const state={available:true,calls:[],fail:false},context=vm.createContext({Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})},ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({setMimeType:()=>({text})})},HtmlService:{createHtmlOutput:text=>({html:text,setXFrameOptionsMode(value){this.frame=value;return this;}})}});
 vm.runInContext('const EDITOR_FAMILY_DEPLOYMENT=true;\n'+schedulingSource(ownerCode)+'\n'+fs.readFileSync(path.join(editor,'FamilyEntrypoint.gs'),'utf8'),context);
 context.editorScheduleAccess_=trip=>{if(!state.available)throw Error('private secret@example.invalid');if(trip!==undefined&&!['china','japan'].includes(trip))throw Error('disabled');return {};};
 const model={mode:'flexible',sourceRevision:'a'.repeat(64),fixed:[],stops:[],plan:[],actorKey:'shared-server-key',history:[],evidenceMode:'planning',warnings:[]};
 context.getImmediateEditor=trip=>{state.calls.push(['get',trip]);if(state.fail)throw Error('TOKEN_PRIVATE');return model;};context.getImmediateChoices=request=>{state.calls.push(['choices',JSON.parse(JSON.stringify(request))]);return {v:1,dates:[]};};context.saveImmediateEditor=request=>{state.calls.push(['save',JSON.parse(JSON.stringify(request))]);if(state.fail)throw Error('TOKEN_PRIVATE');return {status:'committed',transaction:request.attempt};};
 const post=value=>JSON.parse(context.doPost({postData:{type:'application/json',contents:JSON.stringify(value)}}).text),request={v:1,trip:'china',attempt:'synthetic-family-0001',before:'a'.repeat(64),action:{kind:'apply',operations:[{id:'museum',kind:'time',date:'2099-01-01',start:'10:00',minutes:1}]}};
 state.available=false;let readBody=false;assert.equal(JSON.parse(context.doPost({get postData(){readBody=true;throw Error('must not read');}}).text).error,'unavailable');assert.equal(readBody,false);state.available=true;
 assert.equal(post({v:1,action:'getEditor',trip:'china'}).ok,true);const choices=post({v:1,action:'choices',trip:'japan'});assert.equal(choices.ok,true);assert.ok(!('actorKey' in choices.result)&&!('history' in choices.result));
 assert.equal(post({v:1,action:'apply',request}).result.transaction,request.attempt);assert.deepEqual(state.calls.at(-1),['save',request]);assert.equal(post({v:1,action:'apply',request}).result.transaction,request.attempt);
 const undo={...request,attempt:'synthetic-family-0002',action:{kind:'undo',transaction:request.attempt}};assert.equal(post({v:1,action:'undo',request:undo}).ok,true);
 const slot={v:1,trip:'china',before:'a'.repeat(64),id:'museum',minutes:1};assert.equal(post({v:1,action:'timeChoices',request:slot}).ok,true);
 const count=state.calls.length;
 for(const input of [{v:1,action:'getDemoSnapshot',request:{v:1,trip:'demo'}},{v:1,action:'createTrip',request:{v:1,attempt:'synthetic-create-0001',spec:{},newUsers:[]}},{v:1,action:'configureDemo',request:{v:1,trip:'demo',attempt:'synthetic-config-0001'}},{v:1,action:'getEditor',trip:'china',actor:'forged'},{v:1,action:'apply',request:{...request,workbook:'forged'}},{v:1,action:'apply',request:{...request,action:{kind:'apply',operations:[{id:'museum',kind:'delete'}]}}}])assert.equal(post(input).error,'invalid_request');
 assert.equal(post({v:1,action:'getEditor',trip:'penang'}).error,'operation_failed');assert.equal(state.calls.length,count,'Rejected actions never dispatch');
 state.fail=true;assert.deepEqual(post({v:1,action:'apply',request}),{v:1,ok:false,error:'operation_failed',retrySameRequest:true});assert.ok(!JSON.stringify(post({v:1,action:'getEditor',trip:'china'})).includes('PRIVATE'));
 state.available=false;const page=context.doGet({get parameter(){throw Error('must authorize first');}});assert.ok(page.html.includes('unavailable'));assert.ok(!page.html.includes('private'));
 // Only explicit embedded family pages allow framing; dispatch and guards stay
 // identical. Invalid/repeated embed values never reach the source reader.
 state.available=true;let reads=0,lastTemplate;
 const output=()=>({title:null,frame:null,setTitle(value){this.title=value;return this;},setXFrameOptionsMode(value){this.frame=value;return this;}});
 context.HtmlService.XFrameOptionsMode={ALLOWALL:'allowall'};
 context.HtmlService.createTemplateFromFile=()=>{lastTemplate={evaluate:output};return lastTemplate;};
 context.editorBook_=()=>{reads++;return {structural:true};};context.editorImmediateEnabled_=()=>true;context.editorImmediateGuard_=()=>{};
 let rendered=context.doGet({parameter:{trip:'china',stop:'museum',intent:'time',lang:'en',embed:'1'}});assert.equal(rendered.frame,'allowall');assert.equal(lastTemplate.embedded,true);
 rendered=context.doGet({parameter:{trip:'china'}});assert.equal(rendered.frame,null);assert.equal(lastTemplate.embedded,false);
 const beforeReads=reads;for(const e of [{parameter:{trip:'china',embed:'0'}},{parameter:{trip:'china',embed:'1',other:'forged'}},{parameter:{trip:'china',embed:'1'},parameters:{trip:['china'],embed:['1','1']}}])assert.match(context.doGet(e).html,/unavailable/);assert.equal(reads,beforeReads);
 const bridge={trip:'china',stop:'museum',intent:'skip',embed:'1',bridge:'a'.repeat(36),parent:'https://go.emilie-travel.workers.dev'};rendered=context.doGet({parameter:bridge});assert.equal(rendered.frame,'allowall');assert.equal(lastTemplate.bridgeToken,bridge.bridge);assert.equal(lastTemplate.parentOrigin,bridge.parent);
 for(const parent of ['https://go.liftnest.workers.dev','https://atlas.liftnest.workers.dev','http://127.0.0.1:8082']){rendered=context.doGet({parameter:{...bridge,parent}});assert.equal(rendered.frame,'allowall');assert.equal(lastTemplate.parentOrigin,parent,'only an exact known parent is passed to the bridge');}
 rendered=context.doGet({parameter:{...bridge,intent:'time'}});assert.equal(rendered.frame,'allowall');assert.equal(lastTemplate.initialIntent,'time','Time bridge GET stays read-only and embedded');
 const batch={...bridge,intent:'batch'};delete batch.stop;rendered=context.doGet({parameter:batch});assert.equal(rendered.frame,'allowall');assert.equal(lastTemplate.initialIntent,'batch');assert.equal(lastTemplate.initialStop,'','Batch bridge GET does not select or edit a stop');
 assert.match(context.doGet({parameter:{...batch,stop:'museum'}}).html,/unavailable/,'Batch bridge cannot carry an unrelated focused stop');
 const bridgeReads=reads;for(const patch of [{embed:undefined},...['https://evil.invalid','http://go.liftnest.workers.dev','https://go.liftnest.workers.dev:8443','https://go.liftnest.workers.dev/','https://go.liftnest.workers.dev.evil.invalid','https://unknown.liftnest.workers.dev','https://atlas.liftnest.workers.dev?parent=1','https://user@atlas.liftnest.workers.dev'].map(parent=>({parent})),{bridge:'short'},{intent:'unknown'},{stop:''}])assert.match(context.doGet({parameter:{...bridge,...patch}}).html,/unavailable/);assert.equal(reads,bridgeReads,'Rejected bridges never read source');
 // google.script.run bypasses doPost, so every public method independently
 // validates its shape/trip and replaces private implementation errors.
 const direct=vm.createContext({Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})}});
 vm.runInContext(schedulingSource(ownerCode)+'\n'+fs.readFileSync(path.join(editor,'FamilyEntrypoint.gs'),'utf8'),direct);
 const calls=[];let enabled=true,privateFailure=false;
 direct.editorScheduleAccess_=trip=>{if(!enabled||trip!==undefined&&trip!=='china')throw Error('PRIVATE_SCOPE');};
 for(const method of ['getImmediateEditor','getImmediateChoices','saveImmediateEditor','cancelImmediateEditor'])direct[method+'_']=input=>{calls.push([method,JSON.parse(JSON.stringify(input))]);if(privateFailure)throw Error('PRIVATE_SOURCE booking@example.invalid');return {ok:true};};
 assert.equal(direct.getImmediateEditor('china').ok,true);assert.equal(direct.getImmediateChoices(slot).ok,true);assert.equal(direct.saveImmediateEditor(request).ok,true);assert.equal(direct.cancelImmediateEditor(request).ok,true);
 const directCount=calls.length;
 for(const invoke of [()=>direct.getImmediateEditor('japan'),()=>direct.getImmediateEditor({trip:'china'}),()=>direct.getImmediateChoices({...slot,actor:'forged'}),()=>direct.saveImmediateEditor({...request,workbook:'forged'}),()=>direct.cancelImmediateEditor({...request,attempt:'short'})])assert.throws(invoke,error=>!error.message.includes('PRIVATE')&&!error.message.includes('invalid_request'));
 assert.equal(calls.length,directCount);privateFailure=true;
 for(const invoke of [()=>direct.getImmediateEditor('china'),()=>direct.getImmediateChoices(slot),()=>direct.saveImmediateEditor(request),()=>direct.cancelImmediateEditor(request)])assert.throws(invoke,error=>error.message.includes('Retry the same save')&&!error.message.includes('PRIVATE_SOURCE'));
 enabled=false;let inspected=false;assert.throws(()=>direct.saveImmediateEditor({get action(){inspected=true;throw Error('bad');}}));assert.equal(inspected,false,'Service access precedes direct request parsing');
}finally{fs.rmSync(temporary,{recursive:true,force:true});}
console.log('Family editor package passed: separate owner-executed anonymous manifest, scheduling-only public RPC surface, strict owner guard retained, bounded parser/dispatch, safe errors and exact retry identity. Synthetic only; no Google writes or deployment.');
