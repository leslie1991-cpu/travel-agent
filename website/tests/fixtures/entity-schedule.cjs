// Synthetic compact source with verified fictional scheduling constraints.
const reader=require('../../scripts/workbook-normalized-reader.cjs'),compact=require('../../scripts/workbook-compact.cjs'),feed=require('../../scripts/entity-table-feed.cjs'),registry=require('../../scripts/registry-trips.cjs'),profiles=require('../../scripts/registry-users.cjs');
const {digest}=require('../../scripts/itinerary-diff.cjs'),book='synthetic-schedule-workbook-12345',now=Date.parse('2026-12-04T01:00:00Z');
function fixture(){
 const rows=require('../test-schedule-source.cjs').fixture(),rulesRow=rows.find(r=>r[11]==='itineraryRules'),rules=JSON.parse(rulesRow[12]);
 for(const stop of rules.scheduling.stops)if(['lunch','dinner'].includes(stop.kind))stop.minimumMinutes=1;
 rulesRow[12]=JSON.stringify(rules);
 const stages=Object.fromEntries(Object.entries(reader.defaultFamilies()).filter(([name])=>!['quizzes','reading'].includes(name)).map(([name,f])=>[name,f.prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
 const e={v:2,sourceFormat:feed.format,trip:'example',workbook:book,retrievedAt:new Date(now).toISOString(),manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables,registryTrips:[registry.headers,['EX','Example','示例','2099-01-01','2099-01-03','Upcoming','Sheet linked',book,'','example','🇯🇵','Asia/Tokyo','','trip']],sharedProfiles:{Users:[profiles.headers.Users],'Profile media':[profiles.headers['Profile media']]},linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])};
 return {e,physical:packed.sheets};
}
module.exports={fixture,book,now};
