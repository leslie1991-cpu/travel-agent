const transactions=require('./schedule-transactions.cjs');
const sameDay=require('./schedule-source.cjs'),flexible=require('./schedule-flex.cjs');
function factory(trip,policy=false,now=Date.now()){
 const legacy=sameDay.factory(trip,policy,now);
 const adapter=rows=>{const declarations=rows.filter(row=>row[11]==='itineraryRules');const routes=declarations.length===1&&JSON.parse(declarations[0][12]).schedulingRoutes;return routes?flexible.factory(trip,policy,now):legacy;};
 return {describe:rows=>adapter(rows).describe(rows),prepare:(rows,operations)=>adapter(rows).prepare(rows,operations),validate:(before,after)=>adapter(before).validate(before,after),validateUndo:(before,after,original)=>adapter(before).validateUndo(before,after,original)};
}
const {digest}=require('./itinerary-diff.cjs');
module.exports={run:transactions.run,cancel:transactions.cancel,validRecord:transactions.validRecord,factory,digest};
