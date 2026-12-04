const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {project,validateCatalog}=require('../scripts/site-catalog.cjs'),registry=require('../scripts/registry-trips.cjs');
const registryId='registry_synthetic_1234567890',checkedAt='2026-12-04T00:00:00.000Z';
const trip=(key,type='trip')=>[key.toUpperCase(),key+' trip','示例行程','','','Unknown','Sheet linked','workbook_synthetic_'+key+'1234567890','',key,'','Asia/Singapore','',type];
const rows=[registry.headers,trip('first'),trip('draft','draft'),trip('unregistered'),trip('demo'),trip('second'),['OLD','Older trip','过去行程','','','Past','Planner only','','older-trip.pdf','older','','','2020-01','archive']];
const configs=Object.fromEntries(['first','draft','demo','second'].map(key=>[key,{registry:registryId,workbook:'workbook_synthetic_'+key+'1234567890',sourceFormat:'normalized-entity-tables-v1',privateSecret:'DO_NOT_EXPORT'}]));
const files=Object.fromEntries(Object.keys(configs).map(key=>[key,'private_state_'+key+'1234567890']));
const input={rows,configs,files,registryId,checkedAt};
const result=project(input);
assert.deepEqual(result.registry.map(r=>[r.key,r.href]),[['first','/'],['second','/second/']]);
assert.deepEqual(Object.keys(result).sort(),['checkedAt','ok','pastTrips','registry','v']);
assert.deepEqual(Object.keys(result.registry[0]).sort(),['code','flag','href','key','name','nameZh','timezone']);
assert.equal(result.pastTrips[0].filename,'older-trip.pdf');
const serialized=JSON.stringify(result);
for(const privateValue of ['DO_NOT_EXPORT','workbook_synthetic','private_state','registry_synthetic','unregistered','demo','draft','sourceFormat'])assert.ok(!serialized.includes(privateValue),privateValue+' leaked');
for(const mutate of [
 x=>x.rows.push(x.rows[1]),
 x=>x.rows[2][9]='first',
 x=>x.rows[1][9]='../first',
 x=>delete x.files.first,
 x=>delete x.configs.first,
 x=>x.configs.first.workbook='different_workbook_1234567890',
 x=>x.configs.first.registry='different_registry_1234567890',
 x=>x.files.first='../state.json',
 x=>x.rows.at(-1)[8]='../secret.pdf',
 x=>x.rows.at(-1)[8]='%2e%2e%2fsecret.pdf',
 x=>x.rows.at(-1)[8]='https://example.com/secret.pdf',
 x=>x.rows.at(-1)[8]='folder\\secret.pdf',
 x=>x.checkedAt='invalid',
]){const invalid=structuredClone(input);mutate(invalid);assert.throws(()=>project(invalid));}
const noActive=structuredClone(input);noActive.configs={};noActive.files={};assert.throws(()=>project(noActive));
for(const mutate of [
 x=>x.registry[0].spreadsheet='private-workbook-id',
 x=>x.registry[0].href='https://example.com/',
 x=>x.registry[1].href='/',
 x=>x.registry[1].key=x.registry[0].key,
 x=>x.registry[1].code=x.registry[0].code,
 x=>x.pastTrips[0].filename='../private.pdf',
 x=>x.pastTrips[0].month='2020-13',
 x=>x.privateUsers=[],
 x=>x.checkedAt='2026-12-04',
]){const invalid=structuredClone(result);mutate(invalid);assert.throws(()=>validateCatalog(invalid));}
assert.equal(validateCatalog(result),result);
const draftEntry={key:'draft',code:'DRAFT',name:'draft trip',nameZh:'示例行程',flag:'',timezone:'Asia/Singapore',href:'/draft/'};
const withDrafts={...structuredClone(result),drafts:[draftEntry]};
assert.equal(validateCatalog(withDrafts),withDrafts);
for(const mutate of [
 x=>{x.drafts[0].key='first';x.drafts[0].href='/first/';},
 x=>x.drafts[0].code=x.registry[0].code,
 x=>x.drafts[0].href='/',
 x=>x.drafts[0].href='/../draft/',
 x=>{x.drafts[0].key='demo';x.drafts[0].href='/demo/';},
 x=>x.drafts[0].spreadsheet='private-workbook',
 x=>x.drafts.push({...x.drafts[0]}),
 x=>{x.drafts[0].key=x.pastTrips[0].key;x.drafts[0].href='/'+x.drafts[0].key+'/';},
 x=>x.drafts=null,
]){const invalid=structuredClone(withDrafts);mutate(invalid);assert.throws(()=>validateCatalog(invalid));}
const draftInput=structuredClone(input);draftInput.rows[0]=require('../scripts/registry-sheet.cjs').headers;draftInput.rows=draftInput.rows.map((row,index)=>index?[...row,'','']:row);draftInput.rows[2][3]='2099-01-01';draftInput.rows[2][4]='2099-01-05';draftInput.rows[2][14]='2098-12-31T16:00:00Z';draftInput.rows[2][15]='2099-01-05T16:00:00Z';
const opted=project({...draftInput,publicDrafts:['draft']});
assert.deepEqual(opted.drafts,[draftEntry]);assert.deepEqual(opted.registry,result.registry);
assert.ok(!Object.hasOwn(project(input),'drafts'),'Default discovery remains unchanged');
assert.throws(()=>project({...input,publicDrafts:['unregistered']}));
assert.throws(()=>project({...input,publicDrafts:['demo']}));
assert.throws(()=>project({...input,publicDrafts:['missing']}));
// Exercise the actual Apps Script helper: no write API or user/source reads exist
// in this VM. Any attempted write or extra table read fails the check.
const reads=[],validated=[];
const context={PropertiesService:{getScriptProperties:()=>({getProperty:key=>({TABLE_TRIPS:JSON.stringify(configs),TABLE_FEED_FILES:JSON.stringify(files),TABLE_REGISTRY_ID:registryId})[key]??null})},TableFeed:{siteCatalog:project},tableBatch_:(id,names)=>{reads.push([id,...names]);assert.deepEqual(Array.from(names),['Trips']);return {Trips:rows};},tableConfig_:key=>{validated.push(key);return configs[key];}};
vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../table-feed/SiteCatalog.gs'),'utf8'),context);
const reply=context.tableSiteCatalog_();assert.deepEqual(reply.registry,result.registry);assert.deepEqual(reads,[[registryId,'Trips']]);assert.deepEqual(validated,['first','draft','second']);
// Compile and execute the shipped validator with the Apps Script compatibility
// runtime; Node-only success must not hide missing bundle exports/dependencies.
const bundled={};vm.createContext(bundled);vm.runInContext(require('../scripts/apps-script-bundle.cjs').bundle('entity-table-feed','TableFeed',{discover:true}),bundled);
assert.deepEqual(JSON.parse(JSON.stringify(bundled.TableFeed.siteCatalog(input))),result);
assert.deepEqual(JSON.parse(JSON.stringify(bundled.TableFeed.siteCatalog({...draftInput,publicDrafts:['draft']}))),opted);
console.log('Public site catalog: registered-only canonical trips, drafts/demo excluded, stable routes, archive path rejection, private metadata exclusion and actual read-only Apps Script helper passed.');
// Actual generated validator + Google adapters + dispatcher, with read-only
// synthetic Google boundaries. Catalog requests never touch state or locks.
const crypto=require('node:crypto'),{digest}=require('../scripts/itinerary-diff.cjs');
const fullConfigs=Object.fromEntries(Object.entries(configs).map(([key,value])=>[key,{sourceFormat:value.sourceFormat,registry:value.registry,workbook:value.workbook,manifestDigest:'1'.repeat(64),manifestSheet:'Source layout',tablePrefix:'',finance:null}]));
const props={TABLE_TRIPS:JSON.stringify(fullConfigs),TABLE_FEED_FILES:JSON.stringify(files),TABLE_REGISTRY_ID:registryId,TABLE_PUBLIC_FLIGHT_DETAILS:'true'};
let stateReads=0,locks=0,stateWrites=0;const sheetReads=[];
const publicTrip=require('../scripts/export-policy.cjs').projectExport({trips:{first:require('../scripts/import-website-data.cjs').importTrip(require('./fixtures/site.cjs').snapshot().example,'first')}}).trips.first;
const source={version:'normalized-entity-tables-v1',tripSource:{trips:{first:publicTrip}}},stamp=new Date().toISOString();
const stored={v:1,trip:'first',source,sourceRevision:digest(source),data:publicTrip,revision:digest(publicTrip),checkedAt:stamp,changedAt:stamp,publicFlightDetails:true};
Object.assign(bundled,{Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,text)=>[...crypto.createHash('sha256').update(text).digest()]},PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},Sheets:{Spreadsheets:{Values:{batchGet:(id,{ranges})=>{assert.equal(id,registryId);assert.deepEqual(Array.from(ranges),["'Trips'"]);sheetReads.push(id);return {valueRanges:[{values:rows}]};}}}},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(){return this;}})},LockService:{getScriptLock:()=>{locks++;return {tryLock:()=>true,releaseLock(){}};}},DriveApp:{Access:{PRIVATE:'private'},getFileById:id=>{assert.equal(id,files.first);stateReads++;return {getSharingAccess:()=> 'private',getBlob:()=>({getDataAsString:()=>JSON.stringify(stored)}),setContent:()=>{stateWrites++;throw Error('Cached request must not write');}};}}});
for(const file of ['EntitySources.gs','SiteCatalog.gs','Code.gs'])vm.runInContext(fs.readFileSync(require.resolve('../table-feed/'+file),'utf8'),bundled);
const dispatch=event=>JSON.parse(bundled.doGet(event).text);
const catalogEvent={parameter:{v:'1',catalog:'1'},parameters:{v:['1'],catalog:['1']}};
const actual=dispatch(catalogEvent);assert.deepEqual(actual.registry,result.registry);assert.equal(stateReads,0);assert.equal(locks,0);assert.equal(sheetReads.length,1);
for(const event of [
 {parameter:{v:'2',catalog:'1'}},
 {parameter:{v:'1',catalog:'2'}},
 {parameter:{v:'1',catalog:'1',trip:'first'}},
 {parameter:{v:'1',catalog:'1',token:'secret'}},
 {parameter:{v:'1',catalog:'1'},parameters:{v:['1'],catalog:['1','1']}},
 {parameter:{v:'1',catalog:'1'},parameters:{v:['1','2'],catalog:['1']}},
 {parameter:{v:'1',catalog:'1'},parameters:{v:['1'],catalog:['1'],extra:['1']}},
 {parameter:{v:'1',catalog:'1'},parameters:{v:['1'],catalog:['2']}},
])assert.deepEqual(dispatch(event),{v:1,ok:false,error:'invalid_request'});
assert.equal(sheetReads.length,1,'Rejected catalog requests must not read Sheets');
assert.equal(stateReads,0);assert.equal(locks,0);assert.equal(stateWrites,0);
const tripReply=dispatch({parameter:{v:'1',trip:'first'}});
assert.equal(tripReply.ok,true);assert.equal(tripReply.revision,stored.revision);assert.deepEqual(tripReply.data,JSON.parse(JSON.stringify(publicTrip)));assert.equal(stateReads,1);assert.equal(locks,1);assert.equal(stateWrites,0);
const unchanged=dispatch({parameter:{v:'1',trip:'first',revision:stored.revision}});assert.equal(unchanged.unchanged,true);assert.equal(unchanged.data,undefined);assert.equal(stateWrites,0);assert.equal(sheetReads.length,1);
console.log('Generated catalog HTTP dispatch: v1 only, exact singleton parameters, invalid requests without reads/writes, and unchanged legacy cached-trip response passed.');
