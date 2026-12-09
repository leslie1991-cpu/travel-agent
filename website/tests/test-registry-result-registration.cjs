const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const registry=require('../scripts/registry-trips.cjs'),routing=require('../scripts/registry-service-routes.cjs');
const clone=value=>JSON.parse(JSON.stringify(value)),registryId='synthetic-registry-workbook-12345',books={example:'synthetic-example-workbook-12345',island7:'synthetic-island-workbook-12345'};
const trips=[registry.headers,...Object.entries(books).map(([slug,id])=>[slug.toUpperCase(),slug,'示例','2099-01-01','2099-01-03','Upcoming','Sheet linked',id,'',slug,'','Asia/Singapore','','trip'])];
const route=(slug,state='Reviewed')=>[slug,'normalized-entity-tables-v1','Source layout','','a'.repeat(64),'Finance export','B2','Enabled','Enabled','Enabled',state];
const routes=[routing.headers,route('example'),route('island7','Prepared')],options={registryId,kind:'quiz'};
const before=JSON.stringify({routes,trips}),read=()=>routing.read(routes,trips,options),value=read();
assert.deepEqual(Object.keys(value.routes),['example']);assert.deepEqual(value.pending,['island7']);assert.equal(value.trips.island7,books.island7);
assert.equal(JSON.stringify({routes,trips}),before,'Discovery never edits metadata or approves a prepared trip');
for(const mutate of [r=>r[0].push('Unknown'),r=>r.push(route('example')),r=>r[1][0]='unknown',r=>r[1][1]='legacy',r=>r[1][4]='not-reviewed',r=>r[1][5]='',r=>r[1][7]='Yes',r=>r[1][10]='Auto',r=>r[1][2]='Bad/Sheet']){const bad=clone(routes);mutate(bad);assert.throws(()=>routing.read(bad,trips,options));}
const paused=clone(routes);paused[1][10]='Paused';assert.deepEqual(routing.read(paused,trips,options).routes,{});
const noQuiz=clone(routes);noQuiz[1][7]='Disabled';assert.deepEqual(routing.read(noQuiz,trips,options).routes,{});assert.ok(routing.read(noQuiz,trips,{...options,kind:'dinner'}).routes.example);
const prism=clone(routes);prism[0]=routing.prismHeaders;prism[1][11]='prism';
assert.equal(routing.read(prism,trips,{...options,kind:'website'}).routes.example.finance.provider,'prism');
const unsupported=clone(prism);unsupported[1][11]='external';assert.throws(()=>routing.read(unsupported,trips,options));
const missingBinding=clone(prism);missingBinding[1][5]='';missingBinding[1][6]='';assert.throws(()=>routing.read(missingBinding,trips,options));

