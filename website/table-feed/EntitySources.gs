// Explicit opt-in entity reader. No Sheet writes and no legacy content fallback.
function tableRegistryEnabled_(){
 const mode=PropertiesService.getScriptProperties().getProperty('TABLE_REGISTRY_AUTHORITY');
 if(mode!==null&&mode!==undefined&&mode!=='sheets'&&mode!=='d1')throw Error('table_registry_config');
 if(mode==='d1'&&typeof tableRegistryAuthorityTrip_!=='function')throw Error('table_registry_config');
 return mode==='d1';
}
function tableConfig_(trip){
 const registered=typeof resultRegistryConfig_==='function'?resultRegistryConfig_(trip):undefined;
 // Frozen legacy result registration is checked first. Registry activation must
 // never reopen the old quiz/vote writers or bypass their independent fence.
 const value=tableRegistryEnabled_()?tableRegistryAuthorityTrip_(trip,'website').route:registered===undefined?JSON.parse(PropertiesService.getScriptProperties().getProperty('TABLE_TRIPS')||'{}')[trip]:registered;if(!value)return null;
 if(value.sourceFormat!=='normalized-entity-tables-v1'||Object.keys(value).sort().join()!=='finance,manifestDigest,manifestSheet,registry,sourceFormat,tablePrefix,workbook'||![value.registry,value.workbook].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(v))||!/^[a-f0-9]{64}$/.test(value.manifestDigest)||typeof value.tablePrefix!=='string'||value.tablePrefix.length>50||/[\[\]*?:/\\\x00-\x1f]/.test(value.tablePrefix)||typeof value.manifestSheet!=='string'||!value.manifestSheet||value.manifestSheet.length>100||/[\[\]*?:/\\\x00-\x1f]/.test(value.manifestSheet))throw Error('table_source_not_ready');
 if(value.finance!==null&&(!value.finance||Object.keys(value.finance).sort().join()!==(Object.prototype.hasOwnProperty.call(value.finance,'provider')?'cell,provider,sheet':'cell,sheet')||Object.prototype.hasOwnProperty.call(value.finance,'provider')&&value.finance.provider!=='prism'||!/^[A-Z]{1,3}[1-9]\d*$/.test(value.finance.cell)||typeof value.finance.sheet!=='string'||!value.finance.sheet||value.finance.sheet.length>100||/[\[\]*?:/\\\x00-\x1f]/.test(value.finance.sheet)))throw Error('table_source_not_ready');
 return value;
}
function entityRange_(name,range){return "'"+name.replace(/'/g,"''")+"'"+(range?'!'+range:'');}
function tablePrismFinance_(trip){
 if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw Error('table_finance_invalid');
 const response=UrlFetchApp.fetch('https://go.emilie-travel.workers.dev/api/trips/'+trip+'/finance',{method:'get',followRedirects:false,muteHttpExceptions:true,headers:{Accept:'application/json'}});
 if(response.getResponseCode()!==200)throw Error('table_finance_unavailable');
 const raw=response.getContentText();if(raw.length>65536)throw Error('table_finance_invalid');let value;try{value=JSON.parse(raw);}catch{throw Error('table_finance_invalid');}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join()!=='byCategory,currency,ok,revision,trip,v'||value.v!==1||value.ok!==true||value.trip!==trip||value.currency!=='SGD'||!Number.isSafeInteger(value.revision)||value.revision<0)throw Error('table_finance_invalid');
 const categories=value.byCategory;if(!categories||typeof categories!=='object'||Array.isArray(categories))throw Error('table_finance_invalid');const entries=Object.entries(categories);
 if(entries.length>100||entries.some(([name,minor])=>!name.trim()||name.length>100||/[\x00-\x1f\x7f]/.test(name)||['__proto__','constructor','prototype'].includes(name)||!Number.isSafeInteger(minor))||!Number.isSafeInteger(entries.reduce((total,[,minor])=>total+Math.abs(minor),0)))throw Error('table_finance_invalid');
 return {currency:'SGD',byCategory:Object.fromEntries(entries)};
}
function tableBatch_(workbook,names,ordered){
 // Whole-sheet Values API reads use spreadsheets.readonly. SpreadsheetApp's
 // openById requires write-capable scope even when used only for reading.
 // Google trims empty trailing rows/columns; validate every populated cell.
 const out={};
 for(let offset=0;offset<names.length;offset+=25){
  const chunk=names.slice(offset,offset+25),result=Sheets.Spreadsheets.Values.batchGet(workbook,{ranges:chunk.map(name=>entityRange_(name)),valueRenderOption:'FORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
  if(result.valueRanges?.length!==chunk.length)throw Error('table_source_unavailable');
  chunk.forEach((name,i)=>{const item=result.valueRanges[i];if(ordered){const match=typeof item.range==='string'&&item.range.match(/^(?:'((?:[^']|'')+)'|([^'!]+))!/);if(!match||(match[1]===undefined?match[2]:match[1].replace(/''/g,"'"))!==name)throw Error('table_source_unavailable');}const rows=item.values||[];if(!Array.isArray(rows)||rows.length<1||rows.length>20000||rows.some(row=>!Array.isArray(row)||row.length>702||row.some(cell=>!['string','number','boolean'].includes(typeof cell)||typeof cell==='number'&&!Number.isFinite(cell))))throw Error('table_source_unavailable');out[name]=rows;});
 }
 return out;
}

