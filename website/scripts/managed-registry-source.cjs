// Owner-only, pure Registry intake. No credentials, network, storage or writes.
const assert=require('node:assert/strict');
const trips=require('./registry-trips.cjs'),sheet=require('./registry-sheet.cjs');
const profiles=require('./registry-users.cjs'),routes=require('./registry-service-routes.cjs');
const {digest}=require('./itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function tableName(range){
 assert.equal(typeof range,'string');const match=range.match(/^(?:'((?:[^']|'')+)'|([^'!]+))!A1:([A-Z]+)([1-9]\d*)$/);
 assert.ok(match,'Registry captures must begin at A1');return (match[1]?.replaceAll("''","'")??match[2]);
}
function tables(capture,metadata){
 assert.equal(capture.spreadsheetId,metadata.spreadsheetId,'Wrong Registry capture');assert.ok(Array.isArray(capture.valueRanges));
 const expected=new Set(metadata.sheets.map(s=>s.properties.title)),found={};
 for(const part of capture.valueRanges){const name=tableName(part.range);assert.ok(expected.has(name)&&!Object.hasOwn(found,name),'Unknown/duplicate Registry table');assert.equal(part.majorDimension,'ROWS');assert.ok(Array.isArray(part.values)&&part.values.length>0,'Missing Registry values');
  const properties=metadata.sheets.find(s=>s.properties.title===name).properties,range=part.range.match(/:([A-Z]+)([1-9]\d*)$/),width=[...range[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
  assert.ok(Number(range[2])>=properties.gridProperties.rowCount&&width>=properties.gridProperties.columnCount,'Incomplete Registry capture');found[name]=part.values;
 }
 assert.deepEqual(Object.keys(found).sort(),[...expected].sort(),'Capture every Registry tab');return found;
}
const populated=rows=>rows.filter(row=>row.some(v=>v!==''&&v!==null));
function equalRows(actual,expected){const width=expected[0].length;assert.deepEqual(populated(actual).map(row=>Array.from({length:width},(_,i)=>row[i]??'')),expected,'Legacy Registry projection differs');}
function projectArchive(archive){
 assert.ok(archive&&typeof archive==='object'&&!Array.isArray(archive),'Invalid Registry archive');
 const extended=Object.hasOwn(archive,'ownerUpdates');
 assert.equal(Object.keys(archive).sort().join(','),extended?'ownerUpdates,participants,registry':'participants,registry','Invalid Registry archive');
 if(extended){
  const baseArchive={registry:archive.registry,participants:archive.participants},baseProjection=projectArchive(baseArchive);
  return require('./registry-owner-updates.cjs').replayOwnerUpdates(baseProjection,archive.ownerUpdates,{baseArchive,registryId:archive.registry.metadata.spreadsheetId});
 }

 const {metadata,values,formulas}=archive.registry;
 assert.match(metadata?.spreadsheetId??'',/^[A-Za-z0-9_-]{20,100}$/);assert.ok(Array.isArray(metadata.sheets)&&metadata.sheets.length>0);
 assert.equal(new Set(metadata.sheets.map(s=>s.properties.sheetId)).size,metadata.sheets.length);assert.equal(new Set(metadata.sheets.map(s=>s.properties.title)).size,metadata.sheets.length);
 const evaluated=tables(values,metadata),formulaTables=tables(formulas,metadata);
 for(const name of ['Trips','Users','Profile media','Service routes','Trip Registry','Past Trips','Website Schema'])assert.ok(Object.hasOwn(evaluated,name),'Missing Registry-owned table '+name);
 for(const [name,rows]of Object.entries(evaluated))assert.deepEqual(formulaTables[name][0],rows[0],'Formula/value headers differ');
 // Cached status is retained in the snapshot; runtime recalculates it in the
 // trip timezone. Reconstruction must not depend on the importer clock.
 const records=sheet.validate(evaluated.Trips,{now:0}),body=populated(evaluated.Trips.slice(1));records.forEach((record,i)=>{record.status=body[i][5];});
 const legacy=trips.legacyRows(records);equalRows(evaluated['Trip Registry'],legacy.registry);equalRows(evaluated['Past Trips'],legacy.pastTrips);
 const directory=profiles.directory({Users:evaluated.Users,'Profile media':evaluated['Profile media']});
 routes.read(evaluated['Service routes'],evaluated.Trips,{registryId:metadata.spreadsheetId,kind:'website',now:0});
 const routing=populated(evaluated['Service routes'].slice(1)).map(row=>{const [trip,sourceFormat,manifestSheet,tablePrefix,manifestDigest,financeSheet,financeCell,quiz,dinner,lunch,reviewState,provider]=row;return {trip,sourceFormat,workbook:records.find(record=>record.key===trip).spreadsheet,registry:metadata.spreadsheetId,manifestSheet,tablePrefix,manifestDigest,finance:financeSheet?{sheet:financeSheet,cell:financeCell,...(provider?{provider}:{})}:null,quiz,dinner,lunch,reviewState};});
 assert.ok(archive.participants&&typeof archive.participants==='object'&&!Array.isArray(archive.participants));
 const owned=records.filter(record=>record.spreadsheet);assert.deepEqual(Object.keys(archive.participants).sort(),owned.map(record=>record.key).sort(),'Capture every registered workbook roster');
 const memberships=[];
 for(const record of owned){const evidence=archive.participants[record.key];assert.equal(evidence.trip,record.key);assert.match(evidence.manifestDigest??'',/^[a-f0-9]{64}$/);assert.equal(evidence.manifestDigest,evidence.reviewedBasePin,'Participant source pin differs');
  const route=routing.find(route=>route.trip===record.key);assert.ok(record.recordType==='draft'||route,'Active trip is missing its source route');if(route)assert.equal(evidence.manifestDigest,route.manifestDigest,'Roster/route pin differs');
  assert.deepEqual(evidence.rows?.[0],profiles.headers.Participants);
  // Reuse the existing exact roster validator without inventing attendance or
  // copying an editable local profile directory into any trip.
  const joined=profiles.join({Participants:evidence.rows,Media:[profiles.headers['Profile media']]},{Users:evaluated.Users,'Profile media':evaluated['Profile media']});
  memberships.push(...joined.members.map(member=>({trip:record.key,...member})));
 }
 return {trips:records,users:[...directory.users.values()].map(([id,name,nameZh,portrait])=>({id,name,nameZh,portrait})),media:[...directory.media.values()].map(([id,url,alt,altZh,credit,sourceUrl])=>({id,url,alt,altZh,credit,sourceUrl})),routes:routing,memberships};
}
function prepareRegistrySnapshot(input){const archive=clone(input);assert.deepEqual(archive,input,'Registry source must be lossless JSON');return {v:1,source:{registryId:archive.registry.metadata.spreadsheetId,digest:digest(archive)},archive,projection:projectArchive(archive)};}
function verifyRegistrySnapshot(snapshot){assert.deepEqual(Object.keys(snapshot).sort(),['archive','projection','source','v']);assert.equal(snapshot.v,1);assert.deepEqual(snapshot,prepareRegistrySnapshot(snapshot.archive),'Registry projection/source preservation differs');return true;}
module.exports={prepareRegistrySnapshot,verifyRegistrySnapshot};
