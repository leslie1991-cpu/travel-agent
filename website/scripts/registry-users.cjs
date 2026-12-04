// Shared display profiles, not authentication or an editor permission source.
const assert=require('node:assert/strict');
const {read}=require('./trip-workbook-demo.cjs');
const headers={Users:['User ID','Name','姓名','Portrait asset'],'Profile media':['Asset ID','URL','Alt','替代文字','Credit','Source URL'],Participants:['User ID','Order','Participation']};
const id=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
const text=value=>typeof value==='string'&&value.trim();
function rows(table,name){
 assert.ok(Array.isArray(table)&&table.length<=5001,'Missing or oversized '+name);
 assert.deepEqual(table[0],headers[name],'Unexpected '+name+' columns');
 return table.slice(1).filter(row=>row.some(value=>value!==''&&value!=null)).map(row=>{
  assert.ok(Array.isArray(row)&&row.length<=headers[name].length&&row.every(value=>value==null||['string','number'].includes(typeof value)),'Invalid '+name+' row');
  return headers[name].map((_,i)=>row[i]??'');
 });
}
function https(value){let url;try{url=new URL(value);}catch{}assert.ok(url?.protocol==='https:'&&!url.username&&!url.password,'Invalid profile media URL');}
function directory(source){
 assert.ok(source&&Object.keys(source).sort().join('|')==='Profile media|Users','Unexpected Registry profile tables');
 const users=new Map(),media=new Map();
 for(const row of rows(source['Profile media'],'Profile media')){
  assert.ok(id(row[0])&&!media.has(row[0]),'Duplicate or invalid profile asset ID');
  https(row[1]);assert.ok(text(row[2])&&text(row[3])&&text(row[4]),'Incomplete profile image metadata');https(row[5]);media.set(row[0],row);
 }
 for(const row of rows(source.Users,'Users')){
  assert.ok(id(row[0])&&!users.has(row[0]),'Duplicate or invalid user ID');
  assert.ok(text(row[1])&&text(row[2]),'Incomplete bilingual user name');
  assert.ok(row[3]===''||media.has(row[3]),'Unresolved shared portrait');users.set(row[0],row);
 }
 return {users,media};
}
function join(trip,shared){
 assert.ok(!Object.hasOwn(trip,'People'),'Trip People conflicts with Registry-owned Users');
 assert.ok(Object.hasOwn(trip,'Participants'),'Missing reference-only trip Participants');
 const {users,media}=directory(shared),members=rows(trip.Participants,'Participants'),seen=new Set(),orders=new Set();
 for(const row of members){
  assert.ok(users.has(row[0])&&!seen.has(row[0]),'Unknown or duplicate trip user');seen.add(row[0]);
  if(typeof row[1]==='string'&&/^[1-9]\d*$/.test(row[1]))row[1]=Number(row[1]);
  assert.ok(Number.isSafeInteger(row[1])&&row[1]>0&&!orders.has(row[1]),'Invalid or duplicate participant order');orders.add(row[1]);
  assert.ok(['planned','attended','unconfirmed'].includes(row[2]),'Unsupported participation state; do not infer attendance');
 }
 assert.ok(members.length,'Empty trip membership');members.sort((a,b)=>a[1]-b[1]);
 const normalized=structuredClone(trip);delete normalized.Participants;
 normalized.People=[['Name','姓名','Portrait asset','Participant ID']];
 const selectedAssets=new Set();
 for(const [user]of members){const row=users.get(user);normalized.People.push([row[1],row[2],row[3],row[0]]);if(row[3])selectedAssets.add(row[3]);}
 assert.ok(Array.isArray(normalized.Media),'Missing trip Media');
 for(const row of normalized.Media.slice(1))assert.ok(!media.has(row[0]),'Trip Media duplicates Registry-owned profile media');
 for(const key of selectedAssets)normalized.Media.push([...media.get(key)]);
 // This is an in-memory projection for the existing prototype reader, never
 // an additional editable People tab or a persisted second profile directory.
 return {tabs:normalized,members:members.map(([user,order,participation])=>({user,order,participation})),sharedUserCount:users.size};
}
function stage(trip){
 // Prepare a lossless draft move; caller must write/verify Registry first.
 read(trip);
 const shared={Users:[headers.Users.slice()],'Profile media':[headers['Profile media'].slice()]};
 const tabs=structuredClone(trip),portraits=new Set();
 tabs.Participants=[headers.Participants.slice()];
 tabs.People.slice(1).forEach(([name,zh,portrait,user],index)=>{shared.Users.push([user,name,zh,portrait]);tabs.Participants.push([user,index+1,'planned']);if(portrait)portraits.add(portrait);});
 const banners=new Set(tabs.Days.slice(1).map(row=>row[6]));
 for(const row of tabs.Photos.slice(1))assert.ok(!portraits.has(row[1]),'Profile image also used in trip gallery; review source ownership');
 for(const key of portraits)assert.ok(!banners.has(key),'Profile image also used as day banner; review source ownership');
 shared['Profile media'].push(...tabs.Media.slice(1).filter(row=>portraits.has(row[0])));
 tabs.Media=[tabs.Media[0],...tabs.Media.slice(1).filter(row=>!portraits.has(row[0]))];delete tabs.People;
 const projected=join(tabs,shared).tabs;
 const before=read(trip),after=read(projected);
 for(const model of [before,after])model.tables.Media.sort((a,b)=>a['Asset ID'].localeCompare(b['Asset ID']));
 assert.ok(require('node:util').isDeepStrictEqual(before,after),'Profile move changed trip source values');
 return {shared,tabs,status:'staged-only',registryWritten:false};
}
module.exports={headers,directory,join,stage};
