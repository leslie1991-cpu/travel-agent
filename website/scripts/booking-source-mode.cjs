'use strict';

function parseBookingSourceMode(raw) {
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
function resolveBookingSourceMode(raw,trip) {
  const config=parseBookingSourceMode(raw);
  if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw Error('table_booking_invalid');
  // A legacy global opt-in must never route native China through typed archives.
  if(config.legacy==='d1'){
    if(trip==='china')throw Error('table_booking_config');
    return 'd1';
  }
  if(config.legacy===null&&!['japan','china','penang7'].includes(trip))throw Error('table_booking_invalid');
  return Object.prototype.hasOwnProperty.call(config.trips,trip)?config.trips[trip]:'sheets';
}

module.exports={parseBookingSourceMode,resolveBookingSourceMode};
