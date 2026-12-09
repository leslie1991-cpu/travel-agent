// Blank production authoring structure, not a populated or renderable trip.
// Registry metadata/profiles stay shared; no demo content or source pins are used.
const assert=require('node:assert/strict');
const reader=require('./workbook-normalized-reader.cjs');
const compact=require('./workbook-compact.cjs');
const profiles=require('./registry-users.cjs');
const formatting=require('./workbook-format-plan.cjs');
const registry=require('./registry-sheet.cjs');
const trips=require('./registry-trips.cjs');
const registryImporter=require('./import-website-data.cjs');
const keys=['slug','code','name','nameZh','start','end','timezone','flag','participants'];
const provisioningTag='blank-compact-trip-v1';
function date(value){
 assert.ok(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value),'Expected ISO calendar date');
 const instant=Date.parse(value+'T00:00:00Z');
 assert.ok(Number.isFinite(instant)&&new Date(instant).toISOString().slice(0,10)===value,'Invalid calendar date');
 return instant;
}
function validateSpec(spec){
 assert.ok(spec&&typeof spec==='object'&&!Array.isArray(spec),'Expected new-trip specification');
 assert.deepEqual(Object.keys(spec).sort(),keys.slice().sort(),'Unknown or missing new-trip field');
 for(const key of ['slug','code','name','nameZh','timezone'])assert.ok(typeof spec[key]==='string'&&spec[key].trim()===spec[key]&&spec[key].length>0&&spec[key].length<=200&&!/[\x00-\x1f\x7f]/.test(spec[key]),'Invalid new-trip '+key);
 assert.match(spec.slug,/^[a-z][a-z0-9-]{0,79}$/,'Invalid trip slug');
 assert.ok(typeof spec.flag==='string'&&spec.flag.trim()===spec.flag&&spec.flag.length<=16&&!/[\x00-\x1f\x7f]/.test(spec.flag),'Invalid trip flag');
 new Intl.DateTimeFormat('en',{timeZone:spec.timezone});
 const start=date(spec.start),end=date(spec.end);
 assert.ok(end>=start,'Reversed trip dates');
 assert.ok((end-start)/86400000+1<=9999,'Trip calendar exceeds existing table row limit');
 assert.ok(Array.isArray(spec.participants)&&spec.participants.length>0&&spec.participants.length<=5000,'Expected registered participants');
 assert.ok(spec.participants.every(id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(id))&&new Set(spec.participants).size===spec.participants.length,'Invalid or duplicate trip participant');
 // Reuse current Registry identity/reserved-slug rules. This validation-only
 // workbook token is never returned, persisted or treated as an assigned ID.
 registryImporter.readRegistry([['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],[spec.slug,spec.code,spec.name,spec.nameZh,spec.flag,spec.timezone,'unassigned-draft-validation']]);
 return Object.fromEntries(keys.map(key=>[key,key==='participants'?spec[key].slice():spec[key]]));
}
function validate(spec,sharedProfiles){
 const checked=validateSpec(spec),directory=profiles.directory(sharedProfiles);
 for(const id of checked.participants)assert.ok(directory.users.has(id),'Unknown Registry participant: '+id);
 return checked;
}
function midnightUTC(value,timezone){
 const target=date(value),expected=value+'T00:00:00';
 const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const wall=instant=>{
  const parts=Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part=>[part.type,part.value]));
  return parts.year.padStart(4,'0')+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute+':'+parts.second;
 };
 let candidate=target;
 for(let i=0;i<6;i++){
  const current=wall(candidate);if(current===expected)break;
  candidate+=target-Date.parse(current+'Z');
 }
 assert.equal(wall(candidate),expected,'Local midnight does not exist or cannot be resolved');
 // Detect midnight folds as well as gaps instead of silently choosing one
 // occurrence. Nearby offsets cover both sides of a timezone transition.
 const matches=new Set([candidate]);
 for(let hours=-48;hours<=48;hours+=6){
  const probe=target+hours*3600000,offset=Date.parse(wall(probe)+'Z')-probe;
  const alternative=target-offset;if(wall(alternative)===expected)matches.add(alternative);
 }
 assert.equal(matches.size,1,'Ambiguous local midnight');
 return new Date(candidate).toISOString().replace('.000Z','Z');
}
function registryRow(spec,workbookId,now=Date.now()){
 const checked=validateSpec(spec);
 assert.ok(typeof workbookId==='string'&&/^[A-Za-z0-9_-]+$/.test(workbookId),'Invalid trip workbook ID');
 const endExclusive=new Date(date(checked.end)+86400000).toISOString().slice(0,10);
 const startUTC=midnightUTC(checked.start,checked.timezone),endUTC=midnightUTC(endExclusive,checked.timezone);
 const record={...checked,recordType:'draft'};
 const row=[checked.code,checked.name,checked.nameZh,checked.start,checked.end,trips.status(record,now),'Sheet linked',workbookId,'',checked.slug,checked.flag,checked.timezone,'','draft',startUTC,endUTC];
 registry.validate([registry.headers.slice(),row],{now});
 return row;
}
// D1 canonical metadata has fourteen source-owned fields; UTC helper cells
// remain part of the unchanged sixteen-column Sheet authoring contract.
function canonicalRegistryRow(spec,workbookId,now=Date.now()){return registryRow(spec,workbookId,now).slice(0,trips.headers.length);}
function validateCanonicalRegistry(rows,options={}){
 const records=trips.read(rows,options),body=rows.slice(1).filter(row=>row.some(value=>value!==''&&value!=null));
 return records.map((record,index)=>({...record,status:body[index][5]}));
}
function registryFormulas(rowNumber){return registry.formulas(rowNumber);}
function validateRegistry(rows,options={}){return registry.validate(rows,options);}
function prepare(spec,sharedProfiles){
 const checked=validate(spec,sharedProfiles),tables={};
 for(const family of Object.values(reader.defaultFamilies()))for(const [name,header]of Object.entries(family.headers)){
  if(family.optionalTables?.includes(name))continue;
  assert.ok(!Object.hasOwn(tables,name),'Duplicate template table owner');tables[name]=[header.slice()];
 }
 tables.Media=[reader.mediaHeaders.slice()];tables.Participants=[profiles.headers.Participants.slice(),...checked.participants.map((id,index)=>[id,index+1,'planned'])];
 const first=date(checked.start),last=date(checked.end);
 for(let instant=first,number=1;instant<=last;instant+=86400000,number++){
  const value=new Date(instant).toISOString().slice(0,10),row=Array(tables.Days[0].length).fill('');
  row[0]='day-'+value;row[1]=value;row[2]=number;tables.Days.push(row);
 }
 const packed=compact.pack(tables);
 const guide=[
  ['Trip workbook','Draft · content preparation required'],
  ['Trip',checked.code+' · '+checked.name],
  ['Dates',checked.start+' – '+checked.end+' · '+checked.timezone],
  ['Participants',checked.participants.join(', ')],
  ['Metadata owner','The shared Registry owns the trip name, dates, timezone, Users and profile pictures. This summary is read-only.'],
  ['What is ready','The calendar, participant references and standard section headings are prepared. No flights, hotels, activities, meal times or photos have been invented.'],
  ['Edit content','Add prepared records below the exact section headings. Insert rows immediately above the matching End section. Keep stable IDs and column headings intact.'],
  ['Daily plan','Days owns dated summaries and lodging references. Plan owns stops; Event Times and Card Timing own their documented clocks. Add confirmed meals, transport and hotel endpoints before enabling editing.'],
  ['Bookings','Flights and Passengers own verified booking groups, seats and document links. Stays owns hotels, addresses and aggregate stay costs. Bookings owns checklists and restricted evidence records.'],
  ['Food choices','Reuse prepared restaurants through the local-area Food choices sections. Keep lunch and dinner preference histories separate.'],
  ['Reading and quizzes','Reading owns trip articles; Attractions owns guides/highlights; Quiz owns prepared themes and questions.'],
  ['Artwork','Keep files in GitHub. Put asset references, URLs, captions and credits in Media and the relevant artwork/photo sections.'],
  ['Chinese columns','Only columns whose section headings are consistently Chinese are grouped for default collapse. Mixed columns remain visible.'],
  ['Finance','Actual expenditure remains owned by the existing finance query. Hotel booking costs are separate; do not create receipt-based expenditure totals.'],
  ['Website readiness','Draft, not renderable. This workbook has no Source layout, source pin, service endpoint or publication route. Prepare content and validate it before reader enrollment.']
 ];
 const sheets={Start:guide,...packed.sheets},formatOperations=[],columnGroups=[],mixedMandarinColumns=[];
 for(const [name,rows]of Object.entries(sheets)){
  const plan=formatting.plan(name,rows);
  for(const operation of plan.operations)formatOperations.push(operation.type==='freeze'?{...operation,frozen_row_count:1,frozen_column_count:0}:operation);
  for(const group of plan.groups)columnGroups.push({...group,collapsed:true});
  for(const column of plan.mixed)mixedMandarinColumns.push({sheet_title:name,column});
 }
 return {v:1,provisioningTag,state:'draft',renderable:false,spec:checked,
  summary:{state:'draft',renderable:false,slug:checked.slug,code:checked.code,name:checked.name,nameZh:checked.nameZh,start:checked.start,end:checked.end,timezone:checked.timezone,dayCount:tables.Days.length-1,participantCount:checked.participants.length,logicalTableCount:Object.keys(tables).length,compactTabCount:Object.keys(packed.sheets).length,missing:['Prepared itinerary and bookings','Daily city labels, meals and hotel endpoints','Validated source layout and reader enrollment']},
  tables,physical:packed.physical,sections:packed.sections,sheets,formatOperations,columnGroups,mixedMandarinColumns,readOnlySheets:['Start']};
}
module.exports={prepare,validate,registryRow,canonicalRegistryRow,validateCanonicalRegistry,canonicalRegistryHeaders:trips.headers,registryFormulas,validateRegistry,registryHeaders:registry.headers,midnightUTC,provisioningTag};
