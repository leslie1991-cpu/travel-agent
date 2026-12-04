// Owner-editor upgrade helper. Writes only three Script Properties, never cells.
// A private prepared wrapper supplies reviewed routing and verified legacy IDs.
function configureTableQuiz_(routes,aliases){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{
  const props=PropertiesService.getScriptProperties(),names=['TABLE_TRIPS','QUIZ_TRIPS','QUIZ_TRIP_ALIASES'];
  const before=Object.fromEntries(names.map(name=>[name,props.getProperty(name)]));
  if(!routes||typeof routes!=='object'||Array.isArray(routes)||!Object.keys(routes).length||!aliases||typeof aliases!=='object'||Array.isArray(aliases))throw Error('Invalid prepared quiz configuration');
  const trips=qTrips(),nextTrips={...trips},nextRoutes=JSON.parse(before.TABLE_TRIPS||'{}'),nextAliases=JSON.parse(before.QUIZ_TRIP_ALIASES||'{}');
  if(!nextRoutes||typeof nextRoutes!=='object'||Array.isArray(nextRoutes)||!nextAliases||typeof nextAliases!=='object'||Array.isArray(nextAliases))throw Error('Existing quiz configuration is invalid');
  for(const [trip,route]of Object.entries(routes)){
   if(!qId(trip)||!route||typeof route!=='object'||typeof route.workbook!=='string'||!Object.values(trips).includes(route.workbook))throw Error('Prepared trip must match an existing quiz workbook');
   if(Object.prototype.hasOwnProperty.call(nextTrips,trip)&&nextTrips[trip]!==route.workbook)throw Error('Existing quiz mapping conflicts');
   if(Object.prototype.hasOwnProperty.call(nextRoutes,trip)&&JSON.stringify(nextRoutes[trip])!==JSON.stringify(route))throw Error('Existing table mapping conflicts');
   nextTrips[trip]=route.workbook;nextRoutes[trip]=route;
  }
  for(const [alias,trip]of Object.entries(aliases)){
   if(!qId(alias)||!qId(trip)||!Object.prototype.hasOwnProperty.call(routes,trip)||!Object.prototype.hasOwnProperty.call(trips,alias)||trips[alias]!==routes[trip].workbook)throw Error('Legacy quiz alias was not verified against the existing workbook');
   if(Object.prototype.hasOwnProperty.call(nextAliases,alias)&&nextAliases[alias]!==trip)throw Error('Existing quiz alias conflicts');
   nextAliases[alias]=trip;
  }
  try{
   props.setProperties({TABLE_TRIPS:JSON.stringify(nextRoutes),QUIZ_TRIPS:JSON.stringify(nextTrips),QUIZ_TRIP_ALIASES:JSON.stringify(nextAliases)});
   for(const trip of Object.keys(routes)){
    if(JSON.stringify(tableConfig_(trip))!==JSON.stringify(routes[trip]))throw Error('Quiz table mapping was not verified');
    qTripIdentity(trip);qTab(qCatalog(trip).book);
   }
  }catch(error){
   for(const name of names)if(before[name]===null)props.deleteProperty(name);else props.setProperty(name,before[name]);
   throw error;
  }
  console.log('Prepared quiz tables verified. Existing results, legacy IDs and unrelated properties retained. Deploy a new version only at coordinated cutover.');
 }finally{lock.releaseLock();}
}
