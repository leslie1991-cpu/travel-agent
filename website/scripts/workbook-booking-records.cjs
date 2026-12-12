// Explicit booking/checklist/deferred entities. Private receipt/payment columns
// are preservation-only source records, never an alternate expenditure source.
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {inventory}=require('./workbook-contract.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {shapes}=require('./website-schema.cjs');
const {sourceFields}=require('./source-metadata.cjs');
const field=(label,type='text')=>({label,type});
const maps={
 'Booking Hotel':{address:field('Address'),addressZh:field('地址'),breakfast:field('Breakfast'),breakfastZh:field('早餐'),cancellation:field('Cancellation'),cancellationZh:field('取消政策'),checkIn:field('Check-in'),checkInZh:field('入住'),checkOut:field('Check-out'),checkOutZh:field('退房'),dates:field('Dates','dates'),name:field('Hotel name'),nameZh:field('酒店名称'),phone:field('Phone'),phoneHref:field('Phone URL'),voucher:field('Voucher URL')},
 'Hotel Private':{roomCount:field('Rooms','number'),roomType:field('Room type'),totalPaid:field('Total paid','number'),currency:field('Currency'),paymentMethod:field('Payment method')},
 'Booking Documents':{name:field('Name','union'),url:field('URL'),status:field('Status'),category:field('Category')},
 'Booking Receipts':{bookingCode:field('Booking reference'),currency:field('Currency'),total:field('Total','number'),baseFare:field('Base fare','number'),taxes:field('Taxes','number'),processingFee:field('Processing fee','number'),changeFee:field('Change fee','number'),status:field('Status'),source:field('Source'),receipt:field('Receipt URL'),bookingDate:field('Booking date'),balanceDue:field('Balance due','number'),fare:field('Fare'),seatFees:field('Seat fees','number'),miles:field('Miles','number'),milesDiscount:field('Miles discount','number')},
 'Checklist':{asOf:field('As of'),windowDatesAreEstimates:field('Estimated dates','boolean'),releaseRulesChecked:field('Release rules checked'),recordLinks:field('Record links')},
 'Checklist Items':{id:field('Item key'),category:field('Category'),name:field('Name','pair'),date:field('Date'),status:field('Status'),bookingOpens:field('Booking opens'),notes:field('Notes','pair'),bookingUrl:field('Booking URL'),releaseRule:field('Release rule'),releaseTimeZone:field('Time zone'),releaseTime:field('Release time'),releaseTimeSingapore:field('Singapore release time'),releaseRuleVerified:field('Release verified','boolean'),releaseSource:field('Release source'),releaseTimeLookup:field('Release lookup URL'),bookingRequired:field('Booking required','boolean'),passengerCount:field('Passenger count','number'),travellers:field('Travellers','number'),deadline:field('Deadline'),paymentStatus:field('Payment status'),confirmationReference:field('Confirmation reference'),paymentDue:field('Payment due')},
 'Checklist Records':{kind:field('Kind'),date:field('Date'),number:field('Flight number'),stay:field('Stay key')},
 'Checklist Documents':{name:field('Name','pair'),url:field('URL'),status:field('Status')},
 'Checklist Restaurants':{name:field('Name','pair'),address:field('Address','union'),hours:field('Hours','union'),priceNote:field('Price note','union'),website:field('Website'),source:field('Source URL'),maps:field('Map URL'),phone:field('Phone'),notes:field('Notes','pair'),dinnerBudgetJPY:field('Budget JPY','range'),budgetBasis:field('Budget basis','union'),tabelogUrl:field('Tabelog URL'),reservationPolicy:field('Reservation policy','pair'),checked:field('Checked'),tabelogRating:field('Rating','number'),tabelogReviewCount:field('Review count','number'),reservationUrl:field('Reservation URL')},
 'Planning Items':{id:field('Planning key'),name:field('Name','pair'),status:field('Status'),reason:field('Reason','pair'),sourceId:field('Source stop ID'),proposedDate:field('Proposed date')},
 'Deferred Items':{id:field('Deferred key'),name:field('Name','pair'),status:field('Status'),notes:field('Notes','pair'),proposedDate:field('Proposed date'),sourceId:field('Source stop ID')}
};
const roots={
 'Booking Hotel':['Record ID'],'Hotel Private':['Record ID'],
 'Booking Documents':['Document row ID','Order'],'Booking Receipts':['Receipt row ID','Order'],
 Checklist:['Record ID'],'Checklist Items':['Item row ID','Order'],'Checklist Records':['Item row ID'],
 'Checklist Documents':['Document row ID','Item row ID','Order'],'Checklist Restaurants':['Restaurant row ID','Item row ID','Order'],
 'Planning Items':['Planning row ID','Order'],'Deferred Items':['Deferred row ID','Date','Order']
};
const columns=map=>Object.values(map).flatMap(({label,type})=>['pair','union'].includes(type)?[label,label+' (中文)']:type==='range'?[label+' min',label+' max']:[label]);
const headers=Object.fromEntries(Object.entries(maps).map(([table,map])=>[table,[...roots[table],...columns(map)]]));
Object.assign(headers,{
 'Hotel Requests':['Request row ID','Order','Request'],
 'Receipt Payments':['Payment row ID','Receipt row ID','Order','Amount'],
 'Receipt Inclusions':['Inclusion row ID','Receipt row ID','Order','Description'],
 'Checklist Categories':['Category row ID','Order','Category'],
 'Checklist Rules':['Rule row ID','Rule','Order','Status'],
 'Planning Sources':['Source row ID','Planning row ID','Order','URL'],
 'Deferred Sources':['Source row ID','Deferred row ID','Order','URL']
});
const kind=v=>v===null?'null':Array.isArray(v)?'array':typeof v;
const types=obj=>Object.fromEntries(Object.entries(obj).map(([key,value])=>[key,kind(value)]));
function coverage(){
 const exact=(actual,expected)=>assert.ok(isDeepStrictEqual(actual.slice().sort(),expected.split(' ').sort()),'Review explicit booking entity field coverage');
 exact(['hotel','flights','documents','trains'],shapes.bookings);
 exact(Object.keys(maps['Booking Hotel']),shapes['bookings.hotel']);
 exact([...Object.keys(maps['Hotel Private']),'specialRequests'],Object.keys(sourceFields['bookings.hotel']).join(' '));
 exact(['paymentReceipts'],Object.keys(sourceFields.bookings).join(' '));
 for(const [table,path,children]of [['Booking Documents','bookings.documents[]',[]],['Checklist','bookingChecklist',['items','categoryOrder','completionRules']],['Checklist Items','bookingChecklist.items[]',['record','documents','restaurantOptions']],['Checklist Records','bookingChecklist.items[].record',['id']],['Checklist Documents','bookingChecklist.items[].documents[]',[]],['Checklist Restaurants','bookingChecklist.items[].restaurantOptions[]',[]],['Planning Items','planning.items[]',['sources']],['Deferred Items','route.pendingAlternatives[]',['sources']]])exact([...Object.keys(maps[table]),...children],shapes[path]);
 exact(['exclude','separate','confirmed'],shapes['bookingChecklist.completionRules']);exact(['items'],shapes.planning);
}
function encode(obj,map){return Object.entries(map).flatMap(([key,{type}])=>{
 const value=obj[key],width=['pair','union','range'].includes(type)?2:1;if(value==null)return Array(width).fill('');
 if(type==='dates'){assert.ok(typeof value==='string'||Array.isArray(value)&&value.every(v=>typeof v==='string'&&v.length>0&&!/[\r\n]/.test(v)),'Unsupported hotel date list');return [Array.isArray(value)?value.join('\n'):value];}
 if(['pair','union'].includes(type)){assert.ok(type==='union'&&typeof value==='string'||Array.isArray(value)&&value.length===2&&value.every(v=>typeof v==='string'),'Unsupported booking bilingual shape');return Array.isArray(value)?value:[value,''];}
 if(type==='range'){assert.ok(Array.isArray(value)&&value.length===2&&value.every(Number.isFinite),'Unsupported booking numeric range');return value;}
 assert.ok(type==='number'?typeof value==='number'&&Number.isFinite(value):type==='boolean'?typeof value==='boolean':typeof value==='string','Unsupported booking scalar shape: '+key);return [type==='boolean'?(value?'yes':'no'):value];
});}
function number(value){if(typeof value==='string'&&(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)||value===String(Number(value))))value=Number(value);assert.ok(typeof value==='number'&&Number.isFinite(value),'Expected finite booking number');return value;}
function decode(row,map,fields){const out={};for(const [key,{label,type}]of Object.entries(map)){
 const cols=['pair','union'].includes(type)?[label,label+' (中文)']:type==='range'?[label+' min',label+' max']:[label],values=cols.map(c=>row[c]),blank=values.every(v=>v==='');
 if(blank&&!Object.hasOwn(fields,key))continue;if(blank&&fields[key]==='null'){out[key]=null;continue;}
 if(type==='dates'){assert.equal(typeof values[0],'string','Expected hotel date text');out[key]=fields[key]==='array'?(values[0]===''?[]:values[0].split('\n')):values[0];}
 else if(type==='number')out[key]=number(values[0]);
 else if(type==='range'){assert.ok(values.every(v=>v!==''),'Incomplete booking numeric range');out[key]=values.map(number);}
 else if(type==='boolean'){assert.ok(['yes','no'].includes(values[0]),'Expected yes/no booking flag');out[key]=values[0]==='yes';}
 else if(['pair','union'].includes(type)){assert.ok(values.every(v=>typeof v==='string'),'Expected booking text cells');if(type==='union'&&fields[key]==='string'){assert.equal(values[1],'','Explicit bilingual conversion required');out[key]=values[0];}else out[key]=values;}
 else{assert.equal(typeof values[0],'string','Expected booking text');out[key]=values[0];}
 }return out;}
