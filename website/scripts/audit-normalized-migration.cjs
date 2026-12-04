// Read-only assessment of the simplified trip-table contract against a full trip.
// Existing typed source staging remains the lossless evidence format. This audit
// never treats that evidence archive as a completed normalized-table migration.
const assert=require('node:assert/strict');
const {inventory}=require('./workbook-contract.cjs');
const {importTrip}=require('./import-website-data.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {projectExport}=require('./export-policy.cjs');
const {ownership}=require('./trip-template-contract.cjs');
const catalog=require('./workbook-field-catalog.json');
const aliases={'Trip Settings':'Trip setup',Participants:'Participants'};
const external=new Set(['Finance Source','Source Layout','Schedule Aliases']);
function audit(rows,trip,options={}){
 const full=inventory(rows,trip,{includePublicFlightDetails:options.includePublicFlightDetails===true});
 const source=importTrip(rows,trip),contract=ownership(),counts=new Map();
 for(const node of full.nodes){
  const target=aliases[node.target]??node.target;
  let status,reason;
  if(node.role==='source-only'){
   status='private-contract-required';reason='Retain source-only metadata with a private owner and explicit public exclusion; no such production column mapping is implemented.';
  }else if(node.role==='finance-query'){
   status='finance-binding-required';reason='Retain the original finance query and evaluated link; the dummy Finance tab is documentation, not an expenditure reader.';
  }else if(external.has(node.target)){
   status='source-alias-review';reason='Resolve source layout, derived clocks and retained distinct overrides without introducing a second editable authority.';
  }else if(contract.tables[target]?.role==='authoritative'){
   status='partial-columns';reason='A table exists, but the complete field-to-column/entity mapping and full-trip compiler parity are not implemented.';
  }else{
   status='contract-extension-required';reason='The current normalized template has no authoritative table contract for this field family.';
  }
  const key=JSON.stringify([node.target,target,status]);let item=counts.get(key);
  if(!item){item={owner:node.target,proposedTable:target,status,reason,nodes:0,terminals:0,fields:new Set()};counts.set(key,item);}
  item.nodes++;if(!['object','array'].includes(node.type))item.terminals++;item.fields.add(node.contract);
 }
 const families=[...counts.values()].map(({fields,...item})=>({...item,fields:[...fields].sort()})).sort((a,b)=>a.owner.localeCompare(b.owner));
 const publicSource=projectExport({trips:{[trip]:source}});
 const cards=[...Object.values(source.sections.route??{}).flatMap(r=>r.stops??[])];
 const stats={
  days:source.days.length,sourceStops:source.days.reduce((n,d)=>n+d.stops.length,0),routeCards:cards.length,
  journeys:Object.values(source.sections.route??{}).reduce((n,r)=>n+(r.journey?.length??0),0),
  richGuides:cards.filter(c=>c.guide).length,media:Object.keys(source.images).length,
  flights:source.sections.bookings?.flights?.length??0,
  passengers:(source.sections.bookings?.flights??[]).reduce((n,f)=>n+(f.travellers?.length??0),0),
  stays:Object.keys(source.sections.stays??{}).length,
  bookingChecklist:source.sections.bookingChecklist?.items?.length??0,
  quizBanks:(source.sections.overview?.quiz?1:0)+Object.keys(source.sections.quiz??{}).length,
  quizQuestions:(source.sections.overview?.quiz?.questions?.length??0)+Object.values(source.sections.quiz??{}).reduce((n,q)=>n+(q.questions?.length??0),0),
  planning:source.sections.planning?.items?.length??0,
 };
 assert.equal(families.reduce((n,f)=>n+f.nodes,0),full.nodes.length,'Unclassified migration fields');
 assert.equal(families.reduce((n,f)=>n+f.terminals,0),full.counts.terminals,'Unclassified migration values');
 // Catalog coverage is intentionally broader than one trip's current records:
 // absent seat layouts, deferred plans or private receipts still need a mapping
 // before the generic production contract can claim complete support.
 const requiredFamilies=[...new Set(Object.values(catalog.fields).map(([owner])=>owner))].sort();
 return {
  v:1,trip,sourceRevision:digest(rows),sourceModelRevision:digest(source),publicRevision:digest(publicSource),
  templateRevision:digest(contract),catalogRevision:full.catalogRevision,
  counts:{...stats,sourceCells:full.counts.cells,sourceNodes:full.counts.nodes,sourceTerminals:full.counts.terminals,
   distinctDisplayOverrides:full.counts.distinctOverrides},
  families,requiredFamilies,
  absentFamilies:requiredFamilies.filter(owner=>!families.some(f=>f.owner===owner)),
  preservedByAudit:true,normalizedMigrationComplete:false,cutoverReady:false,
  remaining:['full-field-column-and-identity-mappings','distinct-override-resolution','full-normalized-reader',
   'full-source-and-public-parity','original-finance-formula-binding','coordinated-reader-writer-cutover',
   'authenticated-google-write-and-readback','automatic-sheet-refresh','browser-and-release-gates'],
  scope:'Read-only gap audit; no conversion, source writes, raw source values, source-version switch or deployment.',
 };
}
function verify(report,rows,trip,options={}){
 assert.equal(report.trip,trip,'Wrong migration trip');
 assert.equal(report.sourceRevision,digest(rows),'Source changed since normalized migration audit');
 const candidate=audit(rows,trip,options);
 assert.equal(digest(candidate),digest(report),'Normalized migration audit was modified or template changed');return candidate;
}
module.exports={audit,verify};
