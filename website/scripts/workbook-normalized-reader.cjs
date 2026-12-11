// Standalone entity-table reader. The source layout holds schema/positions and
// immutable reference anchors only. No legacy rows or cached trip content are
// accepted by compile(); all mutable values arrive through current tables,
// the original evaluated finance query and the shared Registry directory.
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {digest}=require('./itinerary-diff.cjs');
const {inventory}=require('./workbook-contract.cjs');
const {importTrip,validateStoredAssetPaths,assertStoredAssetPath}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {applyPatches}=require('./workbook-table-assembly.cjs');
const profile=require('./registry-users.cjs');
const mediaHeaders=['Asset ID','URL','Alt','替代文字','Credit','Source URL'];
const defaultFamilies=()=>({plan:require('./workbook-plan.cjs'),flights:require('./workbook-flights.cjs'),stays:require('./workbook-stays.cjs'),quizzes:require('./workbook-quizzes.cjs'),reading:require('./workbook-reading.cjs'),journeys:require('./workbook-journeys.cjs'),guides:require('./workbook-guides.cjs'),cards:require('./workbook-cards.cjs'),context:require('./workbook-context.cjs'),bookingRecords:require('./workbook-booking-records.cjs'),foodPool:require('./workbook-food-pool.cjs')});
const exact=(value,keys,label)=>assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&isDeepStrictEqual(Object.keys(value).sort(),keys.slice().sort()),'Unexpected '+label);
const sentinel=id=>({'$unresolvedSourceLeaf':id});
function shape(value,state){
 if(value===null)return null;
 if(Array.isArray(value))return value.map(v=>shape(v,state));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>{assert.ok(!['__proto__','constructor','prototype'].includes(k),'Unsafe layout key');return [k,shape(v,state)];}));
 return sentinel(++state.leaves);
}
function prepare(rows,trip,stages,{families=defaultFamilies(),storedAssetPaths}={}){
 inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});assert.ok(stages&&typeof stages==='object','Missing normalized families');
 // Optional families never add empty mandatory tables to existing manifests.
 stages=Object.fromEntries(Object.entries(stages).filter(([name,stage])=>{if(stage!==undefined)return true;assert.ok(name==='foodPool'&&families[name],'Missing normalized family stage');return false;}));
 const state={leaves:0},layout=rows.map((row,r)=>r===0?row.slice():row.map((v,c)=>c===11?v:c===12&&row[11]?JSON.stringify(shape(JSON.parse(v),state)):v===''||v===null?v:sentinel(++state.leaves)));
 const structures={};for(const [name,stage]of Object.entries(stages)){
  assert.ok(families[name]&&typeof families[name].structure==='function','Missing family structural encoder: '+name);
  assert.equal(stage.trip,trip,'Wrong family trip');assert.equal(stage.sourceRevision,digest(rows),'Family source changed');structures[name]=families[name].structure(stage);if(!structures[name].tables)structures[name].tables=Object.fromEntries(Object.entries(families[name].headers).map(([title,header])=>[title,[header.slice()]]));
 }
 const tables={};for(const stage of Object.values(stages))for(const [name,table]of Object.entries(stage.tables)){assert.ok(!Object.hasOwn(tables,name),'Competing normalized table owner');tables[name]=structuredClone(table);}
 tables.Media=[mediaHeaders.slice()];const media={};
 for(const [r,row]of rows.entries())if(r&&row[24]){
  const id=row[24];assert.ok(!Object.hasOwn(media,id),'Duplicate media identity');
  media[id]={row:r,columns:[24,25,26,27,30,31].map((c,i)=>({column:c,field:i,type:typeof row[c],present:row[c]!==undefined&&row[c]!==''}))};tables.Media.push([id,row[25]??'',row[26]??'',row[27]??'',row[30]??'',row[31]??'']);
 }
 const overview=rows.findIndex((r,i)=>i&&r[11]==='overview'),overviewValue=overview>0?JSON.parse(rows[overview][12]):{};
 const members=overviewValue.participants??[];tables.Participants=[profile.headers.Participants.slice(),...members.map((p,i)=>[p.id,i+1,'unconfirmed'])];
 const finances=rows.findIndex((r,i)=>i&&r[11]==='finances');
 const manifest={version:1,format:'normalized-entity-tables',trip,sourceRevision:digest(rows),layout,families:structures,media,participants:overviewValue.participants===undefined?null:{row:overview,ids:members.map(p=>p.id)},finance:finances<0?null:{row:finances,section:'finances',sourceTab:'Website Data',sourceCell:'M'+(finances+1)},leafCount:state.leaves};
 return {manifest,tables};
}
function unresolved(value){if(value&&typeof value==='object'){if(Object.hasOwn(value,'$unresolvedSourceLeaf'))return true;return Object.values(value).some(unresolved);}return false;}
function hydrate(structure,tables){const stage=structuredClone(structure);stage.tables={};for(const name of Object.keys(structure.tables)){assert.ok(Object.hasOwn(tables,name),'Missing normalized table: '+name);stage.tables[name]=structuredClone(tables[name]);}return stage;}
function validateManifest(manifest){
 exact(manifest,['version','format','trip','sourceRevision','layout','families','media','participants','finance','leafCount',...(Object.hasOwn(manifest,'physical')?['physical']:[])],'normalized source manifest');assert.equal(manifest.version,1);assert.equal(manifest.format,'normalized-entity-tables');assert.match(manifest.trip,/^[a-z][a-z0-9-]{0,79}$/);assert.match(manifest.sourceRevision,/^[a-f0-9]{64}$/);
 if(Object.hasOwn(manifest,'physical')){const compact=require('./workbook-compact.cjs');compact.validate(manifest.physical,Object.keys(compact.headers(manifest)));}
 assert.ok(Array.isArray(manifest.layout)&&manifest.layout.length>1&&manifest.layout.length<=10000,'Invalid normalized layout');assert.ok(manifest.layout.every(row=>Array.isArray(row)&&row.length<=32),'Invalid normalized layout rows');assert.ok(Number.isSafeInteger(manifest.leafCount)&&manifest.leafCount>=0,'Invalid source leaf count');
 const sections=new Set(),sentinels=new Set();
 const marker=value=>{exact(value,['$unresolvedSourceLeaf'],'source leaf marker');const id=value.$unresolvedSourceLeaf;assert.ok(Number.isSafeInteger(id)&&id>0&&id<=manifest.leafCount&&!sentinels.has(id),'Invalid/duplicate source leaf marker');sentinels.add(id);};
 const configShape=value=>{
  if(value===null)return;
  assert.ok(value&&typeof value==='object','Mutable content is forbidden in source layout');
  if(Array.isArray(value)){value.forEach(configShape);return;}
  if(Object.hasOwn(value,'$unresolvedSourceLeaf')){marker(value);return;}
  for(const[key,child]of Object.entries(value)){assert.ok(!['__proto__','constructor','prototype'].includes(key),'Unsafe layout key');configShape(child);}
 };
 assert.ok(manifest.layout[0].every(value=>typeof value==='string'),'Invalid source header layout');
 for(const row of manifest.layout.slice(1)){
  if(row[11]){assert.ok(typeof row[11]==='string'&&!sections.has(row[11]),'Duplicate source section layout');sections.add(row[11]);assert.equal(typeof row[12],'string','Invalid configuration layout');configShape(JSON.parse(row[12]));}
  for(const[c,value]of row.entries()){
   if(c===11||c===12&&row[11]||value===''||value===null||value===undefined)continue;
   marker(value);
  }
 }
 assert.equal(sentinels.size,manifest.leafCount,'Missing source leaf markers');
}

