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
if(require.main===module){
 const args=process.argv.slice(2);if(args.length!==4)throw Error('Usage: node website/table-feed/package-setup.cjs <quiz|lunch|dinner> <routing.json> <verified-aliases.json> <private-directory>');
 writeSetup(path.resolve(args[3]),args[0],JSON.parse(fs.readFileSync(args[1],'utf8')),JSON.parse(fs.readFileSync(args[2],'utf8')));
 console.log('Owner setup regenerated from explicit reviewed routing; no Google changes performed.');
}
module.exports={setupSource,writeSetup};