function prepare(rows,trip,{storedAssetPaths}={}){
 coverage();inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
 const tables=Object.fromEntries(Object.entries(headers).map(([n,h])=>[n,[h.slice()]])),bindings={sections:{},tables:Object.fromEntries(Object.keys(headers).map(n=>[n,{}]))};
 function add(table,id,prefix,obj,meta={}){bindings.tables[table][id]={fields:types(obj),...meta};tables[table].push([...prefix,...(maps[table]?encode(obj,maps[table]):[])]);}
 function strings(table,list,parent,valueColumn){for(const [i,value]of (list??[]).entries()){assert.equal(typeof value,'string','Expected booking source text list');const id=parent+'-'+table.toLowerCase().replaceAll(' ','-')+'-'+(i+1);add(table,id,table==='Hotel Requests'||table==='Checklist Categories'?[id,i+1,value]:[id,parent,i+1,value],{}, {parent,order:i+1,valueColumn});}}
 for(const [r,row]of rows.entries())if(r&&(['bookings','bookingChecklist','planning'].includes(row[11])||/^route \d{4}-\d\d-\d\d$/.test(String(row[11])))){
  const section=row[11],config=JSON.parse(row[12]);if(section.startsWith('route ')&&!Object.hasOwn(config,'pendingAlternatives'))continue;
  bindings.sections[section]={row:r,fields:types(config)};
  if(section==='bookings'){
   if(config.hotel!=null){add('Booking Hotel','hotel',['hotel'],config.hotel);add('Hotel Private','hotel',['hotel'],config.hotel);strings('Hotel Requests',config.hotel.specialRequests,'hotel','Request');}
   for(const [i,doc]of (config.documents??[]).entries())add('Booking Documents','document-'+(i+1),['document-'+(i+1),i+1],doc,{order:i+1});
   for(const [i,receipt]of (config.paymentReceipts??[]).entries()){assert.ok(Object.keys(receipt).every(k=>Object.hasOwn(maps['Booking Receipts'],k)||['approvedPayments','includes'].includes(k)),'Review unmapped source receipt field');const id='receipt-'+(i+1);add('Booking Receipts',id,[id,i+1],receipt,{order:i+1});for(const [p,amount]of (receipt.approvedPayments??[]).entries()){assert.ok(Number.isFinite(amount),'Invalid receipt payment');const pid=id+'-payment-'+(p+1);add('Receipt Payments',pid,[pid,id,p+1,amount],{},{parent:id,order:p+1});}strings('Receipt Inclusions',receipt.includes,id,'Description');}
  }else if(section==='bookingChecklist'){
   add('Checklist','checklist',['checklist'],config);strings('Checklist Categories',config.categoryOrder,'checklist','Category');
   for(const rule of ['exclude','separate','confirmed'])for(const [i,status]of (config.completionRules?.[rule]??[]).entries()){const id='rule-'+rule+'-'+(i+1);add('Checklist Rules',id,[id,rule,i+1,status],{},{rule,order:i+1});}
   for(const [i,item]of config.items.entries()){
    const id='checklist-'+digest(item.id).slice(0,16);add('Checklist Items',id,[id,i+1],item,{order:i+1});
    if(item.record!=null)add('Checklist Records',id,[id],item.record,{parent:id});
    for(const [n,doc]of (item.documents??[]).entries()){const did=id+'-document-'+(n+1);add('Checklist Documents',did,[did,id,n+1],doc,{parent:id,order:n+1});}
    for(const [n,restaurant]of (item.restaurantOptions??[]).entries()){const rid=id+'-restaurant-'+(n+1);add('Checklist Restaurants',rid,[rid,id,n+1],restaurant,{parent:id,order:n+1});}
   }
   bindings.sections[section].completionRules=config.completionRules==null?kind(config.completionRules):types(config.completionRules);
  }else{
   const deferred=section.startsWith('route '),field=deferred?'pendingAlternatives':'items',table=deferred?'Deferred Items':'Planning Items',sources=deferred?'Deferred Sources':'Planning Sources',date=deferred?section.slice(6):null;
   for(const [i,item]of (config[field]??[]).entries()){const id=(deferred?'deferred-':'planning-')+digest([section,item.id]).slice(0,16);add(table,id,deferred?[id,date,i+1]:[id,i+1],item,{section,order:i+1});strings(sources,item.sources,id,'URL');}
  }
 }
 const trains=require('./workbook-trains.cjs').prepare(rows);if(trains){bindings.trains=trains.binding;Object.assign(tables,trains.tables);}
 return {version:1,scope:'booking-record-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
// Explicitly returns only owned section fields; flights, stays and finance never
// enter this decoder. It can be reused by a standalone normalized source reader.
function decodeTables(stage){
 assert.ok(stage&&stage.version===1&&stage.scope==='booking-record-table-staging','Unsupported booking source contract');
 const trainHeaders=stage.bindings.trains?require('./workbook-trains.cjs').headers:{},allHeaders={...headers,...trainHeaders},trainData=stage.bindings.trains?require('./workbook-trains.cjs').decode(stage.bindings.trains,stage.tables):null;
 assert.ok(isDeepStrictEqual(Object.keys(stage.tables).sort(),Object.keys(allHeaders).sort()),'Unexpected booking tables');
 assert.ok(isDeepStrictEqual(Object.keys(stage.bindings.tables).sort(),Object.keys(headers).sort()),'Unexpected booking entity bindings');
 const data={},original={};for(const [table,header]of Object.entries(headers)){
  const values=stage.tables[table];assert.ok(Array.isArray(values)&&values.length<=20000,'Invalid booking table');assert.ok(isDeepStrictEqual(values[0],header),'Unexpected booking columns');const seen=new Set();
  data[table]=values.slice(1).map(cells=>{assert.ok(Array.isArray(cells)&&cells.length<=header.length&&cells.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid booking cells');const row=Object.fromEntries(header.map((k,c)=>[k,cells[c]??''])),id=row[header[0]],binding=stage.bindings.tables[table][id];assert.ok(binding&&!seen.has(id),'Unexpected/duplicate booking identity');seen.add(id);
   if(Object.hasOwn(row,'Order'))assert.equal(String(row.Order),String(binding.order),'Booking entity reordering requires coordinated references');
   if(Object.hasOwn(row,'Item row ID')&&header[0]!=='Item row ID')assert.equal(row['Item row ID'],binding.parent,'Reassigned checklist child');
   for(const col of ['Receipt row ID','Planning row ID','Deferred row ID'])if(header[0]!==col&&Object.hasOwn(row,col))assert.equal(row[col],binding.parent,'Reassigned booking source child');
   if(table==='Checklist Rules')assert.equal(row.Rule,binding.rule,'Unknown/reassigned checklist completion rule');
   if(table==='Deferred Items')assert.equal(row.Date,binding.section.slice(6),'Deferred day changes require coordinated scheduling');
   return row;
  });assert.ok(isDeepStrictEqual([...seen].sort(),Object.keys(stage.bindings.tables[table]).sort()),'Missing/unexpected booking entity');original[table]=new Map(data[table].map(row=>[row[header[0]],row]));
 }
 const rows=(table,parent,parentColumn)=>data[table].filter(r=>parent===undefined||r[parentColumn]===parent).sort((a,b)=>Number(a.Order??1)-Number(b.Order??1));
 const obj=(table,row)=>decode(row,maps[table],stage.bindings.tables[table][row[headers[table][0]]].fields);
 const result={};
 const preserve=(target,key,list,fields)=>{if(list.length||Object.hasOwn(fields,key))target[key]=!list.length&&fields[key]==='null'?null:list;};
 const list=(table,parent,parentColumn,valueColumn)=>rows(table,parent,parentColumn).map(r=>r[valueColumn]);
 for(const [section,binding]of Object.entries(stage.bindings.sections)){
  const fields=binding.fields,output={};
  if(section==='bookings'){
   const hotel=original['Booking Hotel'].get('hotel');if(hotel){output.hotel={...obj('Booking Hotel',hotel),...obj('Hotel Private',original['Hotel Private'].get('hotel'))};preserve(output.hotel,'specialRequests',list('Hotel Requests',undefined,undefined,'Request'),stage.bindings.tables['Hotel Private'].hotel.fields);}else if(Object.hasOwn(fields,'hotel'))output.hotel=null;
   preserve(output,'documents',rows('Booking Documents').map(r=>obj('Booking Documents',r)),fields);
   if(trainData?.present)output.trains=trainData.trains;
   preserve(output,'paymentReceipts',rows('Booking Receipts').map(r=>{const id=r['Receipt row ID'],receipt=obj('Booking Receipts',r),fields=stage.bindings.tables['Booking Receipts'][id].fields;preserve(receipt,'approvedPayments',rows('Receipt Payments',id,'Receipt row ID').map(r=>number(r.Amount)),fields);preserve(receipt,'includes',list('Receipt Inclusions',id,'Receipt row ID','Description'),fields);return receipt;}),fields);
  }else if(section==='bookingChecklist'){
   Object.assign(output,obj('Checklist',original.Checklist.get('checklist')));
   preserve(output,'categoryOrder',list('Checklist Categories',undefined,undefined,'Category'),fields);
   if(Object.hasOwn(fields,'completionRules')){if(fields.completionRules==='null')output.completionRules=null;else{output.completionRules={};for(const rule of ['exclude','separate','confirmed'])preserve(output.completionRules,rule,data['Checklist Rules'].filter(r=>r.Rule===rule).sort((a,b)=>Number(a.Order)-Number(b.Order)).map(r=>r.Status),binding.completionRules);}}
   output.items=rows('Checklist Items').map(r=>{const id=r['Item row ID'],item=obj('Checklist Items',r),fields=stage.bindings.tables['Checklist Items'][id].fields,record=original['Checklist Records'].get(id);if(record){item.record=obj('Checklist Records',record);if(item.record.kind==='train'){assert.ok(trainData&&Object.hasOwn(trainData.links,id),'Missing train checklist identity');item.record.id=trainData.links[id];}}else if(Object.hasOwn(fields,'record'))item.record=null;preserve(item,'documents',rows('Checklist Documents',id,'Item row ID').map(r=>obj('Checklist Documents',r)),fields);preserve(item,'restaurantOptions',rows('Checklist Restaurants',id,'Item row ID').map(r=>obj('Checklist Restaurants',r)),fields);return item;});
  }else{const deferred=section.startsWith('route '),table=deferred?'Deferred Items':'Planning Items',sourceTable=deferred?'Deferred Sources':'Planning Sources',key=deferred?'pendingAlternatives':'items';const items=rows(table).filter(r=>stage.bindings.tables[table][r[headers[table][0]]].section===section).map(r=>{const id=r[headers[table][0]],item=obj(table,r),fields=stage.bindings.tables[table][id].fields;preserve(item,'sources',list(sourceTable,id,headers[sourceTable][1],'URL'),fields);return item;});preserve(output,key,items,fields);}
  result[section]=output;
 }
 return result;
}
function compile(stage,rows,trip){
 assert.ok(isDeepStrictEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort()),'Unexpected booking envelope');assert.equal(stage.version,1);assert.equal(stage.scope,'booking-record-table-staging');assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since booking staging');
 const baseline=prepare(rows,trip);assert.ok(isDeepStrictEqual(stage.bindings,baseline.bindings),'Booking bindings changed');assert.ok(isDeepStrictEqual(Object.keys(stage.tables).sort(),Object.keys(baseline.tables).sort()),'Unexpected booking tables');
 // Lock actual source identities, record references and day anchors. Readable
 // status/prose/links can change; references cannot silently strand bookings.
 for(const [table,fields]of [['Booking Hotel',['Hotel name']],['Booking Receipts',['Booking reference']],['Checklist Items',['Item key','Date']],['Checklist Records',['Kind','Date','Flight number','Stay key']],['Planning Items',['Planning key','Source stop ID']],['Deferred Items',['Deferred key','Source stop ID']]]){
  const header=headers[table],original=new Map(baseline.tables[table].slice(1).map(r=>[r[0],r]));for(const row of stage.tables[table].slice(1)){const prior=original.get(row[0]);if(!prior)continue;for(const field of fields)assert.ok(isDeepStrictEqual(row[header.indexOf(field)]??'',prior[header.indexOf(field)]??''),'Booking identity/anchor changes require coordinated references');}
 }
 if(stage.bindings.trains){const header=require('./workbook-trains.cjs').headers['Train Records'],original=new Map(baseline.tables['Train Records'].slice(1).map(r=>[r[0],r]));for(const row of stage.tables['Train Records'].slice(1)){const prior=original.get(row[0]);if(prior)for(const field of ['id','date','journeyId','sourceId'])assert.equal(row[header.indexOf(field)]??'',prior[header.indexOf(field)]??'','Train identity/anchor changes require coordinated references');}}
 const decoded=decodeTables(stage),next=structuredClone(rows);
 for(const [section,patch]of Object.entries(decoded)){const r=stage.bindings.sections[section].row,config=JSON.parse(rows[r][12]),before=structuredClone(config);Object.assign(config,patch);if(!isDeepStrictEqual(before,config))next[r][12]=JSON.stringify(config);}
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function patches(stage){
 return Object.entries(decodeTables(stage)).flatMap(([section,fields])=>Object.entries(fields).map(([field,value])=>({row:stage.bindings.sections[section].row,path:[field],value})));
}
function structure(stage){
 // Only presence/type/reference metadata and headers survive; every editable
 // booking value must be supplied from its authoritative content table.
 const out=structuredClone(stage);out.tables=Object.fromEntries(Object.entries({...headers,...(stage.bindings.trains?require('./workbook-trains.cjs').headers:{})}).map(([name,header])=>[name,[header.slice()]]));return out;
}
module.exports={prepare,compile,decode:decodeTables,decodeTables,patches,structure,coverage,headers};
