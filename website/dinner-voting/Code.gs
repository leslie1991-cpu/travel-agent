// Separate deployment: never overwrite the quiz or owner itinerary editor service.
const DINNER_TAB='Dinner Votes';
const DINNER_HEADERS=['Trip ID','Dinner date','Fingerprint','Player ID','Choice ID','Revision','Request ID','Payload hash','Updated at'];
function dFail(code){throw Error(code);}
function dObject(value,fields){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!fields.includes(key)))dFail('invalid_request');}
function dId(value){return typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);}
function dHash(value){const input=JSON.stringify(value);let a=2166136261,b=5381;for(let i=0;i<input.length;i++){const c=input.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;}return input.length+':'+(a>>>0).toString(36)+':'+(b>>>0).toString(36);}
function dChoices(dinner){return [...new Set(dinner.groups.flatMap(([,places])=>places.map(place=>place.id||'option-'+dHash([place.name,place.source]).replaceAll(':','-'))))];}
// Legacy single-choice cells remain readable; new ballots store a bounded JSON array.
function dSelections(value){
 if(value===''||value===null)return [];
 if(Array.isArray(value))return value;
 if(typeof value==='string'&&value.startsWith('[')){try{return JSON.parse(value);}catch{dFail('invalid_votes');}}
 return [value];
}
function dValidSelections(value,options){return Array.isArray(value)&&value.length<=options.length&&new Set(value).size===value.length&&value.every(id=>options.includes(id));}
// This scope lives only in one Apps Script execution. Never route via shared properties.
let dRequestMeal_=null;
function dWithMeal_(meal,fn){
 if(!['lunch','dinner'].includes(meal))dFail('invalid_request');
 const previous=dRequestMeal_;dRequestMeal_=meal;
 try{return fn();}finally{dRequestMeal_=previous;}
}
function dMeal(){if(dRequestMeal_!==null)return dRequestMeal_;const meal=PropertiesService.getScriptProperties().getProperty('MEAL_KIND')||'dinner';if(!['lunch','dinner'].includes(meal))dFail('not_configured');return meal;}
function dVoteTable(){return dMeal()==='lunch'?'Lunch Votes':DINNER_TAB;}
function dHeaders(){return dMeal()==='lunch'?DINNER_HEADERS.map(value=>value==='Dinner date'?'Lunch date':value):DINNER_HEADERS;}
function dFingerprint(options){return dHash(dMeal()==='lunch'?['lunch',options.slice().sort()]:options.slice().sort());}
function dTrips(){
 const registered=typeof resultRegistryTrips_==='function'?resultRegistryTrips_(dMeal()):undefined;
 const trips=registered===undefined?JSON.parse(PropertiesService.getScriptProperties().getProperty(dMeal()==='lunch'?'LUNCH_TRIPS':'DINNER_TRIPS')||'{}'):registered;
 if(!trips||Array.isArray(trips)||!Object.keys(trips).length)dFail('not_configured');
 for(const [trip,book]of Object.entries(trips))if(!dId(trip)||typeof book!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(book))dFail('not_configured');
 return trips;
}
// Reviewed Registry slug aliases retain existing result rows. Lunch and dinner
// own separate alias properties; a matching display name is never an identity.
function dTripIdentity(trip){
 const trips=dTrips(),aliases=JSON.parse(PropertiesService.getScriptProperties().getProperty(dMeal()==='lunch'?'LUNCH_TRIP_ALIASES':'DINNER_TRIP_ALIASES')||'{}');
 if(!aliases||typeof aliases!=='object'||Array.isArray(aliases))dFail('not_configured');
 for(const [alias,target]of Object.entries(aliases)){
  if(!dId(alias)||!dId(target)||alias===target||!Object.prototype.hasOwnProperty.call(trips,alias)||!Object.prototype.hasOwnProperty.call(trips,target)||Object.prototype.hasOwnProperty.call(aliases,target)||trips[alias]!==trips[target])dFail('not_configured');
 }
 if(!dId(trip)||!Object.prototype.hasOwnProperty.call(trips,trip))dFail('unknown_trip');
 const canonical=Object.prototype.hasOwnProperty.call(aliases,trip)?aliases[trip]:trip;
 return {canonical,workbook:trips[canonical],ids:[canonical,...Object.keys(aliases).filter(alias=>aliases[alias]===canonical).sort()]};
}
function dCatalog(trip){
 const identity=dTripIdentity(trip);
 const book=SpreadsheetApp.openById(identity.workbook),normalized=typeof tableCatalog_==='function'?tableCatalog_(identity.canonical,book,'food'):null,tab=normalized?null:book.getSheetByName('Website Data');if(!normalized&&!tab)dFail('source_unavailable');
 const keys=normalized?['overview',...Object.keys(normalized.sections.route).map(date=>'route '+date)]:tab.getRange(1,12,tab.getLastRow(),1).getValues().map(row=>row[0]);
 function config(key){if(normalized){if(key==='overview')return normalized.sections.overview;const route=normalized.sections.route[key.slice(6)];if(!route)dFail('invalid_source');return route;}const matches=keys.flatMap((value,i)=>value===key?[i+1]:[]);if(matches.length!==1)dFail('invalid_source');return JSON.parse(tab.getRange(matches[0],13).getValue());}
 const overview=config('overview'),players=(overview.participants||[]).map(person=>person.id);
 if(!players.length||players.some(player=>!dId(player)||player==='device')||new Set(players).size!==players.length)dFail('invalid_source');
 const catalog=[];
 for(const key of keys.filter(key=>typeof key==='string'&&key.startsWith('route '))){
  const date=key.slice(6);if(!/^\d{4}-\d\d-\d\d$/.test(date))dFail('invalid_source');
  const dinner=config(key)[dMeal()];if(!dinner)continue;if(dMeal()==='lunch'&&dinner.meal!=='lunch')dFail('invalid_source');
  if(!Array.isArray(dinner.groups)||dinner.groups.some(group=>!Array.isArray(group)||!Array.isArray(group[1])||group[1].some(place=>!(typeof place.name==='string'&&place.name.trim()||Array.isArray(place.name)&&place.name.length===2&&place.name.every(value=>typeof value==='string'&&value.trim()))||typeof place.source!=='string'||!/^https:\/\//.test(place.source))))dFail('invalid_source');
  const options=dChoices(dinner);if(!options.length||options.length>100||options.some(id=>!dId(id))||new Set(options).size!==options.length)dFail('invalid_source');
  catalog.push({date,options,fingerprint:dFingerprint(options)});
 }
 return {book,players,catalog,identity};
}
function dTab(book){const tab=book.getSheetByName(dVoteTable());if(!tab||JSON.stringify(tab.getRange(1,1,1,9).getValues()[0])!==JSON.stringify(dHeaders())||tab.getLastColumn()>9)dFail('votes_not_ready');if(tab.getLastRow()>2001)dFail('votes_full');return tab;}
function dRows(tab){return tab.getLastRow()>1?tab.getRange(2,1,tab.getLastRow()-1,9).getValues():[];}
function dResult(trip,catalog,rows,ack){
 const votes=[],seen=new Set(),tripIds=dTripIdentity(trip).ids;
 for(const row of rows){
  const [rowTrip,date,fingerprint,player,choice,revision,request,hash,updatedAt]=row;
  if(!tripIds.includes(rowTrip))continue;
  const ballot=catalog.catalog.find(item=>item.date===date&&item.fingerprint===fingerprint);if(!ballot)continue;
  const key=JSON.stringify([date,fingerprint,player]);
  if(seen.has(key)||!catalog.players.includes(player)||!dValidSelections(dSelections(choice),ballot.options)||!Number.isSafeInteger(revision)||revision<1||typeof request!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(request)||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash)||typeof updatedAt!=='string'||!/^\d{4}-\d\d-\d\dT.*Z$/.test(updatedAt))dFail('invalid_votes');
  seen.add(key);votes.push({date,fingerprint,player,choice:dSelections(choice),revision});
 }
 return {v:2,ok:true,trip,catalog:catalog.catalog,votes,...(ack?{ack}:{})};
}
function dSave(body){
 dObject(body,['v','trip','date','fingerprint','player','choice','before','request','meal']);
 if(![1,2].includes(body.v)||!dId(body.player)||typeof body.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(body.date)||typeof body.fingerprint!=='string'||!Number.isSafeInteger(body.before)||body.before<0||body.before>1000000||typeof body.request!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(body.request)||(body.v===1?body.choice!==null&&!dId(body.choice):!Array.isArray(body.choice)||body.choice.length>100||new Set(body.choice).size!==body.choice.length||body.choice.some(id=>!dId(id))))dFail('invalid_request');
 const catalog=dCatalog(body.trip),ballot=catalog.catalog.find(item=>item.date===body.date);
 if(!catalog.players.includes(body.player)||!ballot)dFail('unknown_player_or_dinner');
 if(ballot.fingerprint!==body.fingerprint)dFail('source_changed');
 if(!dValidSelections(dSelections(body.choice),ballot.options))dFail('unknown_choice');
 const tab=dTab(catalog.book),rows=dRows(tab);dResult(body.trip,catalog,rows);
 const hash=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify([body.trip,body.date,body.fingerprint,body.player,body.choice,body.before,body.request]),Utilities.Charset.UTF_8).map(v=>((v+256)%256).toString(16).padStart(2,'0')).join('');
 const index=rows.findIndex(row=>catalog.identity.ids.includes(row[0])&&row[1]===body.date&&row[2]===body.fingerprint&&row[3]===body.player),previous=rows[index];
 const ack={request:body.request,date:body.date,player:body.player,fingerprint:body.fingerprint,revision:previous?.[5]||1};
 if(previous?.[6]===body.request){if(previous[7]!==hash)dFail('request_conflict');return dResult(body.trip,catalog,rows,ack);}
 if(body.before!==(previous?.[5]||0))dFail('revision_conflict');
 if(!previous&&rows.length>=2000)dFail('votes_full');
 const latestCatalog=dCatalog(body.trip),latest=latestCatalog.catalog.find(item=>item.date===body.date);if(latest?.fingerprint!==body.fingerprint||!latestCatalog.players.includes(body.player)||JSON.stringify(latestCatalog.identity)!==JSON.stringify(catalog.identity)||JSON.stringify(dTripIdentity(body.trip))!==JSON.stringify(catalog.identity))dFail('source_changed');
 const row=[previous?previous[0]:body.trip,body.date,body.fingerprint,body.player,body.v===1?(body.choice||''):JSON.stringify(body.choice.slice().sort()),body.before+1,body.request,hash,new Date().toISOString()],candidate=rows.slice();
 if(previous)candidate[index]=row;else candidate.push(row);
 ack.revision=row[5];const result=dResult(body.trip,catalog,candidate,ack),target=previous?index+2:rows.length+2;
 tab.getRange(target,1,1,9).setNumberFormat('@').setValues([row]);SpreadsheetApp.flush();
 if(JSON.stringify(tab.getRange(target,1,1,9).getValues()[0])!==JSON.stringify(row))dFail('write_not_verified');
 return result;
}
function dOutput(fn){
 let result;try{result=fn();}catch(error){const allowed=['invalid_request','not_configured','unknown_trip','source_unavailable','invalid_source','votes_not_ready','votes_full','invalid_votes','unknown_player_or_dinner','source_changed','unknown_choice','revision_conflict','request_conflict','write_not_verified','busy'];result={v:2,ok:false,error:allowed.includes(error.message)?error.message:'service_unavailable'};}
 return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(event){
 if(typeof emilieDeploymentProbe_==='function'&&event&&event.parameter&&event.parameter.deployment!==undefined)return emilieDeploymentProbe_(event);
 return dOutput(()=>{
 const params=event?.parameter;dObject(params,['v','trip','meal']);if(params.v!=='2')dFail('invalid_request');
 return dWithMeal_(params.meal===undefined?dMeal():params.meal,()=>{const catalog=dCatalog(params.trip),result=dResult(params.trip,catalog,dRows(dTab(catalog.book)));return params.meal===undefined?result:{...result,meal:dMeal()};});
});}
function doPost(event){return dOutput(()=>{if(typeof event?.postData?.contents!=='string'||event.postData.contents.length>8192)dFail('invalid_request');const lock=LockService.getScriptLock();if(!lock.tryLock(5000))dFail('busy');try{const body=JSON.parse(event.postData.contents);dObject(body,['v','trip','date','fingerprint','player','choice','before','request','meal']);return dWithMeal_(body.meal===undefined?dMeal():body.meal,()=>{const result=dSave(body);return body.meal===undefined?result:{...result,meal:dMeal()};});}finally{lock.releaseLock();}});}
function setupFoodVotes(){for(const workbook of Object.values(dTrips())){const book=SpreadsheetApp.openById(workbook);if(!book.getSheetByName(dVoteTable()))book.insertSheet(dVoteTable()).getRange(1,1,1,9).setValues([dHeaders()]);dTab(book);}}

function setupDinnerVotes(){if(dMeal()!=='dinner')dFail('not_configured');setupFoodVotes();}
function setupLunchVotes(){if(dMeal()!=='lunch')dFail('not_configured');setupFoodVotes();}
