// Feed/owner-only opt-in. No properties or secrets are installed by this file.
function tableBookingParseMode_(raw) {
  if(raw===null||raw===undefined||raw===''||raw==='sheets')return {v:1,trips:{},legacy:'sheets'};
  if(raw==='d1')return {v:1,trips:{},legacy:'d1'};
  let value=raw;
  if(typeof raw==='string'){try{value=JSON.parse(raw);}catch(_){throw Error('table_booking_config');}}
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||!Object.prototype.hasOwnProperty.call(value,'v')||!Object.prototype.hasOwnProperty.call(value,'trips')||value.v!==1)throw Error('table_booking_config');
  const trips=value.trips;
  if(!trips||typeof trips!=='object'||Array.isArray(trips))throw Error('table_booking_config');
  const selected={};
  for(const trip of Object.keys(trips)){
    if(!['japan','china','penang7'].includes(trip)||!['sheets','d1','native'].includes(trips[trip]))throw Error('table_booking_config');
    if(trip==='china'&&trips[trip]==='d1')throw Error('table_booking_config');
    selected[trip]=trips[trip];
  }
  return {v:1,trips:selected,legacy:null};
}
function tableBookingResolveMode_(raw,trip) {
  const config=tableBookingParseMode_(raw);
  if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw Error('table_booking_invalid');
  // A legacy global opt-in must never route native China through typed archives.
  if(config.legacy==='d1'){
    if(trip==='china')throw Error('table_booking_config');
    return 'd1';
  }
  if(config.legacy===null&&!['japan','china','penang7'].includes(trip))throw Error('table_booking_invalid');
  return Object.prototype.hasOwnProperty.call(config.trips,trip)?config.trips[trip]:'sheets';
}
function tableBookingRead_(trip,workbook){
 const mode=tableBookingResolveMode_(PropertiesService.getScriptProperties().getProperty('TABLE_BOOKING_AUTHORITY'),trip);
 if(mode==='native')throw Error('table_booking_native');
 if(mode==='sheets')return null;
 if(typeof workbook!=='string')throw Error('table_booking_invalid');
 const token=PropertiesService.getScriptProperties().getProperty('TABLE_BOOKING_SOURCE_READ_TOKEN');if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw Error('table_booking_config');
 const response=UrlFetchApp.fetch('https://go.emilie-travel.workers.dev/api/internal/bookings/trips/'+trip+'/source',{method:'get',followRedirects:false,muteHttpExceptions:true,headers:{Accept:'application/json',Authorization:'Bearer '+token}});
 if(response.getResponseCode()!==200)throw Error('table_booking_unavailable');
 const raw=response.getContentText();if(response.getBlob().getBytes().length>33554432)throw Error('table_booking_limit');let value;try{value=JSON.parse(raw);}catch(_){throw Error('table_booking_invalid');}
 TableFeed.bookingVerify(value);if(value.trip!==trip||value.sourceBinding.workbook!==workbook)throw Error('table_booking_stale');return value;
}