function tableRead_(trip,readPlanSource){
 const config=tableConfig_(trip);if(!config)throw Error('not_configured');
 const scheduling=typeof tableScheduleContext_==='function'?tableScheduleContext_(trip,config):null;
 return tableReadConfig_(trip,scheduling?scheduling.config:config,scheduling,null,readPlanSource);
}
// Only schema/range names come from the verified baseline. Every sample still
// fetches its own manifest and every populated cell from the current workbook.
function tableReadPlan_(trip,config,source){
 if(!source||source.version!=='normalized-entity-tables-v1'||source.workbook!==config.workbook||source.manifestDigest!==config.manifestDigest||!source.manifestTable)return null;
 const description=TableFeed.describe(source.manifestTable,config.manifestDigest);
 if(description.manifest.trip!==trip||!description.manifest.physical)return null;
 const groups=TableFeed.compactGroups(description.manifest,Object.keys(description.tables)),names=[config.manifestSheet,...groups.map(name=>config.tablePrefix+name)];
 if(names.length>25)return null;
 if(new Set(names).size!==names.length)throw Error('table_source_invalid');
 return {names};
}
function tableReadConfig_(trip,config,scheduleContext,reviewedContext,readPlanSource){
 const booking=typeof tableBookingRead_==='function'?tableBookingRead_(trip,config.workbook):null;
 const authority=tableRegistryEnabled_()?tableRegistryAuthorityTrip_(trip,'website'):null;
 if(reviewedContext&&!authority)throw Error('table_registry_stale');
 if(authority){
  const root=authority.route;
  const reviewed=reviewedContext&&typeof tableReviewedReadAllowed_==='function'&&tableReviewedReadAllowed_(trip,config,authority,reviewedContext);
  if(reviewedContext&&!reviewed)throw Error('table_registry_stale');
  if(TableFeed.digest(config)!==TableFeed.digest(root)){
   if(!reviewed&&(!scheduleContext||TableFeed.digest(scheduleContext.config)!==TableFeed.digest(config)||TableFeed.schedulePin(root.manifestDigest,scheduleContext.records,trip,scheduleContext.actors)!==config.manifestDigest||TableFeed.digest(Object.assign({},config,{manifestDigest:root.manifestDigest}))!==TableFeed.digest(root)))throw Error('table_registry_stale');
  }
 }
 const book=config.workbook,registry=config.registry,plan=tableReadPlan_(trip,config,readPlanSource),loaded=plan?tableBatch_(book,plan.names,true):null;
 const manifestTable=(loaded||tableBatch_(book,[config.manifestSheet]))[config.manifestSheet],description=TableFeed.describe(manifestTable,config.manifestDigest);
 if(description.manifest.trip!==trip)throw Error('table_source_invalid');
 const names=Object.keys(description.tables);let tabs;
 if(description.manifest.physical){const groups=TableFeed.compactGroups(description.manifest,names),physicalNames=groups.map(name=>config.tablePrefix+name);if(plan&&JSON.stringify([config.manifestSheet,...physicalNames])!==JSON.stringify(plan.names))throw Error('table_source_invalid');const physical=loaded||tableBatch_(book,physicalNames);tabs=TableFeed.compactRead(description.manifest,Object.fromEntries(groups.map(name=>[name,physical[config.tablePrefix+name]])));}
 else{const physical=names.map(name=>config.tablePrefix+name),loaded=tableBatch_(book,physical);tabs=Object.fromEntries(names.map((name,i)=>[name,loaded[physical[i]]]));}
 const shared=authority?Object.assign({Trips:tableRegistryAuthorityTripsRows_(authority.record)},authority.sharedProfiles):tableBatch_(registry,['Trips','Users','Profile media']);let linkedFinance;
 if(description.finance){if(!config.finance||description.finance.sourceTab!==config.finance.sheet||description.finance.sourceCell!==config.finance.cell||Object.prototype.hasOwnProperty.call(config.finance,'provider')&&config.finance.provider!=='prism')throw Error('table_source_invalid');
  if(config.finance.provider==='prism')linkedFinance=tablePrismFinance_(trip);
  else{const result=Sheets.Spreadsheets.Values.batchGet(book,{ranges:[entityRange_(config.finance.sheet,config.finance.cell)],valueRenderOption:'FORMATTED_VALUE'});const cell=result.valueRanges?.[0]?.values?.[0]?.[0];if(typeof cell!=='string')throw Error('table_source_invalid');try{linkedFinance=JSON.parse(cell);}catch{throw Error('table_source_invalid');}}}
 else if(config.finance!==null)throw Error('table_source_invalid');
 if(authority)tableRegistryAuthorityCatalog_(authority.revision);
 if(booking&&TableFeed.digest(tableBookingRead_(trip,config.workbook))!==TableFeed.digest(booking))throw Error('table_booking_stale');
 // The journal authorizes this read above; its current-only proof is not part
 // of source data. Persisting it would bind the next structural candidate to
 // its predecessor's pin and break subsequent saves/Undo and journal replay.
 return {v:2,sourceFormat:config.sourceFormat,trip,workbook:config.workbook,manifestDigest:config.manifestDigest,manifestTable,tabs,registryTrips:shared.Trips,sharedProfiles:{Users:shared.Users,'Profile media':shared['Profile media']},...(authority?{registryAuthority:authority,registryRoute:authority.route}:{}),...(booking?{bookingAuthority:booking}:{}),...(linkedFinance===undefined?{}:{linkedFinance}),retrievedAt:new Date().toISOString()};
}
function tablePolicy_(){return PropertiesService.getScriptProperties().getProperty('TABLE_PUBLIC_FLIGHT_DETAILS')==='true';}
function tableCatalog_(trip,book,kind){
 const config=tableConfig_(trip);if(!config)return null;if(book.getId()!==config.workbook)throw Error('table_source_invalid');
 // Result writers recheck their scoped source again immediately before writing.
 // Never score from a time-based cached full-trip snapshot.
 return entityCatalog_(trip,book,config,kind);
}

// Bounded read-only capability probe; exposes no source or private state.
function tableServiceCapability_(){return 'sheet-services-v1';}
