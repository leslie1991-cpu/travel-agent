// Shared read-only table adapter included separately in each narrow service.
// Profiles never authenticate an editor. Real trip cutover remains gated.
function tableConfig_(trip){
 const props=PropertiesService.getScriptProperties();
 const trips=JSON.parse(props.getProperty('TABLE_TRIPS')||'{}');
 if(!Object.prototype.hasOwnProperty.call(trips,trip))return null;
 const value=trips[trip];
 if(trip!=='demo'||!value||Object.keys(value).sort().join()!=='registry,workbook'||![value.registry,value.workbook].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(v)))throw Error('table_source_not_ready');
 return value;
}
function tableBatch_(book,names){
 const ranges=names.map(name=>"'"+name+"'!A1:AF5001");
 const result=Sheets.Spreadsheets.Values.batchGet(book.getId(),{ranges,valueRenderOption:'FORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
 if(!result.valueRanges||result.valueRanges.length!==names.length)throw Error('table_source_unavailable');
 return Object.fromEntries(names.map((name,i)=>[name,result.valueRanges[i].values||[]]));
}
function tableRead_(trip){
 const config=tableConfig_(trip);if(!config)throw Error('not_configured');
 const book=SpreadsheetApp.openById(config.workbook),registry=SpreadsheetApp.openById(config.registry);
 const names=['Start','Daily view','Plan','Days','Booking view','Places','Flights','Flight Groups','Passengers','Stays','Reservations','Reading','Media','Photos','Groups','Dinner Choices','Quiz Questions','Documents','Availability','Travel links','Trip setup','Checks','Finance','Sync log'];
 const titles=new Set(book.getSheets().map(tab=>tab.getName()));
 for(const name of ['Participants','Place coordinates','Plan origins','Backup options','Lunch Choices','Food shortlist','Food meals','Flight services','Schedule days','Schedule policy','Schedule followers','Meal exceptions'])if(titles.has(name))names.push(name);
 if(!titles.has('Participants'))names.push('People');
 const tabs=tableBatch_(book,names);
 let sharedProfiles;
 if(tabs.Participants)sharedProfiles=tableBatch_(registry,['Users','Profile media']);
 return {v:1,trip,tabs,...(sharedProfiles?{sharedProfiles}:{}),retrievedAt:new Date().toISOString()};
}
function tablePolicy_(){return PropertiesService.getScriptProperties().getProperty('TABLE_PUBLIC_FLIGHT_DETAILS')==='true';}
function tableCatalog_(trip,book){
 const config=tableConfig_(trip);if(!config)return null;
 if(book.getId()!==config.workbook)throw Error('table_source_invalid');
 const first=TableFeed.read(tableRead_(trip),{publicFlightDetails:tablePolicy_()}),second=TableFeed.read(tableRead_(trip),{publicFlightDetails:tablePolicy_()});
 if(first.sourceRevision!==second.sourceRevision||first.revision!==second.revision)throw Error('source_changed');
 return second.data;
}
