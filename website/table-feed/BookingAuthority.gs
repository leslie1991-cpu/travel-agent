// Feed/owner-only opt-in. No properties or secrets are installed by this file.
function tableBookingEnabled_(){const mode=PropertiesService.getScriptProperties().getProperty('TABLE_BOOKING_AUTHORITY');if(mode!==null&&mode!==undefined&&mode!==''&&mode!=='sheets'&&mode!=='d1')throw Error('table_booking_config');return mode==='d1';}
function tableBookingRead_(trip,workbook){
 if(!tableBookingEnabled_())return null;
 if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip)||typeof workbook!=='string')throw Error('table_booking_invalid');
 const token=PropertiesService.getScriptProperties().getProperty('TABLE_BOOKING_SOURCE_READ_TOKEN');if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw Error('table_booking_config');
 const response=UrlFetchApp.fetch('https://go.emilie-travel.workers.dev/api/internal/bookings/trips/'+trip+'/source',{method:'get',followRedirects:false,muteHttpExceptions:true,headers:{Accept:'application/json',Authorization:'Bearer '+token}});
 if(response.getResponseCode()!==200)throw Error('table_booking_unavailable');
 const raw=response.getContentText();if(response.getBlob().getBytes().length>33554432)throw Error('table_booking_limit');let value;try{value=JSON.parse(raw);}catch(_){throw Error('table_booking_invalid');}
 TableFeed.bookingVerify(value);if(value.trip!==trip||value.sourceBinding.workbook!==workbook)throw Error('table_booking_stale');return value;
}
