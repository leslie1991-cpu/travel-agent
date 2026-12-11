// Explicit map, climate and presentation entities. Structural bindings contain
// no prose/coordinates: all primitive content lives in the named table columns.
// decode() reconstructs owned patches without consulting legacy Sheet rows.
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {inventory}=require('./workbook-contract.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {shapes}=require('./website-schema.cjs');
const tripFields={title:'Title',places:'Places',image:'Image key',illustratedHeader:'Illustrated header',countryTitle:'Country title',mapProvider:'Map provider',compactArtwork:'Compact artwork',timelineTiming:'Timeline timing',dailyTopics:'Daily topics',attractionPhotos:'Attraction photos',flightPortraits:'Flight portraits'};
const dayFields={title:'Title',overviewTitle:'Overview title',start:'Start',end:'End',note:'Note',image:'Image key',illustration:'Illustration key',illustratedHeader:'Illustrated header',scheduleAdjusted:'Schedule adjusted'};
const artFields={subject:'Subject',place:'Place',season:'Season',source:'Source URL'};
const mapFields={label:'Label',loading:'Loading text'};
const recommendationFields={ahead:'Ahead',behind:'Behind',next:'Next',timingType:'Timing type'};
const stepFields={unit:'Unit',method:'Method',stepsPerAddedAttraction:'Added attraction steps',defaultPerStop:'Default per stop',roundTo:'Round to'};
const walkFields={method:'Method',totalSteps:'Total steps',coreSteps:'Core steps',distanceKm:'Distance km',coreDistanceKm:'Core distance km',movingMinutes:'Moving minutes',restRule:'Rest rule'};
const col=(label,width=1)=>({label,width});
const U=label=>col(label,2),S=label=>col(label),N=label=>col(label);
const expand=map=>Object.fromEntries(Object.entries(map).map(([k,v])=>[k,U(v)]));
const specs={
 'Trip Context':Object.fromEntries(Object.entries(tripFields).map(([key,label])=>[key,['title','places'].includes(key)?U(label):S(label)])),
 'Day Context':Object.fromEntries(Object.entries(dayFields).map(([key,label])=>[key,['title','overviewTitle','start','end','note'].includes(key)?U(label):S(label)])),
 Artwork:Object.fromEntries(Object.entries(artFields).map(([key,label])=>[key,key==='source'?S(label):U(label)])),
 'Map Context':{...expand(mapFields),km:N('Walking km'),minutes:N('Walking minutes')},
 'Map Frame':{point:S('Point key')},'Map Walk':{point:S('Point key')},
 'Map Markers':{point:S('Point key'),label:U('Marker label')},
 'Arrival Direction':{label:U('Label'),from:S('From key'),to:S('To key'),mode:S('Mode')},
 'Day Actions':{label:U('Label'),from:S('From key'),to:S('To key'),mode:S('Mode')},
 'Action Via':{point:S('Point key')},
 'Arrival Legs':{mode:S('Mode'),title:U('Title'),preview:U('Preview'),note:U('Note')},
 'Arrival Fallback':{text:U('Text')},
 'Day Locations':{label:U('Label'),point:S('Point key')},
 Recommendations:Object.fromEntries(Object.entries(recommendationFields).map(([key,label])=>[key,key==='timingType'?S(label):U(label)])),'Recommendation Sources':{url:S('URL')},
 Points:{key:S('Point key'),latitude:N('Latitude'),longitude:N('Longitude'),name:S('Name'),nameZh:S('名称')},
 'Weather Places':{key:S('Lookup key'),name:U('City name'),latitude:N('Latitude'),longitude:N('Longitude')},
 'Climate Context':{source:U('Source')},'Climate Seasons':{year:S('Season')},
 'Climate Hours':{date:S('Date'),...Object.fromEntries(Array.from({length:24},(_,i)=>['h'+i,N(String(i).padStart(2,'0')+':00')]))},
 'Step Context':Object.fromEntries(Object.entries(stepFields).map(([key,label])=>[key,key==='method'?U(label):S(label)])),
 'Step Days':{date:S('Date'),steps:N('Steps'),baseline:N('Baseline stop count')},
 'Step Stops':{date:S('Date'),parallelGroup:S('Parallel group'),sourceId:S('Source ID'),sourceOrder:N('Source order'),steps:N('Steps')},
 'Step Parallel Dates':{date:S('Date')},
 'Step Aggregation':{parallel:U('Parallel rule'),splitDisplayStops:U('Split display rule'),newStopFallback:N('New stop fallback'),roundTo:N('Round to')},
 'Walking Context':Object.fromEntries(Object.entries(walkFields).map(([key,label])=>[key,['method','restRule'].includes(key)?U(label):S(label)])),'Walking Optional Stops':{sourceOrder:N('Source order')},
 'Walking Schedule':{time:S('Time'),activity:U('Activity')},
 Services:{kind:S('Service'),endpoint:S('Endpoint')},
 'Expense settings':{currency:S('Currency'),endpoint:S('Endpoint')},
 'Schedule fields':{path:S('Field path'),value:S('Value')},
 'Route Map Points':{id:S('Point ID'),name:U('Name'),latitude:N('Latitude'),longitude:N('Longitude'),status:S('Status'),kind:S('Kind'),nights:N('Nights')},
 'Route Point Dates':{date:S('Date')},
 'Route Map Links':{from:S('From ID'),to:S('To ID'),date:S('Date'),mode:S('Mode'),verified:S('Verified')},
 'Backup Options':{id:S('Option ID'),placeId:S('Place ID'),name:U('Name'),city:U('City'),minutes:N('Minutes'),setting:S('Setting'),note:U('Note'),evidence:S('Evidence'),source:S('Source URL')},
 'Backup Dates':{date:S('Date')}
};
const headers=Object.fromEntries(Object.entries(specs).map(([table,fields])=>[table,['Row ID','Context','Order',...Object.values(fields).flatMap(({label,width})=>width===2?[label,label+' (中文)']:[label])]]));
const excluded={overview:['quiz','participants'],arrival:['cityGuide','regionGuide','topicGuides','journey'],route:['cityGuide','regionGuide','topicGuides','journey','stops','lunch','dinner','pendingAlternatives'],itineraryRules:['foodPool']};
const fieldCoverage={overview:[...Object.keys(tripFields),'artwork','scheduleEditor','readingBindings','dinnerVoting','lunchVoting','dataFeed','routeMap','backupOptions','sharedExpenses'],arrival:[...Object.keys(dayFields).filter(k=>k!=='scheduleAdjusted'),'direction','fallback','legs','map','agentRecommendation','artwork'],route:[...Object.keys(dayFields).filter(k=>!['start','end','note','image'].includes(k)),'actions','locations','map','walkingPlan','agentRecommendation','artwork']};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const list=v=>Array.isArray(v)?v:[];
function coverage(){
 for(const section of Object.keys(fieldCoverage))assert.deepEqual(shapes[section].split(' ').sort(),[...fieldCoverage[section],...excluded[section]].sort(),'Review '+section+' context ownership after schema change');
 for(const section of ['arrival','route']){
  assert.deepEqual(shapes[section+'.map'].split(' ').sort(),['fit','label','loading','markers','walk','walkSummary'].sort());
  assert.deepEqual(shapes[section+'.agentRecommendation'].split(' ').sort(),[...Object.keys(recommendationFields),'sources'].sort());
  assert.deepEqual(shapes[section+'.artwork'].split(' ').sort(),Object.keys(artFields).sort());
 }
 for(const [path,fields]of [['weatherHistory',['source','referenceSeasons','hoursByDate']],['estimatedSteps',[...Object.keys(stepFields),'byDate','baselineStopCountByDate','perStopByDate','parallelDates','aggregationRules']],['estimatedSteps.aggregationRules',Object.keys(specs['Step Aggregation'])],['estimatedSteps.perStopByDate.*[]',['parallelGroup','sourceId','sourceOrder','steps']],['route.walkingPlan',[...Object.keys(walkFields),'optionalSourceOrders','schedule']],['route.walkingPlan.schedule[]',['time','activity']],['overview.routeMap',['points','links']],['overview.routeMap.points[]',[...Object.keys(specs['Route Map Points']),'dates']],['overview.routeMap.links[]',Object.keys(specs['Route Map Links'])],['overview.backupOptions[]',[...Object.keys(specs['Backup Options']),'dates']]])assert.deepEqual(shapes[path].split(' ').sort(),fields.sort(),'Review '+path+' context columns');
}
function shape(value){if(Array.isArray(value))return value.map(shape);if(object(value))return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,shape(v)]));return null;}
function at(value,path){return path.reduce((current,key)=>current?.[key],value);}
function set(value,path,item){if(!path.length)return item;let parent=value;for(const key of path.slice(0,-1))parent=parent[key];Object.defineProperty(parent,path.at(-1),{value:item,writable:true,configurable:true,enumerable:true});return value;}
function prepare(rows,trip,{storedAssetPaths}={}){
 coverage();inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
 const tables=Object.fromEntries(Object.entries(headers).map(([n,h])=>[n,[h.slice()]])),bindings={roots:{},records:{},cells:[]};
 function record(table,root,path,order=1,anchors={}){
  const id='context-'+digest([root.name,table,path,order]).slice(0,20),row=Array(headers[table].length).fill('');
  row[0]=id;row[1]=root.name;row[2]=order;
  assert.ok(!bindings.records[id],'Duplicate context record identity');bindings.records[id]={table,context:root.name,order,anchors:{}};
  for(const [field,value]of Object.entries(anchors)){const desc=specs[table][field];assert.ok(desc&&desc.width===1,'Invalid context anchor');const c=headers[table].indexOf(desc.label);row[c]=value;bindings.records[id].anchors[desc.label]=value;}
  tables[table].push(row);
  function bind(field,sourcePath){const desc=specs[table][field];assert.ok(desc,'Unknown context field');const value=at(root.value,sourcePath);if(value===undefined)return;
   const c=headers[table].indexOf(desc.label);if(value===null)return;
   const add=(item,column,path)=>{assert.ok(['string','number','boolean'].includes(typeof item)&&(!(typeof item==='number')||Number.isFinite(item)),'Unmapped context cell shape');row[column]=typeof item==='boolean'?item?'yes':'no':item;bindings.cells.push({root:root.name,path,record:id,column,type:typeof item});};
   if(Array.isArray(value)){assert.ok(desc.width===2&&value.length===2&&value.every(v=>typeof v==='string'),'Unmapped context pair');value.forEach((v,i)=>add(v,c+i,[...sourcePath,i]));}
   else add(value,c,sourcePath);
  }
  return {bind,id};
 }
 function fields(table,root,path,map=Object.keys(specs[table]),order=1,anchors={}){if(at(root.value,path)==null)return null;const r=record(table,root,path,order,anchors);for(const field of Array.isArray(map)?map:Object.keys(map))r.bind(field,[...path,field]);return r;}
 function values(table,root,path,field){list(at(root.value,path)).forEach((value,i)=>record(table,root,[...path,i],i+1).bind(field,[...path,i]));}
 const scalarOrders=new Map();
 function scalarFields(root,item,path=[]){
  if(item===null||item===undefined)return;
  if(Array.isArray(item)){item.forEach((value,i)=>scalarFields(root,value,[...path,i]));return;}
  if(object(item)){for(const [key,value]of Object.entries(item))scalarFields(root,value,[...path,key]);return;}
  const pointer='/'+path.map(k=>String(k).replace(/~/g,'~0').replace(/\//g,'~1')).join('/'),order=(scalarOrders.get(root.name)??0)+1;scalarOrders.set(root.name,order);
  record('Schedule fields',root,path,order,{path:pointer}).bind('value',path);
 }
 function art(root){fields('Artwork',root,['artwork']);}
 function recommendations(root){fields('Recommendations',root,['agentRecommendation']);values('Recommendation Sources',root,['agentRecommendation','sources'],'url');}
 function maps(root){const value=root.value.map;if(!object(value))return;const r=fields('Map Context',root,['map'],['label','loading']);r.bind('km',['map','walkSummary','km']);r.bind('minutes',['map','walkSummary','minutes']);for(const [key,table]of [['fit','Map Frame'],['walk','Map Walk']])values(table,root,['map',key],'point');list(value.markers).forEach((marker,i)=>{assert.ok(Array.isArray(marker)&&marker.length===2,'Unmapped map marker tuple');const r=record('Map Markers',root,['map','markers',i],i+1);r.bind('point',['map','markers',i,0]);r.bind('label',['map','markers',i,1]);});}
 function walks(root){fields('Walking Context',root,['walkingPlan']);values('Walking Optional Stops',root,['walkingPlan','optionalSourceOrders'],'sourceOrder');list(root.value.walkingPlan?.schedule).forEach((item,i)=>fields('Walking Schedule',root,['walkingPlan','schedule',i],undefined,i+1));}
 for(const [r,row]of rows.entries())if(r&&row[11]){
  const name=row[11],section=name.split(' ')[0];if(!['overview','arrival','route','points','weather','weatherHistory','estimatedSteps','itineraryRules'].includes(section))continue;
  const config=JSON.parse(row[12]),partial=Object.hasOwn(excluded,section)&&(section!=='itineraryRules'||Object.hasOwn(config,'foodPool')),value=partial?Object.fromEntries(Object.entries(config).filter(([k])=>!excluded[section].includes(k))):config;
  const root={name,row:r,section,value};bindings.roots[name]={row:r,section,partial,shape:shape(value)};
  if(section==='itineraryRules'){
   // Source-only scheduling evidence remains editable as typed scalar cells.
   // Field paths and shapes are structural; no rules/prose are cached in layout.
   scalarFields(root,value);
  }else if(section==='overview'){
   fields('Trip Context',root,[],Object.keys(tripFields));art(root);
   for(const key of ['evidenceMode','supportedDates'])scalarFields(root,value.scheduleEditor?.[key],['scheduleEditor',key]);
   scalarFields(root,value.readingBindings,['readingBindings']);
   for(const service of ['scheduleEditor','dinnerVoting','lunchVoting','dataFeed'])if(object(value[service])){const rec=record('Services',root,[service],1,{kind:service});rec.bind('endpoint',[service,'endpoint']);}
   if(object(value.sharedExpenses))fields('Expense settings',root,['sharedExpenses']);
   list(value.routeMap?.points).forEach((item,i)=>{fields('Route Map Points',root,['routeMap','points',i],undefined,i+1);values('Route Point Dates',root,['routeMap','points',i,'dates'],'date');});
   list(value.routeMap?.links).forEach((item,i)=>fields('Route Map Links',root,['routeMap','links',i],undefined,i+1));
   list(value.backupOptions).forEach((item,i)=>{fields('Backup Options',root,['backupOptions',i],undefined,i+1);values('Backup Dates',root,['backupOptions',i,'dates'],'date');});
  }else if(['arrival','route'].includes(section)){
   fields('Day Context',root,[],Object.keys(dayFields));art(root);recommendations(root);maps(root);walks(root);
   if(value.direction!=null){assert.ok(Array.isArray(value.direction)&&value.direction.length===4,'Unmapped arrival direction tuple');const rec=record('Arrival Direction',root,['direction']);for(const [i,field]of ['label','from','to','mode'].entries())rec.bind(field,['direction',i]);}
   list(value.actions).forEach((item,i)=>{assert.ok(Array.isArray(item)&&[4,5].includes(item.length),'Unmapped day action tuple');const rec=record('Day Actions',root,['actions',i],i+1);for(const [n,field]of ['label','from','to','mode'].entries())rec.bind(field,['actions',i,n]);values('Action Via',root,['actions',i,4],'point');});
   list(value.legs).forEach((item,i)=>{assert.ok(Array.isArray(item)&&item.length===4,'Unmapped arrival leg tuple');const rec=record('Arrival Legs',root,['legs',i],i+1);for(const [n,field]of ['mode','title','preview','note'].entries())rec.bind(field,['legs',i,n]);});
   values('Arrival Fallback',root,['fallback'],'text');
   list(value.locations).forEach((item,i)=>{assert.ok(Array.isArray(item)&&item.length===2,'Unmapped location tuple');const rec=record('Day Locations',root,['locations',i],i+1);rec.bind('label',['locations',i,0]);rec.bind('point',['locations',i,1]);});
  }else if(section==='points'){
   for(const [i,[key,tuple]]of Object.entries(value).entries()){assert.ok(Array.isArray(tuple)&&tuple.length>=2&&tuple.length<=4,'Unmapped point tuple');const rec=record('Points',root,[key],i+1,{key});for(const [n,field]of ['latitude','longitude','name','nameZh'].entries())rec.bind(field,[key,n]);}
  }else if(section==='weather'){
   for(const [i,[key,tuple]]of Object.entries(value).entries()){assert.ok(Array.isArray(tuple)&&tuple.length===4,'Unmapped weather place tuple');const rec=record('Weather Places',root,[key],i+1,{key});rec.bind('name',[key,0]);rec.bind('latitude',[key,2]);rec.bind('longitude',[key,3]);
    // English/Chinese names are separate primitive tuple cells, not a nested pair.
    const c=headers['Weather Places'].indexOf('City name (中文)');const v=tuple[1];if(v!==null){assert.equal(typeof v,'string');tables['Weather Places'].at(-1)[c]=v;bindings.cells.push({root:root.name,path:[key,1],record:rec.id,column:c,type:'string'});}
   }
  }else if(section==='weatherHistory'){
   fields('Climate Context',root,[],['source']);values('Climate Seasons',root,['referenceSeasons'],'year');for(const [i,[date,hours]]of Object.entries(value.hoursByDate??{}).entries()){assert.ok(Array.isArray(hours)&&hours.length===24,'Expected all 24 climate hours');const rec=record('Climate Hours',root,['hoursByDate',date],i+1,{date});for(let hour=0;hour<24;hour++)rec.bind('h'+hour,['hoursByDate',date,hour]);}
  }else if(section==='estimatedSteps'){
   fields('Step Context',root,[],Object.keys(stepFields));fields('Step Aggregation',root,['aggregationRules']);const dates=[...new Set([...Object.keys(value.byDate??{}),...Object.keys(value.baselineStopCountByDate??{})])];for(const [i,date]of dates.entries()){const rec=record('Step Days',root,[date],i+1,{date});rec.bind('steps',['byDate',date]);rec.bind('baseline',['baselineStopCountByDate',date]);}
   for(const [date,stops]of Object.entries(value.perStopByDate??{}))list(stops).forEach((item,i)=>{fields('Step Stops',root,['perStopByDate',date,i],['parallelGroup','sourceId','sourceOrder','steps'],i+1,{date});});values('Step Parallel Dates',root,['parallelDates'],'date');
  }
 }
 if(!Object.hasOwn(bindings.roots,'itineraryRules')&&tables['Schedule fields'].length===1)delete tables['Schedule fields'];
 if(tables['Expense settings'].length===1)delete tables['Expense settings'];
 const stage={version:1,scope:'context-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
 const actual=decode(stage);for(const patch of actual){const original=JSON.parse(rows[patch.row][12]);assert.ok(isDeepStrictEqual(at(original,patch.path),patch.value),'Context field missing an explicit column mapping');}
 return stage;
}
function decode(stage){
 assert.ok(stage&&typeof stage==='object'&&!Array.isArray(stage),'Invalid context stage');assert.deepEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort(),'Unexpected context envelope');assert.match(stage.trip??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid context trip');assert.deepEqual(Object.keys(stage.bindings??{}).sort(),['roots','records','cells'].sort(),'Unexpected context binding sections');
 assert.ok(stage&&stage.version===1&&stage.scope==='context-table-staging','Invalid context stage');
 const tableNames=Object.keys(headers).filter(name=>!['Schedule fields','Expense settings'].includes(name)||Object.hasOwn(stage.tables,name));
 assert.deepEqual(Object.keys(stage.tables).sort(),tableNames.sort(),'Unexpected context tables');
 if(Object.hasOwn(stage.bindings.roots,'itineraryRules'))assert.ok(Object.hasOwn(stage.tables,'Schedule fields'),'Missing scheduling evidence table');
 const indexed=new Map(),extraServices=new Map(),serviceKinds=new Set();
 const serviceIds={'dataFeed':'service-data-feed','dinnerVoting':'service-dinner-voting','lunchVoting':'service-lunch-voting','scheduleEditor':'service-schedule-editor'};
 for(const [table,header]of Object.entries(headers).filter(([name])=>tableNames.includes(name))){
  const data=stage.tables[table];assert.ok(Array.isArray(data)&&data.length<=20000,'Invalid context table');assert.deepEqual(data[0],header,'Unexpected context columns');
  for(const row of data.slice(1)){assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid context cells');const id=row[0],binding=Object.hasOwn(stage.bindings.records,id)?stage.bindings.records[id]:undefined;
   if(table==='Services'){
    assert.ok(row[1]==='overview'&&String(row[2])==='1'&&Object.hasOwn(serviceIds,row[3]),'Unknown service or context');
    assert.ok(!serviceKinds.has(row[3]),'Duplicate service configuration');serviceKinds.add(row[3]);
    assert.match(row[4]??'',/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Expected deployed service endpoint');
    if(!binding){
     assert.equal(id,serviceIds[row[3]],'New services require their stable service ID');
     assert.ok(!extraServices.has(id)&&!indexed.has(id),'Duplicate service identity');extraServices.set(id,{kind:row[3],endpoint:row[4]});continue;
    }
   }
   assert.ok(binding&&binding.table===table&&!indexed.has(id)&&!extraServices.has(id),'Duplicate/unexpected context record identity');const r=Array.from({length:header.length},(_,i)=>row[i]??'');assert.equal(r[1],binding.context,'Context reassignment requires coordinated references');assert.equal(String(r[2]),String(binding.order),'Context order changes require coordinated references');for(const [col,value]of Object.entries(binding.anchors))assert.equal(String(r[header.indexOf(col)]),String(value),'Context key changes require coordinated references');indexed.set(id,r);}
 }
 assert.deepEqual([...indexed.keys()].sort(),Object.keys(stage.bindings.records).sort(),'Missing context record identity');
 const validateShape=value=>{if(value===null)return;assert.ok(value&&typeof value==='object','Mutable content is forbidden in context shape');if(Array.isArray(value)){value.forEach(validateShape);return;}for(const[key,child]of Object.entries(value)){assert.ok(!['__proto__','constructor','prototype'].includes(key),'Unsafe context shape key');validateShape(child);}};
 for(const root of Object.values(stage.bindings.roots)){assert.deepEqual(Object.keys(root).sort(),['row','section','partial','shape'].sort(),'Unexpected context root metadata');validateShape(root.shape);}
 const roots=new Map(Object.entries(stage.bindings.roots).map(([name,root])=>[name,structuredClone(root.shape)])),used=new Set();
 for(const binding of stage.bindings.cells){const row=indexed.get(binding.record);assert.ok(row,'Missing context cell owner');let value=row[binding.column];if(binding.type==='number'){if(typeof value==='string'&&value.trim()!==''&&Number.isFinite(Number(value)))value=Number(value);assert.ok(typeof value==='number'&&Number.isFinite(value),'Expected numeric context cell');}else if(binding.type==='boolean'){assert.ok(['yes','no'].includes(value),'Expected yes/no context cell');value=value==='yes';}else assert.equal(typeof value,'string','Expected text context cell');const key=binding.record+'\0'+binding.column;assert.ok(!used.has(key),'Duplicate context cell owner');used.add(key);assert.ok(roots.has(binding.root),'Unknown context root');roots.set(binding.root,set(roots.get(binding.root),binding.path,value));}
 for(const [id,row]of indexed){const b=stage.bindings.records[id],header=headers[b.table];for(let c=3;c<row.length;c++)assert.ok(row[c]===''||used.has(id+'\0'+c)||Object.hasOwn(b.anchors,header[c]),'New values in absent context fields require explicit type bindings');}
 // Optional service setup is Sheet-owned even if absent at initial migration.
 // This narrow extension cannot create itinerary, booking or finance records.
 for(const service of extraServices.values()){
  const root=stage.bindings.roots.overview,value=roots.get('overview');
  assert.ok(root?.section==='overview'&&root.partial&&object(value),'Missing overview service owner');
  assert.ok(!Object.hasOwn(value,service.kind),'Conflicting service ownership');
  value[service.kind]={endpoint:service.endpoint};
 }
 return Object.entries(stage.bindings.roots).flatMap(([name,root])=>root.partial?Object.entries(roots.get(name)).map(([field,value])=>({row:root.row,path:[field],value})):[{row:root.row,path:[],value:roots.get(name)}]);
}
function compile(stage,rows,trip){
 assert.deepEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort(),'Unexpected context envelope');assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since context staging');const baseline=prepare(rows,trip);assert.ok(isDeepStrictEqual(stage.bindings,baseline.bindings),'Context structural bindings changed');
 const next=structuredClone(rows),configs=new Map();for(const patch of decode(stage)){const original=configs.get(patch.row)??JSON.parse(rows[patch.row][12]);configs.set(patch.row,set(original,patch.path,patch.value));}for(const [row,config]of configs)next[row][12]=JSON.stringify(config);inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function structure(stage){
 decode(stage);
 const metadata=structuredClone(stage);metadata.tables=Object.fromEntries(Object.keys(stage.tables).map(table=>[table,[headers[table].slice()]]));return metadata;
}
// Additional feature sections are opt-in; the blank authoring template keeps
// its existing section set until a reviewed feature configuration is prepared.
module.exports={prepare,compile,decode,structure,headers,coverage,optionalTables:['Expense settings']};