function runtime(kind,combined=false){
 const keys=kind==='quiz'?['QUIZ_TRIPS','QUIZ_TRIP_ALIASES']:[kind==='lunch'?'LUNCH_TRIPS':'DINNER_TRIPS',kind==='lunch'?'LUNCH_TRIP_ALIASES':'DINNER_TRIP_ALIASES'];
 const props={[keys[0]]:JSON.stringify({legacy:books.example}),MEAL_KIND:kind==='quiz'?'dinner':kind,TABLE_TRIPS:JSON.stringify({example:{...value.routes.example,registry:registryId}})};
 const grids=new Map([[registryId,new Map([['Trips',clone(trips)],['Service routes',clone(routes)]])],...Object.values(books).map(id=>[id,new Map()])]);
 const writes=[],logs=[],triggers=[];let hook=()=>{},propertyFailure=false,locked=false;
 function book(id){assert.ok(grids.has(id),'Unknown workbook');const tables=grids.get(id);return {getId:()=>id,getSheetByName:name=>{
  if(!tables.has(name))return null;const cells=tables.get(name);return {getLastRow:()=>cells.length,getLastColumn:()=>Math.max(0,...cells.map(row=>row.length)),getRange:(r,c,n=1,m=1)=>({getDisplayValues:()=>{hook(id,name);return Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>String(cells[r+i-1]?.[c+j-1]??'')));},getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>cells[r+i-1]?.[c+j-1]??'')),setValues(values){assert.notEqual(id,registryId,'Registry is read-only');assert.ok((combined?['Lunch Votes','Dinner Votes']:[kind==='quiz'?'Quiz Results':kind==='lunch'?'Lunch Votes':'Dinner Votes']).includes(name),'Only fixed result tables writable');writes.push({id,name});for(let i=0;i<n;i++)cells[r+i-1]=clone(values[i]);return this;}})};
 },insertSheet(name){assert.ok(!tables.has(name));tables.set(name,[]);return this.getSheetByName(name);}};}
 const context=vm.createContext({FOOD_COMBINED_SERVICE:combined,Date,Intl,console:{log:text=>logs.push(text)},TableFeed:{resultConnections:(r,t,o)=>routing.read(clone(r),clone(t),clone(o))},PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null,setProperty:(key,v)=>props[key]=v,deleteProperty:key=>delete props[key],setProperties(values){if(propertyFailure){propertyFailure=false;const [key,v]=Object.entries(values)[0];props[key]=v;throw Error('Synthetic partial property failure');}Object.assign(props,values);}})},SpreadsheetApp:{openById:book,flush(){}},LockService:{getScriptLock:()=>({tryLock:()=>!locked,releaseLock(){}})},ScriptApp:{getProjectTriggers:()=>triggers,newTrigger:name=>({timeBased(){return this;},everyMinutes(n){assert.equal(n,15);return this;},create(){triggers.push({getHandlerFunction:()=>name});}})}});
 for(const file of ['EntitySources.gs','EntityCatalogs.gs','ResultRegistration.gs'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../table-feed',file),'utf8'),context);
 vm.runInContext(fs.readFileSync(path.resolve(__dirname,kind==='quiz'?'../quiz-sync/Code.gs':'../dinner-voting/Code.gs'),'utf8'),context);
 // Catalog content is covered by test-entity-result-catalog. This test isolates
 // discovery/activation/header lifecycle while exercising the real identities,
 // routing, setup, retry and fixed-table registration functions.
 context[kind==='quiz'?'qCatalog':'dCatalog']=trip=>({book:book((kind==='quiz'?context.qTripIdentity(trip):context.dTripIdentity(trip)).workbook)});
 return {context,props,keys,grids,writes,logs,triggers,setHook(fn){hook=fn;},failProperty(){propertyFailure=true;},setLocked(v){locked=v;},identity:trip=>kind==='quiz'?context.qTripIdentity(trip):context.dTripIdentity(trip)};
}
for(const kind of ['quiz','dinner','lunch']){
 const r=runtime(kind),ctx=r.context,originalProps=clone(r.props);
 assert.equal(ctx.resultRegistryState_(kind),undefined,'No explicit activation preserves the installed property path');
 assert.equal(r.identity('legacy').workbook,books.example);assert.equal(ctx.resultRegistryTrips_(kind),undefined);
 assert.throws(()=>ctx.connectRegistryResults_(registryId,{}),/not_configured/,'An existing identity cannot disappear during cutover');assert.deepEqual(r.props,originalProps,'Failed activation restores root and alias properties exactly');
 ctx.connectRegistryResults_(registryId,{legacy:'example'});assert.equal(r.writes.length,0,'Configuration does not write source or result cells');
 assert.equal(r.identity('legacy').canonical,'example');assert.equal(r.identity('example').workbook,books.example);assert.equal(ctx.tableConfig_('example').manifestDigest,'a'.repeat(64));
 assert.throws(()=>ctx.tableConfig_('island7'),/not_configured/,'A prepared trip cannot fall back to legacy content');
 const first=clone(ctx.registerPreparedResultTrips());assert.equal(first[0].status,'awaiting_reviewed_route');assert.equal(first[1].status,'results_prepared');assert.equal(r.writes.length,1);assert.equal(r.writes[0].id,books.example);
 const resultName=r.writes[0].name,exampleTable=r.grids.get(books.example).get(resultName);exampleTable.push(['retained-synthetic-history']);
 // Real tab validators reject malformed/private histories separately; preserve
 // the existing row during header-only registration and never replace the tab.
 assert.equal(clone(ctx.registerPreparedResultTrips())[1].status,'already_prepared');assert.equal(r.writes.length,1);assert.equal(exampleTable[1][0],'retained-synthetic-history');
 r.grids.get(registryId).get('Service routes')[2][10]='Reviewed';
 assert.equal(r.identity('island7').workbook,books.island7,'Appending/reviewing metadata discovers a new trip with no code/property rewrite');
 const oldStatic=clone(r.props[r.keys[0]]),newReport=clone(ctx.registerPreparedResultTrips());assert.equal(newReport.find(row=>row.trip==='island7').status,'results_prepared');assert.equal(r.props[r.keys[0]],oldStatic,'Static trip maps are retained for rollback, not independently updated');
 assert.equal(r.writes.length,2);assert.equal(r.writes[1].id,books.island7);
 const config=ctx.tableConfig_('island7');assert.equal(config.registry,registryId);assert.equal(config.finance.sheet,'Finance export');
 r.grids.get(registryId).get('Service routes')[2][10]='Paused';assert.throws(()=>ctx.tableConfig_('island7'),/not_configured/);assert.equal(clone(ctx.registerPreparedResultTrips()).find(row=>row.trip==='island7').status,'paused');
 r.grids.get(registryId).get('Service routes')[1][kind==='quiz'?7:kind==='dinner'?8:9]='Disabled';assert.throws(()=>ctx.tableConfig_('example'),/not_configured/,'A service switch never falls back to TABLE_TRIPS');
 const count=r.writes.length;r.setLocked(true);assert.throws(()=>ctx.registerPreparedResultTrips(),/busy/);assert.equal(r.writes.length,count);r.setLocked(false);
 r.grids.get(registryId).get('Service routes')[1][kind==='quiz'?7:kind==='dinner'?8:9]='Enabled';ctx.installResultRegistration();ctx.installResultRegistration();assert.equal(r.triggers.length,1);r.triggers.push({getHandlerFunction:()=> 'registerPreparedResultTrips'});assert.throws(()=>ctx.installResultRegistration(),/duplicate_registration_triggers_require_review/);
 const failed=runtime(kind),beforeProps=clone(failed.props);failed.failProperty();assert.throws(()=>failed.context.connectRegistryResults_(registryId,{legacy:'example'}),/Synthetic partial/);assert.deepEqual(failed.props,beforeProps,'A partial property failure restores the exact prior configuration');
 const racing=runtime(kind);racing.context.connectRegistryResults_(registryId,{legacy:'example'});let reads=0;racing.setHook((id,name)=>{if(name==='Service routes'&&++reads===2)racing.grids.get(registryId).get(name)[1][4]='b'.repeat(64);});assert.throws(()=>racing.context.tableConfig_('example'),/source_changed/);assert.equal(racing.writes.length,0);
 assert.ok(r.logs.every(line=>!line.includes('retained-synthetic-history')),'Status reports do not export result data');
}
console.log('Registry result onboarding passed: strict shared pins/joins, preserved aliases/history/properties, explicit activation/rollback, prepared/paused/service-disabled rejection without fallback, new-trip discovery without code edits, isolated fixed result headers, paired-source race guards and idempotent owner triggers. Real Google deployment remains separate.');

const food=runtime('dinner',true),foodCtx=food.context;
food.props.LUNCH_TRIPS=JSON.stringify({old:books.example});const foodBefore=clone(food.props);
assert.throws(()=>foodCtx.connectFoodRegistryResults_(registryId,{lunch:{old:'example'},dinner:{}}),/not_configured/);
assert.deepEqual(food.props,foodBefore,'Second-meal failure rolls both configurations back');
foodCtx.connectFoodRegistryResults_(registryId,{lunch:{old:'example'},dinner:{legacy:'example'}});
const registration=clone(foodCtx.installResultRegistration());assert.deepEqual(food.writes.map(w=>w.name),['Lunch Votes','Dinner Votes']);
assert.ok(registration.some(row=>row.meal==='lunch'&&row.status==='results_prepared'));assert.ok(registration.some(row=>row.meal==='dinner'&&row.status==='results_prepared'));
const foodTables=food.grids.get(books.example);for(const name of ['Lunch Votes','Dinner Votes'])foodTables.get(name).push(['retained-'+name]);
foodCtx.installResultRegistration();assert.equal(food.triggers.length,1,'One trigger registers both meals');
assert.equal(food.writes.length,2);for(const name of ['Lunch Votes','Dinner Votes'])assert.equal(foodTables.get(name)[1][0],'retained-'+name);
const foodRoutes=food.grids.get(registryId).get('Service routes');foodRoutes[1][9]='Disabled';
assert.throws(()=>foodCtx.dWithMeal_('lunch',()=>foodCtx.tableConfig_('example')),/not_configured/);
assert.equal(foodCtx.dWithMeal_('dinner',()=>foodCtx.tableConfig_('example')).manifestDigest,'a'.repeat(64),'Lunch disabled does not pause dinner');
foodRoutes[2][10]='Reviewed';const newFood=clone(foodCtx.registerPreparedResultTrips());
assert.equal(newFood.filter(row=>row.trip==='island7'&&row.status==='results_prepared').length,2,'New trip discovers both fixed tables');
assert.equal(foodCtx.dMeal(),'dinner','Owner registration restores default scope');
console.log('Combined food registration passed: atomic two-meal setup, independent service switches, retained histories, one trigger and automatic future-trip discovery.');
