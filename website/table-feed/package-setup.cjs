// Generate owner-only result-service routing from the same reviewed routing
// object as the importer. Never copy an old Setup.gs or initialize result tabs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {check}=require('../scripts/apps-script-syntax.cjs');
function setupSource(meal,routes,aliases){
 assert.ok(['quiz','lunch','dinner'].includes(meal),'Unknown result service');
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
 assert.ok(object(routes)&&Object.keys(routes).length&&object(aliases),'Prepared routes and aliases required');
 const id=/^[a-z][a-z0-9-]{0,79}$/;
 for(const [trip,route]of Object.entries(routes)){
  assert.match(trip,id);assert.ok(object(route)&&route.sourceFormat==='normalized-entity-tables-v1','Expected compact source route');
  assert.match(route.workbook??'',/^[A-Za-z0-9_-]{20,100}$/);assert.match(route.manifestDigest??'',/^[a-f0-9]{64}$/,'Reviewed manifest digest required');
 }
 for(const [alias,target]of Object.entries(aliases)){
  assert.match(alias,id);assert.ok(id.test(target)&&alias!==target&&!Object.hasOwn(routes,alias)&&Object.hasOwn(routes,target)&&!Object.hasOwn(aliases,target),'Invalid legacy alias');
 }
 const title=meal[0].toUpperCase()+meal.slice(1),handler=meal==='quiz'?'configureTableQuiz_':'configureTableFood_';
 const source='// Generated from reviewed routing. Owner-only coordinated cutover; no initialization or result-cell writes.\n'+
  'function connectPrepared'+title+'(){\n '+handler+'('+JSON.stringify(routes).replace(/</g,'\\u003c')+','+JSON.stringify(aliases)+');\n}\n';
 check(source,'Prepared '+meal+' setup');return source;
}
function writeSetup(directory,meal,routes,aliases){
 const source=setupSource(meal,routes,aliases);fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(path.join(directory,'Setup.gs'),source);return source;
}
function registrySetupSource(meal,registryId,aliases){
 if(meal==='food'){
  assert.ok(aliases&&typeof aliases==='object'&&!Array.isArray(aliases));assert.deepEqual(Object.keys(aliases).sort(),['dinner','lunch']);
  for(const kind of ['lunch','dinner'])registrySetupSource(kind,registryId,aliases[kind]);
  const source='// One-time combined food setup. Existing histories remain separate.\nfunction connectSharedFoodRegistry(){\n if(typeof FOOD_COMBINED_SERVICE==="undefined"||!FOOD_COMBINED_SERVICE)throw Error("wrong_result_service");\n'+' connectFoodRegistryResults_('+JSON.stringify(registryId)+','+JSON.stringify(aliases)+');\n'+' return installResultRegistration();\n}\n';
  check(source,'Shared food Registry setup');return source;
 }
 assert.ok(['quiz','lunch','dinner'].includes(meal),'Unknown result service');assert.match(registryId??'',/^[A-Za-z0-9_-]{20,100}$/,'Shared Registry required');
 assert.ok(aliases&&typeof aliases==='object'&&!Array.isArray(aliases),'Explicit aliases required');
 for(const [alias,target]of Object.entries(aliases))assert.ok(/^[a-z][a-z0-9-]{0,79}$/.test(alias)&&/^[a-z][a-z0-9-]{0,79}$/.test(target)&&alias!==target&&!Object.hasOwn(aliases,target),'Invalid legacy alias');
 const title=meal[0].toUpperCase()+meal.slice(1),source='// One-time owner setup; future trips come from the reviewed shared Registry.\nfunction connectShared'+title+'Registry(){\n if(resultKind_()!=='+JSON.stringify(meal)+')throw Error("wrong_result_service");\n connectRegistryResults_('+JSON.stringify(registryId)+','+JSON.stringify(aliases)+');\n return installResultRegistration();\n}\n';
 check(source,'Shared '+meal+' Registry setup');return source;
}
function writeRegistrySetup(directory,meal,registryId,aliases){const source=registrySetupSource(meal,registryId,aliases);fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(path.join(directory,'Setup.gs'),source);return source;}
if(require.main===module){
 const args=process.argv.slice(2);
 if(args[0]==='--registry'){
  assert.equal(args.length,5,'Usage: --registry <quiz|food|lunch|dinner> <registry-id> <verified-aliases.json> <private-directory>');writeRegistrySetup(path.resolve(args[4]),args[1],args[2],JSON.parse(fs.readFileSync(args[3],'utf8')));
 }else{
  if(args.length!==4)throw Error('Usage: node website/table-feed/package-setup.cjs <quiz|lunch|dinner> <routing.json> <verified-aliases.json> <private-directory>');
  writeSetup(path.resolve(args[3]),args[0],JSON.parse(fs.readFileSync(args[1],'utf8')),JSON.parse(fs.readFileSync(args[2],'utf8')));
 }
 console.log('Owner setup regenerated from explicit reviewed routing; no Google changes performed.');
}
module.exports={setupSource,writeSetup,registrySetupSource,writeRegistrySetup};
