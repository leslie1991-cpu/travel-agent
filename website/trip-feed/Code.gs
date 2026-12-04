// Separate read-only source service. No spreadsheet write APIs; never accept a
// workbook, range, file ID, baseline or approval from a public request.
function feedProperties_(){return PropertiesService.getScriptProperties();}
function feedTrip_(trip){
  const entries=JSON.parse(feedProperties_().getProperty('FEED_TRIPS')||'{}');
  if(!/^[a-z][a-z0-9-]{0,79}$/.test(trip)||!Object.prototype.hasOwnProperty.call(entries,trip)||!/^[A-Za-z0-9_-]{20,100}$/.test(entries[trip]))throw Error('not_configured');
  const registry=Sheets.Spreadsheets.Values.get('10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M',"'Trip Registry'!A:G").values||[];
  TripFeed.mapping(registry,trip,entries[trip]);
  return entries[trip];
}
function feedRows_(trip){
  return Sheets.Spreadsheets.Values.get(feedTrip_(trip),"'Website Data'!A:AF",{valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'}).values||[];
}
function feedRead_(trip){
  const files=JSON.parse(feedProperties_().getProperty('FEED_FILES')||'{}');
  if(!files[trip])throw Error('not_ready');
  const file=DriveApp.getFileById(files[trip]);
  if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
  return {file,state:JSON.parse(file.getBlob().getDataAsString())};
}
function feedCandidate_(trip,baseline){
  const first=feedRows_(trip),second=feedRows_(trip);
  if(JSON.stringify(first)!==JSON.stringify(second))throw Error('source_changed');
  return TripFeed.prepare(second,trip,baseline,feedProperties_().getProperty('FEED_PUBLIC_FLIGHT_DETAILS')==='true');
}
function doGet(event){
  let output;
  try{
    const p=event?.parameter;
    if(!p||Object.keys(p).some(key=>!['v','trip','revision'].includes(key))||p.v!=='1'||p.revision!==undefined&&!/^[a-f0-9]{64}$/.test(p.revision))throw Error('invalid_request');
    feedTrip_(p.trip);
    const lock=LockService.getScriptLock();
    if(!lock.tryLock(1000))throw Error('busy');
    try{
      const {file,state}=feedRead_(p.trip);
      // A last-good state is durable in the existing restricted Google storage.
      // Never turn an invalid candidate into a successful fresh-check timestamp.
      if(!Number.isFinite(Date.parse(state.checkedAt))||Date.now()-Date.parse(state.checkedAt)>60000||state.publicFlightDetails!==(feedProperties_().getProperty('FEED_PUBLIC_FLIGHT_DETAILS')==='true')){
        const candidate=feedCandidate_(p.trip,state.source),now=new Date().toISOString();
        const next={v:1,trip:p.trip,source:candidate.source,data:candidate.data,revision:candidate.revision,
          checkedAt:now,changedAt:candidate.revision===state.revision?state.changedAt:now,
          publicFlightDetails:feedProperties_().getProperty('FEED_PUBLIC_FLIGHT_DETAILS')==='true'};
        output=TripFeed.response(next,p.trip,p.revision);
        file.setContent(JSON.stringify(next));
      }else output=TripFeed.response(state,p.trip,p.revision);
    }finally{lock.releaseLock();}
  }catch(error){
    // Validator errors can contain private source text: expose only safe codes.
    const safe=['invalid_request','not_configured','not_ready','state_not_private','source_changed','busy'];
    output={v:1,ok:false,error:safe.includes(error.message)?error.message:'validation_blocked'};
  }
  return ContentService.createTextOutput(JSON.stringify(output)).setMimeType(ContentService.MimeType.JSON);
}
// Manual owner-only bootstrap, never an RPC or public handler. Use the verified
// full-source release baseline, already transferred to restricted Drive.
function setupTripFeed(trip,trustedBaselineFileId){
  feedTrip_(trip);
  const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
  try{
    const props=feedProperties_(),files=JSON.parse(props.getProperty('FEED_FILES')||'{}');
    if(files[trip])throw Error('Feed already initialized; never reset a preservation baseline');
    const baselineFile=DriveApp.getFileById(trustedBaselineFileId);
    const folder=DriveApp.getFolderById(props.getProperty('FEED_STATE_FOLDER'));
    if(baselineFile.getSharingAccess()!==DriveApp.Access.PRIVATE||folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
    const candidate=feedCandidate_(trip,JSON.parse(baselineFile.getBlob().getDataAsString())),now=new Date().toISOString();
    const state={v:1,trip,source:candidate.source,data:candidate.data,revision:candidate.revision,checkedAt:now,changedAt:now,publicFlightDetails:props.getProperty('FEED_PUBLIC_FLIGHT_DETAILS')==='true'};
    TripFeed.response(state,trip);
    const file=folder.createFile('trip-feed-'+trip+'.json',JSON.stringify(state),MimeType.PLAIN_TEXT);
    if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
    files[trip]=file.getId();props.setProperty('FEED_FILES',JSON.stringify(files));
  }finally{lock.releaseLock();}
}
