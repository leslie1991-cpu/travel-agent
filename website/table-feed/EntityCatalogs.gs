// Dependency-scoped result catalogs. No time-based scoring/content cache and no
// advanced Sheets API reads in ordinary mode. Optional scheduling authority uses
// separate read-only history/protection checks. Catalog snapshots stay scoped.
function entityCatalogCells_(book,name,rowLimit=20000,columnLimit=32){
 const sheet=book.getSheetByName(name);if(!sheet)throw Error('table_source_unavailable');
 const rows=sheet.getLastRow(),columns=sheet.getLastColumn();
 if(!Number.isSafeInteger(rows)||rows<1||rows>rowLimit||!Number.isSafeInteger(columns)||columns<1||columns>columnLimit)throw Error('table_source_unavailable');
 const values=sheet.getRange(1,1,rows,columns).getDisplayValues();if(values.length!==rows||values.some(row=>row.length!==columns||row.some(v=>typeof v!=='string')))throw Error('table_source_unavailable');return values;
}
function entityCatalogSnapshot_(trip,book,config,kind,authority){
 const registry=authority?null:SpreadsheetApp.openById(config.registry);
 const manifestTable=entityCatalogCells_(book,config.manifestSheet,1000,2),description=TableFeed.describe(manifestTable,config.manifestDigest),names=TableFeed.catalogDescribe(kind,description.manifest);let tabs;
 if(description.manifest.physical){const groups=TableFeed.compactGroups(description.manifest,names),sheets=Object.fromEntries(groups.map(name=>[name,entityCatalogCells_(book,config.tablePrefix+name,20000,64)]));tabs=TableFeed.compactRead(description.manifest,sheets,names);}
 else tabs=Object.fromEntries(names.map(name=>[name,entityCatalogCells_(book,config.tablePrefix+name)]));
 const registryTrips=authority?tableRegistryAuthorityTripsRows_(authority.record):entityCatalogCells_(registry,'Trips',5001,16),sharedProfiles=authority?authority.sharedProfiles:{Users:entityCatalogCells_(registry,'Users',5001,4),'Profile media':entityCatalogCells_(registry,'Profile media',5001,6)};
 return TableFeed.catalogRead({manifestTable,tabs,registryTrips,sharedProfiles,...(authority?{registryAuthority:authority}:{})},{kind,trip,workbook:config.workbook,manifestDigest:config.manifestDigest});
}
function entityCatalog_(trip,book,config,kind){
 if(!['quiz','food'].includes(kind))throw Error('table_source_invalid');
 if(PropertiesService.getScriptProperties().getProperty('TABLE_REGISTRY_AUTHORITY')==='d1'&&typeof tableRegistryEnabled_!=='function')throw Error('table_registry_config');
 const initialConfig=JSON.stringify(config),d1=typeof tableRegistryEnabled_==='function'&&tableRegistryEnabled_(),service=d1?(kind==='quiz'?'quiz':dMeal()):null,authority=d1?tableRegistryAuthorityTrip_(trip,service):null;
 if(authority&&TableFeed.digest(authority.route)!==TableFeed.digest(config))throw Error('source_changed');
 const scheduling=typeof tableScheduleContext_==='function'?tableScheduleContext_(trip,config):null,selected=scheduling?scheduling.config:config;
 const first=entityCatalogSnapshot_(trip,book,selected,kind,authority),secondAuthority=authority?tableRegistryAuthorityTrip_(trip,service,authority.revision):null;
 if((typeof tableRegistryEnabled_==='function'&&tableRegistryEnabled_())!==d1)throw Error('source_changed');
 if(authority&&JSON.stringify(authority)!==JSON.stringify(secondAuthority))throw Error('source_changed');
 const second=entityCatalogSnapshot_(trip,book,selected,kind,secondAuthority),fresh=tableConfig_(trip),again=typeof tableScheduleContext_==='function'?tableScheduleContext_(trip,fresh):null;
 if(authority&&JSON.stringify(authority)!==JSON.stringify(tableRegistryAuthorityTrip_(trip,service,authority.revision)))throw Error('source_changed');
 if((typeof tableRegistryEnabled_==='function'&&tableRegistryEnabled_())!==d1)throw Error('source_changed');
 if(first.revision!==second.revision||initialConfig!==JSON.stringify(fresh)||JSON.stringify(selected)!==JSON.stringify(again?again.config:fresh)||JSON.stringify(scheduling)!==JSON.stringify(again))throw Error('source_changed');return second.data;
}
