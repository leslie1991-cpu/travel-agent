const assert=require('node:assert/strict'),vm=require('node:vm');
const {setupSource,registrySetupSource}=require('../table-feed/package-setup.cjs');
const route={sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic-workbook-1234567890',registry:'synthetic-registry-1234567890',manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64)};
for(const meal of ['quiz','lunch','dinner']){
 const routes={example:route},aliases={previous:'example'},calls=[],handler=meal==='quiz'?'configureTableQuiz_':'configureTableFood_',name='connectPrepared'+meal[0].toUpperCase()+meal.slice(1);
 const context=vm.createContext({[handler]:(...args)=>calls.push(JSON.parse(JSON.stringify(args)))});
 vm.runInContext(setupSource(meal,routes,aliases),context);assert.equal(calls.length,0,'Copying setup never activates it');context[name]();assert.deepEqual(calls,[[routes,aliases]]);
 const changed={example:{...route,manifestDigest:'b'.repeat(64)}};
 assert.match(setupSource(meal,changed,aliases),new RegExp('b'.repeat(64)));assert.doesNotMatch(setupSource(meal,changed,aliases),new RegExp('a'.repeat(64)),'Regeneration cannot retain a stale manifest pin');
 assert.throws(()=>setupSource(meal,routes,{example:'example'}),/alias/);assert.throws(()=>setupSource(meal,routes,{previous:'missing'}),/alias/);
 assert.throws(()=>setupSource(meal,{example:{...route,manifestDigest:'old'}},{}),/manifest digest/);
 const registryCalls=[],registryContext=vm.createContext({resultKind_:()=>meal,connectRegistryResults_:(...args)=>registryCalls.push(args),installResultRegistration:()=>registryCalls.push('install')});
 const registrySource=registrySetupSource(meal,route.registry,aliases);vm.runInContext(registrySource,registryContext);assert.equal(registryCalls.length,0);registryContext['connectShared'+meal[0].toUpperCase()+meal.slice(1)+'Registry']();
 assert.deepEqual(JSON.parse(JSON.stringify(registryCalls)),[[route.registry,aliases],'install']);assert.ok(!registrySource.includes(route.workbook)&&!registrySource.includes(route.manifestDigest),'Shared setup has no per-trip workbook IDs or pins');
 registryContext.resultKind_=()=>meal==='quiz'?'dinner':'quiz';const beforeCalls=registryCalls.length;assert.throws(()=>registryContext['connectShared'+meal[0].toUpperCase()+meal.slice(1)+'Registry'](),/wrong_result_service/);assert.equal(registryCalls.length,beforeCalls,'Pasting a wrapper into the wrong project cannot activate a different writer');
}
assert.throws(()=>setupSource('feed',{example:route},{}),/Unknown/);
console.log('Result-service setup passed: exact explicit routing/aliases, fresh manifest pins, no copy-time initialization or activation and rejected stale/ambiguous mappings.');

const foodCalls=[],foodContext=vm.createContext({FOOD_COMBINED_SERVICE:true,connectFoodRegistryResults_:(...args)=>foodCalls.push(args),installResultRegistration:()=>foodCalls.push('install')});
const foodAliases={lunch:{old:'example'},dinner:{previous:'example'}};
vm.runInContext(registrySetupSource('food',route.registry,foodAliases),foodContext);assert.equal(foodCalls.length,0);foodContext.connectSharedFoodRegistry();
assert.deepEqual(JSON.parse(JSON.stringify(foodCalls)),[[route.registry,foodAliases],'install']);
foodContext.FOOD_COMBINED_SERVICE=false;assert.throws(()=>foodContext.connectSharedFoodRegistry(),/wrong_result_service/);
assert.throws(()=>registrySetupSource('food',route.registry,{lunch:{}}));
