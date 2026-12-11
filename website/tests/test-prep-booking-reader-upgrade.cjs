'use strict';
// Synthetic local packet composition only; no credentials, Google or writes.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {prepareUpgrade,inspectTargets,hash,BASE,CANONICAL_PINS}=require('../scripts/prepare-booking-reader-upgrade.cjs');
const acorn=require(require.resolve('acorn',{paths:[path.resolve(__dirname,'../itinerary-editor')]}));
const clone=structuredClone;
const canonical={commit:BASE,sources:Object.fromEntries(Object.keys(CANONICAL_PINS).map(name=>{const source=fs.readFileSync(path.resolve(__dirname,'../..',name),'utf8');return[name,{source,sha256:hash(source)}];}))};
const source=canonical.sources['website/scripts/entity-table-feed.cjs'].source;
const readNode=acorn.parse(source,{ecmaVersion:2020}).body.find(node=>node.type==='FunctionDeclaration'&&node.id.name==='read');
const resultNode=readNode.body.body.find(node=>node.type==='VariableDeclaration'&&node.declarations[0].id.name==='result');
const branch=resultNode.declarations[0].init.consequent;
const oldRead=`function read(envelope,{publicFlightDetails=false}={}){
 assert.ok(Object.keys(envelope).every(key=>['registryRoute'].includes(key)));
 const result=${source.slice(branch.start,branch.end)};
 const source={tripSource:{trips:{[envelope.trip]:result.source}}};
 return {result,source};
}`;
const physical=`function compile(packet){
 const tables=authorityTables(packet);
 return {source:packet.source,tables,legacyRowsRead:false};
}`;
const closure=['./itinerary-diff.cjs','./workbook-normalized-reader.cjs','./workbook-table-assembly.cjs','./workbook-contract.cjs','./import-website-data.cjs','./export-policy.cjs','./privacy-check.cjs','./workbook-structure-validation.cjs','./website-schema.cjs'];
function fixture(role='feed',bundles=role==='feed'?['TableFeed']:['EntityTimeSchedule','EntityStructural']){
 const maps=bundles.map(name=>`var ${name}=(function(){const modules={
 './entity-sheet-source.cjs':function(module,exports,require){const assert=require('node:assert/strict');function authorityTables(packet){return packet.tables;}${physical}\nmodule.exports={compile,authorityTables};},
 './entity-table-feed.cjs':function(module,exports,require){const assert=require('node:assert/strict');const reader={compile:()=>({})};${oldRead}\nmodule.exports={read};},
 ${closure.map(name=>JSON.stringify(name)+':function(module,exports,require){module.exports={};}').join(',')}
 };const cache={};function require(name){if(name==='node:assert/strict')return ASSERT;if(!cache[name]){const module={exports:{}};cache[name]=module;modules[name](module,module.exports,require);}return cache[name].exports;}return {modules,require};})();`).join('\n');
 const prefix=role==='feed'?'table':'entityTable';const code=maps+`\nfunction ${prefix}Read_(trip){physicalRead();return ${prefix}ReadConfig_(trip,{workbook:'synthetic-workbook'});}
 function ${prefix}ReadConfig_(trip,config){const authority=null;const tabs=physicalRead();return {trip,tabs};}
 ${role==='feed'?'':"function editorImmediateGuard_(book){const props=editorScheduleAccess_(book.trip);if(!editorImmediateEnabled_(props,book.trip))throw Error('existing guard');existingProtection();}"}
 function doGet(){return 'unchanged-rpc';}\n// Exact custom CN source patch is retained here.\n`;
 const packet={scriptId:'synthetic-project',files:[{name:'appsscript',type:'JSON',source:JSON.stringify({runtimeVersion:'V8',oauthScopes:['https://www.googleapis.com/auth/spreadsheets.readonly','https://www.googleapis.com/auth/script.external_request'],webapp:role==='owner'?{access:'ANYONE',executeAs:'USER_ACCESSING'}:{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'}})},{name:'Code',type:'SERVER_JS',source:code},{name:'Custom',type:'SERVER_JS',source:'// exact custom\n'},{name:'Editor',type:'HTML',source:'<p>Exact editor</p>\n'}]};
 return repin({role,deployedPacket:packet,canonical:clone(canonical)});
}
function repin(input){input.deployedPacketSha256=hash(JSON.stringify(input.deployedPacket));input.spanPins=inspectTargets(input.deployedPacket,input.role);return input;}
function codeOf(packet){return packet.files.find(file=>file.name==='Code').source;}
function edit(input,fn){const file=input.deployedPacket.files.find(file=>file.name==='Code');file.source=fn(file.source);return repin(input);}
let passed=0;function test(name,fn){fn();passed++;console.log('PASS '+name);}
test('fixed booking composition preserves manifests, identity, custom files and caller data',()=>{
 const input=fixture(),before=clone(input),result=prepareUpgrade(input);assert(result.candidate);assert.deepEqual(input,before);
 assert.equal(result.proof.manifestExact,true);assert.equal(result.proof.remoteOperations,0);assert.equal(result.proof.activationReady,false);assert.equal(result.proof.portableStoredAssetsSupported,false);
 for(const file of result.candidate.files)if(file.name!=='Code')assert.deepEqual(file,before.deployedPacket.files.find(old=>old.name===file.name));
 assert(codeOf(result.candidate).includes('// Exact custom CN source patch is retained here.'));
});
test('original physical function body is exact after rename in every reachable map',()=>{
 const result=prepareUpgrade(fixture('owner',['EntityTimeSchedule','EntityStructural','NewTripWorkbook']));assert(result.candidate);assert.equal(result.proof.compilerBundles.length,3);
 assert.equal(codeOf(result.candidate).split(physical.replace('function compile(','function compilePhysical(')).length-1,3);
 const context=vm.createContext({ASSERT:assert});vm.runInContext(codeOf(result.candidate),context);
 for(const name of result.proof.compilerBundles){const module=context[name].require('./entity-sheet-source.cjs');const packet={tables:{retained:true},source:{retained:true}};assert.deepEqual(module.compile(packet),module.compilePhysical(packet));assert.throws(()=>module.compile(packet,{storedAssetPaths:[]}),/Portable booking reader/);}
});
test('native China is rejected before scheduling or physical reads and no typed fetch occurs',()=>{
 const result=prepareUpgrade(fixture()),props={TABLE_BOOKING_AUTHORITY:JSON.stringify({v:1,trips:{japan:'d1',china:'native',penang7:'d1'}})};let physical=0,fetches=0;
 const context=vm.createContext({ASSERT:assert,physicalRead:()=>{physical++;return {};},PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},UrlFetchApp:{fetch:()=>{fetches++;throw Error('unexpected');}}});vm.runInContext(codeOf(result.candidate),context);
 assert.throws(()=>context.tableRead_('china'),/table_booking_native/);assert.throws(()=>context.tableReadConfig_('china',{}),/table_booking_native/);assert.equal(physical,0);assert.equal(fetches,0);
 props.TABLE_BOOKING_AUTHORITY=JSON.stringify({v:1,trips:{china:'d1'}});assert.throws(()=>context.tableRead_('japan'),/table_booking_config/);assert.equal(physical,0);
 props.TABLE_BOOKING_AUTHORITY='d1';assert.throws(()=>context.tableRead_('china'),/table_booking_config/);assert.equal(fetches,0);
});
test('selected scheduling remains fenced without globally blocking unselected trips',()=>{
 const result=prepareUpgrade(fixture('family')),props={TABLE_BOOKING_AUTHORITY:JSON.stringify({v:1,trips:{china:'native'}})};let protectedCount=0;
 const context=vm.createContext({ASSERT:assert,PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},editorScheduleAccess_:()=>({getProperty:key=>props[key]??null}),editorImmediateEnabled_:()=>true,existingProtection:()=>protectedCount++});vm.runInContext(codeOf(result.candidate),context);
 context.editorImmediateGuard_({trip:'japan'});assert.equal(protectedCount,1);assert.throws(()=>context.editorImmediateGuard_({trip:'china'}),/dependency and Undo/);assert.equal(protectedCount,1);
 props.TABLE_BOOKING_AUTHORITY=JSON.stringify({v:1,trips:{japan:'d1'}});assert.throws(()=>context.editorImmediateGuard_({trip:'japan'}),/dependency and Undo/);
});
test('paired typed reads retain fixed transport and changed final head fails before an envelope returns',()=>{
 const result=prepareUpgrade(fixture()),props={TABLE_BOOKING_AUTHORITY:JSON.stringify({v:1,trips:{japan:'d1',china:'native'}}),TABLE_BOOKING_SOURCE_READ_TOKEN:'1'.repeat(64)};let reads=0,http=0,drift=false;
 const context=vm.createContext({ASSERT:assert,physicalRead:()=>{reads++;return {retained:true};},PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},UrlFetchApp:{fetch:(url,options)=>{http++;assert.equal(url,'https://go.emilie-travel.workers.dev/api/internal/bookings/trips/japan/source');assert.equal(options.followRedirects,false);assert.equal(options.headers.Authorization,'Bearer '+'1'.repeat(64));const body=JSON.stringify({trip:'japan',sourceBinding:{workbook:'synthetic-workbook'},revision:drift&&http%2===0?2:1});return {getResponseCode:()=>200,getContentText:()=>body,getBlob:()=>({getBytes:()=>Buffer.from(body)})};}}});vm.runInContext(codeOf(result.candidate),context);
 context.TableFeed.digest=value=>hash(JSON.stringify(value));context.TableFeed.bookingVerify=()=>true;
 const envelope=context.tableReadConfig_('japan',{workbook:'synthetic-workbook'});assert.equal(envelope.bookingAuthority.revision,1);assert.equal(reads,1);assert.equal(http,2);
 drift=true;assert.throws(()=>context.tableReadConfig_('japan',{workbook:'synthetic-workbook'}),/table_booking_stale/);assert.equal(http,4);
 delete props.TABLE_BOOKING_SOURCE_READ_TOKEN;const before=reads;assert.throws(()=>context.tableReadConfig_('japan',{workbook:'synthetic-workbook'}),/table_booking_config/);assert.equal(reads,before);
 props.TABLE_BOOKING_AUTHORITY='sheets';const inactive=context.tableReadConfig_('japan',{workbook:'synthetic-workbook'});assert.equal(inactive.bookingAuthority,undefined);assert.equal(http,4);
});
test('stale full packet, AST spans and changed canonical sources are rejected',()=>{
 const stale=fixture();stale.deployedPacketSha256='0'.repeat(64);assert.throws(()=>prepareUpgrade(stale),/packet hash/);
 const spans=fixture();spans.spanPins[Object.keys(spans.spanPins)[0]]='0'.repeat(64);assert.throws(()=>prepareUpgrade(spans),/AST span pins/);
 const changed=fixture(),file=changed.canonical.sources['website/table-feed/BookingAuthority.gs'];file.source+='\n';file.sha256=hash(file.source);assert.throws(()=>prepareUpgrade(changed),/Canonical source pin/);
 const commit=fixture();commit.canonical.commit='unknown';assert.throws(()=>prepareUpgrade(commit),/canonical commit/);
 const extra=fixture();extra.canonical.sources['new.gs']={source:'',sha256:hash('')};assert.throws(()=>prepareUpgrade(extra),/canonical closure/);
});
test('incomplete selected compiler dependency closure yields no adoptable candidate',()=>{
 const input=edit(fixture(),source=>source.replace("\"./privacy-check.cjs\":function(module,exports,require){module.exports={};}","\"./unrelated.cjs\":function(module,exports,require){module.exports={};}"));const result=prepareUpgrade(input);assert.equal(result.candidate,null);assert.equal(result.state,'BLOCKED_INCOMPLETE_READER_CLOSURE');assert(result.proof.compilerClosureBlocked.some(value=>value.includes('privacy-check')));
});
test('validation-only module exports only validator and never imports extractor or transport',()=>{
 const result=prepareUpgrade(fixture()),context=vm.createContext({ASSERT:assert});vm.runInContext(codeOf(result.candidate),context);const factory=context.TableFeed.modules['./managed-catalog-source.cjs'];const text=String(factory);assert(!/managed-content|extractManaged|node:https|UrlFetchApp|fetch\(/.test(text));const module={exports:{}};factory(module,module.exports,name=>name==='node:assert/strict'?assert:{});assert.deepEqual(Object.keys(module.exports),['validatePublicRuntime']);assert.throws(()=>module.exports.validatePublicRuntime({},{}));
 assert(codeOf(result.candidate).includes('bookingVerify:value=>require(\'./booking-source-authority.cjs\').verify(value)'));
});
test('already upgraded packets, incorrect identity/scopes and unknown compiler maps fail closed',()=>{
 const once=prepareUpgrade(fixture());const twice=fixture();twice.deployedPacket=once.candidate;repin(twice);assert.throws(()=>prepareUpgrade(twice),/already present/);
 const identity=fixture();const file=identity.deployedPacket.files[0],manifest=JSON.parse(file.source);manifest.webapp.executeAs='USER_ACCESSING';file.source=JSON.stringify(manifest);repin(identity);assert.throws(()=>prepareUpgrade(identity),/identity/);
 const scope=fixture();const m=JSON.parse(scope.deployedPacket.files[0].source);m.oauthScopes.pop();scope.deployedPacket.files[0].source=JSON.stringify(m);repin(scope);assert.throws(()=>prepareUpgrade(scope),/scope required/);
 const unknown=fixture();assert.throws(()=>edit(unknown,source=>source.replace('var TableFeed=','var UnknownBundle=')),/Unknown reachable/);
});
test('caller cannot replace the existing physical branch or remove Registry composition',()=>{
 const branch=edit(fixture(),source=>source.replace('const result=reader.compile(manifest,tables','const result=another.compile(manifest,tables'));assert.throws(()=>prepareUpgrade(branch),/physical feed branch changed/);
 const registry=edit(fixture(),source=>source.replace('const tables=authorityTables(packet);','const tables=packet.tables;'));assert.throws(()=>prepareUpgrade(registry),/Registry physical composition/);
});
console.log(JSON.stringify({suite:'prepare-booking-reader-upgrade',passed,remoteOperations:0}));
