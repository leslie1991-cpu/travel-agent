// Dependency-scoped result catalogs. No time-based scoring/content cache and no
// advanced Sheets API reads in ordinary mode. Optional scheduling authority uses
// separate read-only history/protection checks. Catalog snapshots stay scoped.
function entityCatalogCells_(book,name,rowLimit=20000,columnLimit=32){
 const sheet=book.getSheetByName(name);if(!sheet)throw Error('table_source_unavailable');
 const rows=sheet.getLastRow(),columns=sheet.getLastColumn();
 if(!Number.isSafeInteger(rows)||rows<1||rows>rowLimit||!Number.isSafeInteger(columns)||columns<1||columns>columnLimit)throw Error('table_source_unavailable');
 const values=sheet.getRange(1,1,rows,columns).getDisplayValues();if(values.length!==rows||values.some(row=>row.length!==columns||row.some(v=>typeof v!=='string')))throw Error('table_source_unavailable');return values;
}
function entityCatalogSnapshot_(trip,book,config,kind){
 const registry=SpreadsheetApp.openById(config.registry);
 const manifestTable=entityCatalogCells_(book,config.manifestSheet,1000,2),description=TableFeed.describe(manifestTable,config.manifestDigest),names=TableFeed.catalogDescribe(kind,description.manifest);let tabs;
 if(description.manifest.physical){const groups=TableFeed.compactGroups(description.manifest,names),sheets=Object.fromEntries(groups.map(name=>[name,entityCatalogCells_(book,config.tablePrefix+name,20000,64)]));tabs=TableFeed.compactRead(description.manifest,sheets,names);}
 else tabs=Object.fromEntries(names.map(name=>[name,entityCatalogCells_(book,config.tablePrefix+name)]));
 const registryTrips=entityCatalogCells_(registry,'Trips',5001,16),sharedProfiles={Users:entityCatalogCells_(registry,'Users',5001,4),'Profile media':entityCatalogCells_(registry,'Profile media',5001,6)};
 return TableFeed.catalogRead({manifestTable,tabs,registryTrips,sharedProfiles},{kind,trip,workbook:config.workbook,manifestDigest:config.manifestDigest});
}
function entityCatalog_(trip,book,config,kind){
 if(!['quiz','food'].includes(kind))throw Error('table_source_invalid');
 const initialConfig=JSON.stringify(config),scheduling=typeof tableScheduleContext_==='function'?tableScheduleContext_(trip,config):null,selected=scheduling?scheduling.config:config;
 const first=entityCatalogSnapshot_(trip,book,selected,kind),second=entityCatalogSnapshot_(trip,book,selected,kind),fresh=tableConfig_(trip),again=typeof tableScheduleContext_==='function'?tableScheduleContext_(trip,fresh):null;
 if(first.revision!==second.revision||initialConfig!==JSON.stringify(fresh)||JSON.stringify(selected)!==JSON.stringify(again?again.config:fresh)||JSON.stringify(scheduling)!==JSON.stringify(again))throw Error('source_changed');return second.data;
}
