// Owner-editor helper for the isolated lunch OR dinner deployment. It writes
// only that service's routing properties; no itinerary or result-cell changes.
function configureTableFood_(routes,aliases){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{
  const props=PropertiesService.getScriptProperties(),meal=dMeal(),tripKey=meal==='lunch'?'LUNCH_TRIPS':'DINNER_TRIPS',aliasKey=meal==='lunch'?'LUNCH_TRIP_ALIASES':'DINNER_TRIP_ALIASES',names=['TABLE_TRIPS',tripKey,aliasKey];
  const before=Object.fromEntries(names.map(name=>[name,props.getProperty(name)]));
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  if(!object(routes)||!Object.keys(routes).length||!object(aliases))throw Error('Invalid prepared food configuration');
  const trips=JSON.parse(before[tripKey]||'{}'),nextRoutes=JSON.parse(before.TABLE_TRIPS||'{}'),nextAliases=JSON.parse(before[aliasKey]||'{}');
  if(![trips,nextRoutes,nextAliases].every(object))throw Error('Existing food configuration is invalid');
  const nextTrips={...trips};
  for(const [trip,route]of Object.entries(routes)){
   if(!dId(trip)||!object(route)||typeof route.workbook!=='string')throw Error('Invalid prepared food route');
   if(Object.prototype.hasOwnProperty.call(nextTrips,trip)&&nextTrips[trip]!==route.workbook)throw Error('Existing food mapping conflicts');
   if(Object.prototype.hasOwnProperty.call(nextRoutes,trip)&&JSON.stringify(nextRoutes[trip])!==JSON.stringify(route))throw Error('Existing table mapping conflicts');
   nextTrips[trip]=route.workbook;nextRoutes[trip]=route;
  }
  for(const [alias,trip]of Object.entries(aliases)){
   if(!dId(alias)||!dId(trip)||!Object.prototype.hasOwnProperty.call(routes,trip)||!Object.prototype.hasOwnProperty.call(trips,alias)||trips[alias]!==routes[trip].workbook)throw Error('Legacy food alias was not verified against the existing workbook');
   if(Object.prototype.hasOwnProperty.call(nextAliases,alias)&&nextAliases[alias]!==trip)throw Error('Existing food alias conflicts');
   nextAliases[alias]=trip;
  }
  const values={TABLE_TRIPS:JSON.stringify(nextRoutes),[tripKey]:JSON.stringify(nextTrips),[aliasKey]:JSON.stringify(nextAliases)};
  try{
   props.setProperties(values);
   for(const name of names)if(props.getProperty(name)!==values[name])throw Error('Food routing write was not verified');
   for(const trip of Object.keys(routes)){
    if(JSON.stringify(tableConfig_(trip))!==JSON.stringify(routes[trip]))throw Error('Food table mapping was not verified');
    const catalog=dCatalog(trip); // Paired current catalog reads also verify Registry/workbook membership.
    if(catalog.book.getSheetByName(dVoteTable()))dTab(catalog.book);
   }
  }catch(error){
   for(const name of names)if(before[name]===null)props.deleteProperty(name);else props.setProperty(name,before[name]);
   for(const name of names)if(props.getProperty(name)!==before[name])throw Error('Food routing rollback was not verified');
   throw error;
  }
  console.log('Prepared '+meal+' routing verified. Existing results and unrelated properties retained. Run the matching owner setup only if its results tab is absent; deploy at coordinated cutover.');
 }finally{lock.releaseLock();}
}
