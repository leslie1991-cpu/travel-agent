// Explicit opt-in entity reader. No Sheet writes and no legacy content fallback.
function tableConfig_(trip){
 const registered=typeof resultRegistryConfig_==='function'?resultRegistryConfig_(trip):undefined;
 const value=registered===undefined?JSON.parse(PropertiesService.getScriptProperties().getProperty('TABLE_TRIPS')||'{}')[trip]:registered;if(!value)return null;
 if(value.sourceFormat!=='normalized-entity-tables-v1'||Object.keys(value).sort().join()!=='finance,manifestDigest,manifestSheet,registry,sourceFormat,tablePrefix,workbook'||![value.registry,value.workbook].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(v))||!/^[a-f0-9]{64}$/.test(value.manifestDigest)||typeof value.tablePrefix!=='string'||value.tablePrefix.length>50||/[\[\]*?:/\\\x00-\x1f]/.test(value.tablePrefix)||typeof value.manifestSheet!=='string'||!value.manifestSheet||value.manifestSheet.length>100||/[\[\]*?:/\\\x00-\x1f]/.test(value.manifestSheet))throw Error('table_source_not_ready');
 if(value.finance!==null&&(!value.finance||Object.keys(value.finance).sort().join()!=='cell,sheet'||!/^[A-Z]{1,3}[1-9]\d*$/.test(value.finance.cell)||typeof value.finance.sheet!=='string'||!value.finance.sheet||value.finance.sheet.length>100||/[\[\]*?:/\\\x00-\x1f]/.test(value.finance.sheet)))throw Error('table_source_not_ready');
 return value;
}
function entityRange_(name,range){return "'"+name.replace(/'/g,"''")+"'"+(range?'!'+range:'');}
function tableBatch_(workbook,names){
 // Whole-sheet Values API reads use spreadsheets.readonly. SpreadsheetApp's
 // openById requires write-capable scope even when used only for reading.
 // Google trims empty trailing rows/columns; validate every populated cell.
 const out={};
 for(let offset=0;offset<names.length;offset+=25){
  const chunk=names.slice(offset,offset+25),result=Sheets.Spreadsheets.Values.batchGet(workbook,{ranges:chunk.map(name=>entityRange_(name)),valueRenderOption:'FORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
  if(result.valueRanges?.length!==chunk.length)throw Error('table_source_unavailable');
  chunk.forEach((name,i)=>{const rows=result.valueRanges[i].values||[];if(!Array.isArray(rows)||rows.length<1||rows.length>20000||rows.some(row=>!Array.isArray(row)||row.length>702||row.some(cell=>!['string','number','boolean'].includes(typeof cell)||typeof cell==='number'&&!Number.isFinite(cell))))throw Error('table_source_unavailable');out[name]=rows;});
 }
 return out;
}

function tableRead_(trip){
 const config=tableConfig_(trip);if(!config)throw Error('not_configured');
 const scheduling=typeof tableScheduleContext_==='function'?tableScheduleContext_(trip,config):null;
 return tableReadConfig_(trip,scheduling?scheduling.config:config);
}
function tableReadConfig_(trip,config){
 const book=config.workbook,registry=config.registry,manifestTable=tableBatch_(book,[config.manifestSheet])[config.manifestSheet],description=TableFeed.describe(manifestTable,config.manifestDigest);
 if(description.manifest.trip!==trip)throw Error('table_source_invalid');
 const names=Object.keys(description.tables);let tabs;
 if(description.manifest.physical){const groups=TableFeed.compactGroups(description.manifest,names),loaded=tableBatch_(book,groups.map(name=>config.tablePrefix+name));tabs=TableFeed.compactRead(description.manifest,Object.fromEntries(groups.map(name=>[name,loaded[config.tablePrefix+name]])));}
 else{const physical=names.map(name=>config.tablePrefix+name),loaded=tableBatch_(book,physical);tabs=Object.fromEntries(names.map((name,i)=>[name,loaded[physical[i]]]));}
 const shared=tableBatch_(registry,['Trips','Users','Profile media']);let linkedFinance;
 if(description.finance){if(!config.finance||description.finance.sourceTab!==config.finance.sheet||description.finance.sourceCell!==config.finance.cell)throw Error('table_source_invalid');const result=Sheets.Spreadsheets.Values.batchGet(book,{ranges:[entityRange_(config.finance.sheet,config.finance.cell)],valueRenderOption:'FORMATTED_VALUE'});const cell=result.valueRanges?.[0]?.values?.[0]?.[0];if(typeof cell!=='string')throw Error('table_source_invalid');try{linkedFinance=JSON.parse(cell);}catch{throw Error('table_source_invalid');}}
 else if(config.finance!==null)throw Error('table_source_invalid');
 return {v:2,sourceFormat:config.sourceFormat,trip,workbook:config.workbook,manifestDigest:config.manifestDigest,manifestTable,tabs,registryTrips:shared.Trips,sharedProfiles:{Users:shared.Users,'Profile media':shared['Profile media']},...(linkedFinance===undefined?{}:{linkedFinance}),retrievedAt:new Date().toISOString()};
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
