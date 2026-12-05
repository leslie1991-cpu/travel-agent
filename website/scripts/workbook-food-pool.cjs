// Optional compact-source restaurant authority. The pool stays in full source;
// only an independently derived display/catalog projection filters candidates.
// No route research, source writes, ballots or scheduling occurs here.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const {digest}=require('./itinerary-diff.cjs');
const clone=value=>structuredClone(value);
const headers={
 'Food restaurants':['Restaurant ID','City ID','Place ID','Cuisine','菜系','Lunch','Dinner','From date','Until date','Name','名称','Rating','评分','Dish','菜品','Queue','排队','Source URL','Image key'],
 'Food areas':['Area ID','City ID','Place ID','Name','名称'],
 'Food bindings':['Binding ID','Date','Meal','Use shortlist','Area ID','Max travel minutes','Intro','简介'],
 'Food access':['Access ID','Date','Area ID','Restaurant ID','Minutes','Mode','Status','Source URL'],
 'Food aliases':['Alias ID','Date','Meal','Restaurant ID','Choice ID','Rating','评分','Dish','菜品','Queue','排队','Image key']
};
const lists={'Food restaurants':'restaurants','Food areas':'areas','Food bindings':'meals','Food access':'travel','Food aliases':'aliases'};
const keys=(value,required,optional=[])=>assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&required.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>[...required,...optional].includes(k)),'Unknown or missing food-pool field');
const id=value=>assert.match(value??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid food-pool identity');
const pair=value=>assert.ok(Array.isArray(value)&&value.length===2&&value.every(v=>typeof v==='string'&&v.trim()),'Expected bilingual food-pool text');
const text=value=>assert.ok(typeof value==='string'&&value.trim(),'Expected food-pool text');
const integer=(value,min=0,max=1440)=>assert.ok(Number.isSafeInteger(value)&&value>=min&&value<=max,'Invalid food-pool integer');
function date(value){assert.match(value??'',/^\d{4}-\d\d-\d\d$/,'Invalid food-pool date');assert.equal(new Date(value).toISOString().slice(0,10),value,'Invalid food-pool calendar date');}
function url(value){const u=new URL(value);assert.ok(u.protocol==='https:'&&!u.username&&!u.password,'Expected credential-free HTTPS food source');}
function option(value,{override=false}={}){
 keys(value,override?[]:['name','source'],override?['rating','dish','queue','image']:['rating','dish','queue','image']);
 if(!override){if(typeof value.name==='string')text(value.name);else pair(value.name);url(value.source);}
 if(value.rating!==undefined){if(typeof value.rating==='string')text(value.rating);else pair(value.rating);}
 for(const field of ['dish','queue'])if(value[field]!==undefined)pair(value[field]);
 if(value.image!==undefined)id(value.image);
}
function validate(pool){
 keys(pool,['v','restaurants','areas','meals','travel','aliases']);assert.equal(pool.v,1,'Unknown food-pool version');
 for(const field of ['restaurants','areas','meals','travel','aliases'])assert.ok(Array.isArray(pool[field])&&pool[field].length<=(['travel','aliases'].includes(field)?2000:200),'Invalid bounded food-pool records');
 const seen=list=>{const ids=new Set();for(const row of list){id(row.id);assert.ok(!ids.has(row.id),'Duplicate food-pool identity');ids.add(row.id);}};
 Object.values(lists).forEach(field=>seen(pool[field]));
 const restaurants=new Map(pool.restaurants.map(r=>[r.id,r])),areas=new Map(pool.areas.map(a=>[a.id,a]));
 for(const r of pool.restaurants){keys(r,['id','city','place','cuisine','option','lunch','dinner'],['fromDate','untilDate']);id(r.city);id(r.place);pair(r.cuisine);option(r.option);assert.equal(typeof r.lunch,'boolean');assert.equal(typeof r.dinner,'boolean');assert.ok(r.lunch||r.dinner,'Restaurant must serve a prepared meal');if(r.lunch){pair(r.option.name);for(const field of ['dish','queue'])pair(r.option[field]);}assert.equal(Object.hasOwn(r,'fromDate'),Object.hasOwn(r,'untilDate'),'Incomplete restaurant date window');if(r.fromDate!==undefined){date(r.fromDate);date(r.untilDate);assert.ok(r.fromDate<=r.untilDate,'Reversed restaurant date window');}}
 for(const a of pool.areas){keys(a,['id','city','place','label']);id(a.city);id(a.place);pair(a.label);}
 const scopes=new Map();
 for(const meal of pool.meals){keys(meal,['id','date','kind','enabled','area'],['maxTravelMinutes','intro']);date(meal.date);assert.ok(['lunch','dinner'].includes(meal.kind),'Invalid pool meal');assert.equal(typeof meal.enabled,'boolean');const scope=meal.date+'/'+meal.kind;assert.ok(!scopes.has(scope),'Duplicate pool meal scope');scopes.set(scope,meal);assert.ok(!meal.enabled&&meal.area===''||areas.has(meal.area),'Missing food meal area');if(meal.maxTravelMinutes!==undefined)integer(meal.maxTravelMinutes,1);if(meal.intro!==undefined)pair(meal.intro);}
 const edges=new Set();
 for(const row of pool.travel){keys(row,['id','date','area','restaurant','minutes','mode','status','source']);date(row.date);const a=areas.get(row.area),r=restaurants.get(row.restaurant);assert.ok(a&&r&&a.city===r.city,'Unknown or cross-city food access');integer(row.minutes);assert.ok(['walk','taxi','train','bus','ferry','flight'].includes(row.mode),'Invalid food access mode');assert.ok(['verified','unverified','expired'].includes(row.status),'Invalid food access evidence');url(row.source);const edge=JSON.stringify([row.date,row.area,row.restaurant,row.mode]);assert.ok(!edges.has(edge),'Duplicate food access edge');edges.add(edge);}
 const aliases=new Set(),choices=new Set();
 for(const row of pool.aliases){keys(row,['id','date','kind','restaurant','choice'],['overrides']);date(row.date);id(row.choice);assert.ok(scopes.has(row.date+'/'+row.kind)&&restaurants.has(row.restaurant),'Unknown food alias scope or restaurant');const alias=JSON.stringify([row.date,row.kind,row.restaurant]),choice=JSON.stringify([row.date,row.kind,row.choice]);assert.ok(!aliases.has(alias)&&!choices.has(choice),'Duplicate food alias identity');aliases.add(alias);choices.add(choice);if(row.overrides!==undefined)option(row.overrides,{override:true});}
 return pool;
}
function legacyChoice(value){if(value.id)return value.id;const input=JSON.stringify([value.name,value.source]);let a=2166136261,b=5381;for(let i=0;i<input.length;i++){const c=input.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;}return 'option-'+(input.length+':'+(a>>>0).toString(36)+':'+(b>>>0).toString(36)).replaceAll(':','-');}
function project(sections,{catalog=false}={}){
 const result=clone(sections),pool=sections.itineraryRules?.foodPool;if(!pool)return result;validate(pool);
 const restaurants=new Map(pool.restaurants.map(r=>[r.id,r]));
 for(const binding of pool.meals){
  if(!binding.enabled)continue;
  const route=result.route?.[binding.date],meal=route?.[binding.kind];assert.ok(meal&&Array.isArray(meal.groups),'Food pool must bind an existing meal widget');
  const area=pool.areas.find(a=>a.id===binding.area),limit=binding.maxTravelMinutes??30;
  const eligible=r=>r.city===area.city&&r[binding.kind]&&(!r.fromDate||r.fromDate<=binding.date&&binding.date<=r.untilDate)&&(r.place===area.place||pool.travel.some(t=>t.date===binding.date&&t.area===area.id&&t.restaurant===r.id&&t.status==='verified'&&t.minutes<=limit));
  const aliases=pool.aliases.filter(a=>a.date===binding.date&&a.kind===binding.kind),byChoice=new Map(aliases.map(a=>[a.choice,a])),seen=new Set(),used=new Map(),oldChoices=new Set(),oldRestaurants=new Map(),groups=[];
  const add=(r,choice,alias)=>{assert.ok(!used.has(choice)||used.get(choice)===r.id,'Food choice ID conflicts across restaurants');used.set(choice,r.id);return {...clone(r.option),...clone(alias?.overrides??{}),id:choice};};
  const append=(r,value)=>{const group=groups.find(([cuisine])=>same(cuisine,r.cuisine));if(group)group[1].push(value);else groups.push([clone(r.cuisine),[value]]);};
  for(const [,options]of meal.groups){assert.ok(Array.isArray(options),'Invalid source food group');
   for(const existing of options){const choice=legacyChoice(existing),alias=byChoice.get(choice),r=restaurants.get(alias?.restaurant??choice);oldChoices.add(choice);assert.ok(r,'Existing food choice needs an explicit restaurant alias');if(seen.has(r.id)){assert.ok(same(oldRestaurants.get(r.id),existing),'Conflicting duplicate restaurant choices require explicit reconciliation');continue;}oldRestaurants.set(r.id,clone(existing));seen.add(r.id);if(eligible(r))append(r,add(r,choice,alias));}
  }
  for(const alias of aliases)assert.ok(oldChoices.has(alias.choice),'Food alias does not match an existing choice');
  for(const r of pool.restaurants){if(seen.has(r.id)||!eligible(r))continue;const alias=aliases.find(a=>a.restaurant===r.id),choice=alias?.choice??r.id;append(r,add(r,choice,alias));seen.add(r.id);}
  meal.groups=groups;meal.origin=clone(area.label);if(binding.intro!==undefined)meal.intro=clone(binding.intro);
  // The retained lunch stop owns the meal itself. An empty poll is omitted;
  // a separate dinner still owns its clock/return and must remain visible.
  if(!groups.length&&(catalog||binding.kind==='lunch')){
   if(!catalog)assert.ok((route.stops?.some(stop=>stop.meal==='lunch'&&(!meal.id||stop.sourceId===meal.id))||(route.journey??[]).some(group=>(group.meals??[]).some(item=>item.kind==='lunch'&&item.id===meal.id))),'Cannot hide an empty lunch poll without its retained meal stop');
   delete route[binding.kind];
  }
 }
 return result;
}
const type=value=>Array.isArray(value)?'array':typeof value;
const types=value=>Object.fromEntries(Object.entries(value).map(([key,value])=>[key,type(value)]));
const cells=value=>value===undefined?['','']:Array.isArray(value)?value:[value,''];
function encode(table,r){
 if(table==='Food restaurants')return[r.id,r.city,r.place,...r.cuisine,r.lunch?'yes':'no',r.dinner?'yes':'no',r.fromDate??'',r.untilDate??'',...cells(r.option.name),...cells(r.option.rating),...cells(r.option.dish),...cells(r.option.queue),r.option.source,r.option.image??''];
 if(table==='Food areas')return[r.id,r.city,r.place,...r.label];
 if(table==='Food bindings')return[r.id,r.date,r.kind,r.enabled?'yes':'no',r.area,r.maxTravelMinutes??'',...cells(r.intro)];
 if(table==='Food access')return[r.id,r.date,r.area,r.restaurant,r.minutes,r.mode,r.status,r.source];
 return[r.id,r.date,r.kind,r.restaurant,r.choice,...cells(r.overrides?.rating),...cells(r.overrides?.dish),...cells(r.overrides?.queue),r.overrides?.image??''];
}
function prepare(rows,trip){
 const index=rows.findIndex((r,i)=>i&&r[11]==='itineraryRules'),pool=index<0?undefined:JSON.parse(rows[index][12]).foodPool;if(pool===undefined)return undefined;validate(pool);
 const bindings={row:index,records:{}},tables={};
 for(const[table,field]of Object.entries(lists)){bindings.records[table]={};tables[table]=[headers[table].slice()];for(const[index,row]of pool[field].entries()){bindings.records[table][row.id]={index,fields:types(row),...(row.option?{option:types(row.option)}:{}),...(row.overrides?{overrides:types(row.overrides)}:{})};tables[table].push(encode(table,row));}}
 return {version:1,scope:'food-pool-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
function structure(stage){return {...clone(stage),tables:Object.fromEntries(Object.entries(headers).map(([name,header])=>[name,[header.slice()]]))};}
const fieldTypes={restaurants:{id:'string',city:'string',place:'string',cuisine:'array',option:'object',lunch:'boolean',dinner:'boolean',fromDate:'string',untilDate:'string'},areas:{id:'string',city:'string',place:'string',label:'array'},meals:{id:'string',date:'string',kind:'string',enabled:'boolean',area:'string',maxTravelMinutes:'number',intro:'array'},travel:{id:'string',date:'string',area:'string',restaurant:'string',minutes:'number',mode:'string',status:'string',source:'string'},aliases:{id:'string',date:'string',kind:'string',restaurant:'string',choice:'string',overrides:'object'}};
const optionalFields={restaurants:['fromDate','untilDate'],areas:[],meals:['maxTravelMinutes','intro'],travel:[],aliases:['overrides']};
function validateStructure(stage){
 keys(stage,['version','scope','trip','sourceRevision','bindings','tables']);assert.equal(stage.version,1);assert.equal(stage.scope,'food-pool-table-staging');id(stage.trip);assert.match(stage.sourceRevision??'',/^[a-f0-9]{64}$/);keys(stage.bindings,['row','records']);integer(stage.bindings.row,1,9999);keys(stage.bindings.records,Object.keys(headers));keys(stage.tables,Object.keys(headers));
 for(const[table,records]of Object.entries(stage.bindings.records)){assert.ok(records&&typeof records==='object'&&!Array.isArray(records));const positions=new Set();for(const[key,b]of Object.entries(records)){id(key);keys(b,['index','fields'],['option','overrides']);integer(b.index,0,1999);assert.ok(!positions.has(b.index),'Duplicate food source position');positions.add(b.index);const kinds=fieldTypes[lists[table]],optional=optionalFields[lists[table]];keys(b.fields,Object.keys(kinds).filter(k=>!optional.includes(k)),optional);for(const[field,value]of Object.entries(b.fields))assert.equal(value,kinds[field],'Invalid food source field metadata');
   assert.equal(Object.hasOwn(b,'option'),Object.hasOwn(b.fields,'option'),'Missing food option metadata');assert.equal(Object.hasOwn(b,'overrides'),Object.hasOwn(b.fields,'overrides'),'Missing food override metadata');for(const name of ['option','overrides'])if(b[name]!==undefined){keys(b[name],name==='option'?['name','source']:[],name==='option'?['rating','dish','queue','image']:['rating','dish','queue','image']);for(const[field,value]of Object.entries(b[name]))assert.ok((['name','rating'].includes(field)?['string','array']:['dish','queue'].includes(field)?['array']:['string']).includes(value),'Invalid food option metadata');}}
  assert.ok([...positions].every((_,i)=>positions.has(i)),'Non-contiguous food source positions');assert.ok(same(stage.tables[table][0],headers[table]),'Invalid food table header metadata');
 }
 return stage;
}
function decodeTables(stage,trusted=structure(stage)){
 validateStructure(stage);validateStructure(trusted);assert.ok(same(stage.bindings,trusted.bindings),'Food-pool structural bindings changed');keys(stage.tables,Object.keys(headers));const pool={v:1,restaurants:[],areas:[],meals:[],travel:[],aliases:[]};
 const number=value=>typeof value==='string'&&/^(?:0|[1-9]\d*)$/.test(value)?Number(value):value;
 const flag=value=>{assert.ok(['yes','no'].includes(value),'Expected yes/no food flag');return value==='yes';};
 const readText=(a,b,kind,required=false)=>{if(a===''&&b===''){assert.ok(!required,'Required food option is blank');return undefined;}assert.equal(typeof a,'string');assert.equal(typeof b,'string');if(kind==='string'){assert.equal(b,'','Scalar food field needs a reviewed bilingual conversion');return a;}if(kind==='array'||b!==''){const pair=[a,b];return pair;}return a;};
 for(const[table,header]of Object.entries(headers)){
  const values=stage.tables[table],seen=new Set(),records=[];assert.ok(Array.isArray(values)&&values.length<=2001&&same(values[0],header),'Unexpected food table columns');
  for(const row of values.slice(1)){assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid food table cells');const c=header.map((_,i)=>row[i]??''),b=trusted.bindings.records[table][c[0]];assert.ok(b&&!seen.has(c[0]),'Unexpected/duplicate food identity');seen.add(c[0]);let value;
   if(table==='Food restaurants'){value={id:c[0],city:c[1],place:c[2],cuisine:c.slice(3,5),lunch:flag(c[5]),dinner:flag(c[6]),option:{name:readText(c[9],c[10],b.option?.name,true),source:c[17]}};if(c[7]!==''||Object.hasOwn(b.fields,'fromDate'))value.fromDate=c[7];if(c[8]!==''||Object.hasOwn(b.fields,'untilDate'))value.untilDate=c[8];for(const[field,index]of [['rating',11],['dish',13],['queue',15]]){const text=readText(c[index],c[index+1],b.option?.[field]);if(text!==undefined)value.option[field]=text;}if(c[18]!=='')value.option.image=c[18];}
   else if(table==='Food areas')value={id:c[0],city:c[1],place:c[2],label:c.slice(3,5)};
   else if(table==='Food bindings'){value={id:c[0],date:c[1],kind:c[2],enabled:flag(c[3]),area:c[4]};if(c[5]!==''||Object.hasOwn(b.fields,'maxTravelMinutes'))value.maxTravelMinutes=number(c[5]);const intro=readText(c[6],c[7],'array');if(intro!==undefined)value.intro=intro;}
   else if(table==='Food access')value={id:c[0],date:c[1],area:c[2],restaurant:c[3],minutes:number(c[4]),mode:c[5],status:c[6],source:c[7]};
   else{value={id:c[0],date:c[1],kind:c[2],restaurant:c[3],choice:c[4]};const overrides={};for(const[field,index]of [['rating',5],['dish',7],['queue',9]]){const text=readText(c[index],c[index+1],b.overrides?.[field]);if(text!==undefined)overrides[field]=text;}if(c[11]!=='')overrides.image=c[11];if(Object.keys(overrides).length||Object.hasOwn(b.fields,'overrides'))value.overrides=overrides;}
   records.push({index:b.index,value});
  }
  assert.ok(same([...seen].sort(),Object.keys(trusted.bindings.records[table]).sort()),'Missing food-pool identity');pool[lists[table]]=records.sort((a,b)=>a.index-b.index).map(row=>row.value);
 }
 validate(pool);return [{row:trusted.bindings.row,path:['foodPool'],value:pool}];
}
module.exports={headers,prepare,structure,validateStructure,decodeTables,decode:decodeTables,validate,project,legacyChoice};
