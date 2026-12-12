// A deployment-owned, explicit narrow write scope. This is not source evidence,
// authentication from a selected profile, or permission to edit arbitrary fields.
const slug=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)&&!['constructor','prototype'].includes(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>object(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
const check=v=>{if(!v)throw Error('trip_schedule_not_configured');};
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
function parsePolicy(raw){
 if(raw===undefined)return freeze({v:1,trips:{},historicalTrips:[]});
 let value;try{value=JSON.parse(raw);}catch{check(false);}
 check(exact(value,['v','trips','historicalTrips'])&&value.v===1&&object(value.trips));
 check(Object.keys(value.trips).length<=20&&Object.keys(value.trips).every(slug));
 const historical=value.historicalTrips;
 check(Array.isArray(historical)&&historical.length<=20&&historical.every(slug)&&new Set(historical).size===historical.length);
 for(const [trip,scope]of Object.entries(value.trips)){
  check(exact(scope,['mode','ids'])&&['active','inactive'].includes(scope.mode)&&Array.isArray(scope.ids)&&scope.ids.length<=100&&scope.ids.every(slug)&&new Set(scope.ids).size===scope.ids.length);
  if(scope.mode==='active')check(historical.includes(trip)&&scope.ids.length>0);
 }
 return freeze(value);
}
export const tripSchedulePolicy=env=>parsePolicy(env.TRIP_SCHEDULE_D1);
// Malformed optional timing configuration fails closed without changing v1.
export function tripScheduleTimingPolicy(env){try{return parsePolicy(env.TRIP_SCHEDULE_TIMING_D1);}catch{return parsePolicy(undefined);}}
export function tripScheduleCapability(policy,trip,nativeActive,timingPolicy=null){
 const scope=Object.hasOwn(policy.trips,trip)?policy.trips[trip]:null;
 if(nativeActive!==true||scope?.mode!=='active')return null;
 const timing=timingPolicy?.trips?.[trip];
 return{v:timing?.mode==='active'?2:1,mode:'active',endpoint:'/api/trips/'+trip+'/schedule',ids:scope.ids.slice(),...(timing?.mode==='active'?{time:{v:1,ids:timing.ids.slice(),maxOperations:16,choices:true,preview:true,undo:true}}:{})};
}