function validatePublic(data,{includePublicFlightDetails=true}={}){
 checkPrivacy(data,{includePublicFlightDetails});
 const mailbox=new Set(['mail.google.com','gmail.com','googlemail.com','inbox.google.com']);
 const visit=value=>{if(typeof value==='string'&&/^https?:\/\//i.test(value)){let url;try{url=new URL(value);}catch{}assert.ok(!url||!mailbox.has(url.hostname.toLowerCase()),'Mailbox links are forbidden in public normalized output');}else if(value&&typeof value==='object')Object.values(value).forEach(visit);};visit(data);return data;
}
// The physical reference table remains a source archive after D1 takes over.
// Validate its reviewed identities without requiring former members to appear
// in the current trip's D1 profile projection.
function validateParticipantArchive(manifest,members){
 assert.ok(manifest.participants,'D1 roster requires a reviewed participant binding');
 assert.ok(Array.isArray(members)&&members.length<=5001&&isDeepStrictEqual(members[0],profile.headers.Participants),'Unexpected physical participant columns');const ids=new Set(),orders=new Set();
 for(const row of members.slice(1)){
  assert.ok(Array.isArray(row)&&row.length<=3,'Invalid physical participant row');const [id,raw,status]=row,n=typeof raw==='string'&&/^[1-9]\d*$/.test(raw)?Number(raw):raw;
  assert.ok(typeof id==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(id)&&!ids.has(id),'Unknown/duplicate physical participant');ids.add(id);
  assert.ok(Number.isSafeInteger(n)&&n>0&&!orders.has(n),'Invalid physical participant order');orders.add(n);assert.ok(['planned','attended','unconfirmed'].includes(status),'Invalid physical participation state');
 }
 assert.ok(isDeepStrictEqual([...ids].sort(),manifest.participants.ids.slice().sort()),'Physical participant membership differs from reviewed layout');return members;
}
function compile(manifest,tables,{families=defaultFamilies(),sharedProfiles,linkedFinance,registryAuthority,storedAssetPaths}={}){
 validateStoredAssetPaths(storedAssetPaths);
 validateManifest(manifest);const wanted=new Set(['Media','Participants']),patches=[],owners=[];
 const validValue=value=>value===null||['string','boolean'].includes(typeof value)||typeof value==='number'&&Number.isFinite(value)||Array.isArray(value)&&value.every(validValue)||value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(value).every(([k,v])=>!['__proto__','constructor','prototype'].includes(k)&&validValue(v));
 const add=patch=>{
  assert.ok(patch&&Object.hasOwn(patch,'value')&&validValue(patch.value),'Invalid normalized source patch value');
  let row=patch.row;if(row===undefined&&patch.section)row=manifest.layout.findIndex((r,i)=>i&&r[11]===patch.section);
  const path=Object.hasOwn(patch,'column')?['grid',row,patch.column]:['config',row,...patch.path.map(String)];
  assert.ok(!owners.some(o=>o.slice(0,Math.min(o.length,path.length)).every((k,i)=>k===path[i])),'Conflicting normalized source ownership');owners.push(path);patches.push({...patch,...(patch.section?{row}:{} )});
 };
 for(const [name,structure]of Object.entries(manifest.families)){
  const module=families[name];assert.ok(module,'Unknown normalized family: '+name);require('./workbook-structure-validation.cjs').validate(name,structure,module);assert.equal(structure.trip,manifest.trip,'Wrong family trip');assert.equal(structure.sourceRevision,manifest.sourceRevision,'Wrong family source revision');
  for(const table of Object.keys(structure.tables??{})){assert.ok(!wanted.has(table),'Competing normalized table owner');wanted.add(table);}
  const stage=hydrate(structure,tables);
  let decoded;if(module.patches)decoded=module.patches(stage);else if(module.decodeTables)decoded=module.decodeTables(stage,structure);else if(module.decode)decoded=module.decode(stage);else throw Error('Missing normalized decoder: '+name);
  assert.ok(Array.isArray(decoded),'Normalized decoder must return explicit patches');for(const patch of decoded)add(patch);
 }
 assert.ok(isDeepStrictEqual(Object.keys(tables).sort(),[...wanted].sort()),'Missing or unexpected normalized tables');
 const media=tables.Media;assert.ok(Array.isArray(media)&&isDeepStrictEqual(media[0],mediaHeaders),'Unexpected media columns');const seen=new Set();
 for(const row of media.slice(1)){
  assert.ok(Array.isArray(row)&&row.length<=6&&row.every(v=>typeof v==='string'),'Invalid media cells');const id=row[0],b=manifest.media[id];assert.ok(b&&!seen.has(id),'Unexpected or duplicate media identity');seen.add(id);
  for(const cell of b.columns)if(cell.present)add({row:b.row,column:cell.column,value:row[cell.field]??''});else assert.equal(row[cell.field]??'','','New media fields need explicit source bindings');
 }
 assert.ok(isDeepStrictEqual([...seen].sort(),Object.keys(manifest.media).sort()),'Missing media identity');
 let sharedAssets=new Map();
 if(manifest.participants){
  let authority;if(registryAuthority!==undefined){authority=require('./registry-source-client.cjs').validateTripPacket(registryAuthority,{trip:manifest.trip});assert.deepEqual(sharedProfiles,authority.sharedProfiles,'D1 profiles differ from source authority');validateParticipantArchive(manifest,tables.Participants);}
  assert.ok(sharedProfiles,'Missing shared Registry profiles');const directory=profile.directory(sharedProfiles),members=authority?authority.participants:tables.Participants;
  assert.ok(Array.isArray(members)&&isDeepStrictEqual(members[0],profile.headers.Participants),'Unexpected participant columns');const users=new Set(),order=new Set(),selected=[];
  for(const row of members.slice(1)){
   assert.ok(Array.isArray(row)&&row.length<=3,'Invalid participant row');const id=row[0],n=typeof row[1]==='string'&&/^[1-9]\d*$/.test(row[1])?Number(row[1]):row[1];assert.ok(directory.users.has(id)&&!users.has(id),'Unknown/duplicate Registry participant');users.add(id);assert.ok(Number.isSafeInteger(n)&&n>0&&!order.has(n),'Invalid participant order');order.add(n);assert.ok(['planned','attended','unconfirmed'].includes(row[2]),'Invalid participation state');const user=directory.users.get(id);selected.push({order:n,person:{id,name:user.slice(1,3),...(user[3]?{image:user[3]}:{})}});if(user[3])sharedAssets.set(user[3],directory.media.get(user[3]));
  }
  if(!authority)assert.ok(isDeepStrictEqual([...users].sort(),manifest.participants.ids.slice().sort()),'Participant membership changes need coordinated source layout');
  add({row:manifest.participants.row,path:['participants'],value:selected.sort((a,b)=>a.order-b.order).map(p=>p.person)});
 }else{assert.equal(registryAuthority,undefined,'D1 roster requires a reviewed participant binding');assert.equal(tables.Participants.length,1,'Unexpected trip members');}
 if(manifest.finance){assert.ok(linkedFinance&&typeof linkedFinance==='object'&&!Array.isArray(linkedFinance),'Missing evaluated original finance query');add({row:manifest.finance.row,path:[],value:linkedFinance});}
 else assert.equal(linkedFinance,undefined,'Unexpected finance input');
 const rows=applyPatches(manifest.layout,patches);
 for(const[id,asset]of sharedAssets)if(!Object.hasOwn(manifest.media,id))rows.push([...Array(24).fill(''),id,asset[1],asset[2],asset[3],'','',asset[4],asset[5]]);
 for(const [r,row]of rows.entries())if(r){for(const [c,value]of row.entries()){const decoded=c===12&&row[11]?JSON.parse(value):value;assert.ok(!unresolved(decoded),'Unmapped normalized source at row '+(r+1)+' column '+(c+1));}}
 inventory(rows,manifest.trip,{includePublicFlightDetails:true,storedAssetPaths});const raw=importTrip(rows,manifest.trip,{storedAssetPaths}),model=structuredClone(raw),changedSharedAssets=[];
 // Profile assets are Registry-owned in the display model. Original trip asset
 // metadata remains in the full reconstructed source for preservation evidence;
 // it is not another editable profile directory.
 for(const [id,asset]of sharedAssets){const image={path:asset[1],alt:asset.slice(2,4),credit:asset[4],source:asset[5]};if(!isDeepStrictEqual(model.images[id],image))changedSharedAssets.push(id);model.images[id]=image;}
 // Validate the final projection too, including shared overrides of existing IDs.
 if(storedAssetPaths!==undefined)for(const image of Object.values(model.images))assertStoredAssetPath(image.path,storedAssetPaths);
 const publicData=projectExport({trips:{[manifest.trip]:model}});validatePublic(publicData);
 return {rows,source:raw,model,public:publicData,sourceDigest:digest({trips:{[manifest.trip]:raw}}),publicDigest:digest(publicData),sharedAssetProjectionChanges:changedSharedAssets,legacyRowsRead:false};
}
const manifestHeaders=['Part','Structure JSON'];
function manifestTable(manifest){validateManifest(manifest);const json=JSON.stringify(manifest),table=[manifestHeaders.slice()];for(let n=0;n<json.length;n+=30000)table.push([String(table.length),json.slice(n,n+30000)]);return table;}
function readManifest(table){
 assert.ok(Array.isArray(table)&&table.length>1&&table.length<=1000&&isDeepStrictEqual(table[0],manifestHeaders),'Unexpected source-layout table');
 const parts=[];for(let n=1;n<table.length;n++){const row=table[n];assert.ok(Array.isArray(row)&&row.length===2&&String(row[0])===String(n)&&typeof row[1]==='string','Missing, duplicate or unordered source-layout part');parts.push(row[1]);}
 const json=parts.join('');assert.ok(json.length<=20*1024*1024,'Oversized source layout');let manifest;try{manifest=JSON.parse(json);}catch{throw Error('Malformed source layout; values were not logged');}validateManifest(manifest);return manifest;
}
module.exports={prepare,compile,validatePublic,hydrate,validateManifest,validateParticipantArchive,defaultFamilies,mediaHeaders,manifestTable,readManifest,manifestHeaders};
