// Result-writer dependency projection. This is not a content-feed/release validator.
// No scoring cache: all scoring content and membership arrive in current cells.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const reader=require('./workbook-normalized-reader.cjs');
const registry=require('./registry-trips.cjs');
const profiles=require('./registry-users.cjs');
const schema=require('./website-schema.cjs');
const {digest}=require('./itinerary-diff.cjs');
const quizzes=require('./workbook-quizzes.cjs'),cards=require('./workbook-cards.cjs'),foodPool=require('./workbook-food-pool.cjs'),context=require('./workbook-context.cjs'),readingBindings=require('./reading-bindings.cjs');
const dependencies={quiz:Object.keys(quizzes.headers),food:['Food Meals','Food Timing','Food Groups','Food Options','Cards','Card Timing']};
function hasReadingBindings(manifest){const row=manifest?.layout?.find(r=>r[11]==='overview');return row&&Object.hasOwn(JSON.parse(row[12]),'readingBindings');}
function describe(kind,manifest){assert.ok(Object.hasOwn(dependencies,kind),'Unknown result catalog kind');return [...dependencies[kind],...(kind==='food'&&manifest?.families?.foodPool?Object.keys(foodPool.headers):[]),...(kind==='quiz'&&hasReadingBindings(manifest)?['Schedule fields']:[]),'Participants'];}
// Reading prose is intentionally not a result dependency. Resolve only its
// current typed layout shape, with identities from the reviewed card anchors.
function readingShapes(sections,manifest,tabs){
 const unmark=value=>value&&typeof value==='object'?(Object.hasOwn(value,'$unresolvedSourceLeaf')?'source text leaf':Array.isArray(value)?value.map(unmark):Object.fromEntries(Object.entries(value).map(([k,v])=>[k,unmark(v)]))):value;
 const shapes={overview:{...unmark(JSON.parse(manifest.layout.find(r=>r[11]==='overview')[12])),quiz:sections.overview.quiz},quiz:sections.quiz,route:{},arrival:{}};
 for(const row of manifest.layout){const match=/^(route|arrival) (\d{4}-\d\d-\d\d)$/.exec(row[11]??'');if(match){const value=unmark(JSON.parse(row[12]));for(const stop of value.stops??[]){delete stop.sourceId;delete stop.sourcePart;}shapes[match[1]][match[2]]=value;}}
 if(hasReadingBindings(manifest)){
  const structure=manifest.families.context;assert.ok(structure,'Missing reading binding context');require('./workbook-structure-validation.cjs').validate('context',structure,context);
  const header=context.headers['Schedule fields'],table=tabs['Schedule fields'];assert.ok(Array.isArray(table)&&table.length<=20000&&same(table[0],header),'Invalid reading binding columns');
  const records=Object.fromEntries(Object.entries(structure.bindings.records).filter(([,b])=>b.table==='Schedule fields')),indexed=new Map();
  for(const cells of table.slice(1)){assert.ok(Array.isArray(cells)&&cells.length<=header.length&&cells.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid reading binding cells');const row=Array.from({length:header.length},(_,i)=>cells[i]??''),b=records[row[0]];assert.ok(b&&!indexed.has(row[0]),'Unknown or duplicate reading binding record');assert.equal(row[1],b.context);assert.equal(String(row[2]),String(b.order));for(const [field,value]of Object.entries(b.anchors))assert.equal(String(row[header.indexOf(field)]),String(value));indexed.set(row[0],row);}
  assert.ok(same([...indexed.keys()].sort(),Object.keys(records).sort()),'Missing reading binding record');
  const root=structure.bindings.roots.overview;assert.ok(root?.section==='overview'&&Array.isArray(root.shape.readingBindings),'Missing reading binding shape');const bindings=structuredClone(root.shape.readingBindings),used=new Set();
  for(const cell of structure.bindings.cells.filter(b=>b.root==='overview'&&b.path[0]==='readingBindings')){
   assert.equal(cell.type,'string');assert.equal(cell.column,header.indexOf('Value'));assert.ok(records[cell.record],'Wrong reading binding owner');const row=indexed.get(cell.record),path=cell.path.slice(1);assert.equal(path.length,2);assert.ok(Number.isSafeInteger(path[0])&&path[0]>=0&&Object.hasOwn(bindings,path[0])&&Object.hasOwn(bindings[path[0]],path[1]),'Invalid reading binding field');const key=path.join('\0');assert.ok(!used.has(key),'Duplicate reading binding field');used.add(key);assert.equal(typeof row[cell.column],'string');bindings[path[0]][path[1]]=row[cell.column];
  }
  shapes.overview.readingBindings=bindings;
  const cardsStructure=manifest.families.cards;assert.ok(cardsStructure,'Missing reading card anchors');require('./workbook-structure-validation.cjs').validate('cards',cardsStructure,cards);
  for(const b of Object.values(cardsStructure.bindings.Cards)){const row=manifest.layout[b.row],match=/^(route|arrival) (\d{4}-\d\d-\d\d)$/.exec(row?.[11]??'');assert.ok(match&&match[2]===b.date,'Invalid reading card section');const stop=shapes[match[1]][match[2]]?.stops?.[b.index];assert.ok(stop,'Missing reading card shape');if(b.anchors.sourceId)stop.sourceId=b.anchors.sourceId;if(b.anchors.sourcePart)stop.sourcePart=b.anchors.sourcePart;}
  readingBindings.validate(bindings,shapes);
 }
 return shapes;
}
const integer=value=>{if(typeof value==='string'&&/^[1-9]\d*$/.test(value))value=Number(value);assert.ok(Number.isSafeInteger(value)&&value>0,'Invalid participant order');return value;};
function participants(table,manifest,shared,{archive=false}={}){
 assert.ok(manifest.participants,'Missing catalog participants');const directory=archive?null:profiles.directory(shared),users=new Set(),orders=new Set();assert.ok(Array.isArray(table)&&same(table[0],profiles.headers.Participants)&&table.length<=5001,'Invalid catalog participant columns');
 const people=table.slice(1).map(row=>{assert.ok(Array.isArray(row)&&row.length===3&&row.every(v=>typeof v==='string'||typeof v==='number'),'Invalid catalog participant row');const [id,raw,status]=row,n=integer(raw);assert.ok((archive?typeof id==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(id):directory.users.has(id))&&id!=='device'&&!users.has(id)&&!orders.has(n),'Unknown or duplicate catalog participant');assert.ok(['planned','attended','unconfirmed'].includes(status),'Invalid participation');users.add(id);orders.add(n);return{order:n,person:archive?{id}:{id,name:directory.users.get(id).slice(1,3)}};});
 assert.ok(people.length&&same([...users].sort(),manifest.participants.ids.slice().sort()),'Participant membership requires reviewed layout');return people.sort((a,b)=>a.order-b.order).map(p=>p.person);
}
function quizSchema(sections,manifest,tabs){
 const readings=readingShapes(sections,manifest,tabs);
 const primary=sections.overview.quiz,extra=sections.quiz??{};assert.ok(primary,'Missing primary quiz');const versions=primary.versionIds??[];
 assert.ok(Array.isArray(versions)&&(primary.versionIds===undefined||versions.length>=1&&versions.length<=9)&&same(Object.keys(extra).sort(),versions.slice().sort()),'Invalid quiz versions');
 const ids=new Set(),questionIds=new Set(),prompts=[new Set(),new Set()];
 const validId=id=>assert.match(id??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid catalog identity');
 for(const quiz of [primary,...versions.map(id=>{assert.equal(extra[id]?.id,id);return extra[id];})]){
  validId(quiz.id);assert.ok(!ids.has(quiz.id),'Duplicate quiz bank');ids.add(quiz.id);schema.pair(quiz.title,'catalog.title');assert.ok(Array.isArray(quiz.questions)&&quiz.questions.length===10,'Expected ten quiz questions');
  for(const q of quiz.questions){validId(q.id);assert.ok(!questionIds.has(q.id),'Duplicate quiz question');questionIds.add(q.id);schema.pair(q.prompt,'catalog.prompt');schema.pair(q.explanation,'catalog.explanation');assert.ok(Array.isArray(q.options)&&q.options.length===4,'Expected four quiz options');q.options.forEach(p=>schema.pair(p,'catalog.option'));assert.ok(Number.isSafeInteger(q.answer)&&q.answer>=0&&q.answer<=3,'Invalid quiz answer');
   for(let lang=0;lang<2;lang++){const normalize=s=>s.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' '),prompt=normalize(q.prompt[lang]);assert.ok(!prompts[lang].has(prompt),'Duplicate quiz prompt');prompts[lang].add(prompt);assert.equal(new Set(q.options.map(p=>normalize(p[lang]))).size,4,'Duplicate quiz options');}
   const ref=q.source;assert.ok(ref&&typeof ref==='object','Missing reading reference');schema.pair(ref.label,'catalog.source.label');assert.ok(typeof ref.section==='string'&&(ref.section==='overview'||/^(?:arrival|route) \d{4}-\d\d-\d\d$/.test(ref.section)),'Invalid reading section');assert.match(ref.path??'',/^(?:\/(?:[^~\/]|~[01])+)+$/,'Invalid reading pointer');assert.ok(!(ref.section==='overview'&&ref.path.startsWith('/quiz')),'Quiz cannot cite itself');
   readingBindings.resolve(readings,ref);
  }
 }
 if(primary.sync!==undefined)assert.match(primary.sync.endpoint??'',/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Invalid quiz endpoint');
 assert.ok(primary.archivedThemes===undefined||primary.themes!==undefined,'Archived themes require active themes');const used=new Set(),titles=[new Set(),new Set()];
 if(primary.themes!==undefined){assert.ok(Array.isArray(primary.themes)&&primary.themes.length>=5&&primary.themes.length<=6,'Expected five or six active themes');assert.ok(primary.archivedThemes===undefined||Array.isArray(primary.archivedThemes)&&primary.archivedThemes.length<=10,'Invalid archived themes');
  for(const theme of [...primary.themes,...(primary.archivedThemes??[])]){validId(theme.id);assert.ok(!ids.has(theme.id),'Duplicate quiz theme');ids.add(theme.id);schema.pair(theme.title,'catalog.theme.title');for(let lang=0;lang<2;lang++){const title=theme.title[lang].normalize('NFKC').trim().toLocaleLowerCase();assert.ok(!titles[lang].has(title),'Duplicate quiz theme title');titles[lang].add(title);}assert.ok(['food','globe','book','attraction','quiz'].includes(theme.icon),'Invalid quiz theme icon');assert.ok(Array.isArray(theme.questionIds)&&theme.questionIds.length===10&&new Set(theme.questionIds).size===10,'Invalid theme questions');for(const id of theme.questionIds){assert.ok(questionIds.has(id),'Unknown theme question');if(primary.themes.includes(theme)){assert.ok(!used.has(id),'Repeated active theme question');used.add(id);}}}
 }
}
function read(envelope,{kind,trip,workbook,manifestDigest}){
 assert.ok(envelope&&same(Object.keys(envelope).sort(),['manifestTable','tabs','registryTrips','sharedProfiles',...(envelope.registryAuthority===undefined?[]:['registryAuthority'])].sort()),'Unexpected result source envelope');
 const manifest=reader.readManifest(envelope.manifestTable),wanted=describe(kind,manifest);assert.equal(digest(manifest),manifestDigest,'Changed result source layout');assert.equal(manifest.trip,trip,'Wrong result source trip');
 const record=registry.read(registry.canonicalRows(envelope.registryTrips)).find(r=>r.key===trip);assert.ok(record?.recordType==='trip'&&record.spreadsheet===workbook,'Changed result Registry binding');
 assert.ok(same(Object.keys(envelope.tabs).sort(),wanted.slice().sort()),'Missing or extra result dependency tables');let people;
 if(envelope.registryAuthority!==undefined){
  const authority=require('./registry-source-client.cjs').validateTripPacket(envelope.registryAuthority,{trip});assert.equal(authority.record.spreadsheet,workbook,'D1 Registry workbook differs');
  const canonical=registry.canonicalRows(envelope.registryTrips).slice(1).find(row=>row[9]===trip);assert.deepEqual(authority.record,{...record,status:canonical[5]},'D1 Registry record differs');assert.deepEqual(envelope.sharedProfiles,authority.sharedProfiles,'D1 catalog profiles differ');
  // Retain/validate the physical table as the reviewed source archive. It does
  // not grant membership after the separate validated D1 roster takes over.
  participants(envelope.tabs.Participants,manifest,envelope.sharedProfiles,{archive:true});
  const directory=profiles.directory(authority.sharedProfiles);people=authority.participants.slice(1).map(([id])=>({id,name:directory.users.get(id).slice(1,3)}));
 }else people=participants(envelope.tabs.Participants,manifest,envelope.sharedProfiles);
 let sections={overview:{participants:people},quiz:{},route:{}};
 const family=kind==='quiz'?'quizzes':'cards',module=kind==='quiz'?quizzes:cards,structure=manifest.families[family];assert.ok(structure,'Missing result family mapping');require('./workbook-structure-validation.cjs').validate(family,structure,module);
 let stage=structuredClone(structure);stage.tables=Object.fromEntries(Object.entries(module.headers).map(([name,header])=>[name,envelope.tabs[name]??[header.slice()]]));
 if(kind==='food'){for(const name of Object.keys(module.headers))if(!['Food Meals','Food Timing','Food Groups','Food Options'].includes(name)){stage.bindings[name]={};stage.tables[name]=[module.headers[name].slice()];}stage.bindings.sections=Object.fromEntries(Object.entries(stage.bindings.sections).map(([r,fields])=>[r,Object.fromEntries(Object.entries(fields).filter(([k])=>['lunch','dinner'].includes(k)))]));}
 const patches=module.decodeTables(stage,stage);for(const patch of patches){const section=manifest.layout[patch.row]?.[11];if(kind==='quiz'){if(section==='overview'){assert.ok(same(patch.path,['quiz']));sections.overview.quiz=patch.value;}else{assert.ok(/^quiz /.test(section)&&patch.path.length===0);sections.quiz[section.slice(5)]=patch.value;}}else{assert.ok(/^route \d{4}-\d\d-\d\d$/.test(section)&&patch.path.length===1&&['lunch','dinner'].includes(patch.path[0]));(sections.route[section.slice(6)]??(sections.route[section.slice(6)]={}))[patch.path[0]]=patch.value;}}
 if(kind==='quiz')quizSchema(sections,manifest,envelope.tabs);else{
  // Only the retained meal anchor/timing is needed for voting, not the guide,
  // imagery or transport descendants of every attraction card.
  const indexed={};for(const name of ['Cards','Card Timing']){const header=cards.headers[name],table=envelope.tabs[name];assert.ok(Array.isArray(table)&&table.length<=20000&&same(table[0],header),'Invalid food anchor columns');const seen=new Set();indexed[name]=table.slice(1).map(cells=>{assert.ok(Array.isArray(cells)&&cells.length<=header.length&&cells.every(v=>typeof v==='string'||typeof v==='number'),'Invalid food anchor row');const row=Object.fromEntries(header.map((h,i)=>[h,cells[i]??''])),id=row['Card ID'],binding=structure.bindings[name][id];assert.ok(binding&&!seen.has(id),'Invalid food anchor identity');seen.add(id);if(name==='Cards'){assert.equal(row.Date,binding.date);assert.equal(String(row.Order),String(binding.index+1));for(const[key,label]of [['sourceOrder','Source order'],['sourceId','Source ID'],['sourcePart','Source part'],['parallelGroup','Parallel group']])assert.equal(String(row[label]),String(binding.anchors[key]));}return row;});assert.ok(same([...seen].sort(),Object.keys(structure.bindings[name]).sort()),'Missing food anchor identity');}
  for(const card of indexed.Cards){const timing=indexed['Card Timing'].find(t=>t['Card ID']===card['Card ID']);if(!['lunch','dinner'].includes(card.Meal))continue;assert.ok(timing,'Missing meal anchor timing');const minutes=typeof timing.Minutes==='string'&&/^[1-9]\d*$/.test(timing.Minutes)?Number(timing.Minutes):timing.Minutes;const stop={sourceId:card['Source ID'],meal:card.Meal,timing:{start:timing.Start,minutes}};const route=sections.route[card.Date]??(sections.route[card.Date]={});(route.stops??(route.stops=[])).push(stop);}
  if(manifest.families.foodPool){const trusted=manifest.families.foodPool;const stage={...structuredClone(trusted),tables:Object.fromEntries(Object.keys(foodPool.headers).map(name=>[name,envelope.tabs[name]]))};const patches=foodPool.decodeTables(stage,trusted);assert.equal(patches.length,1);sections.itineraryRules={foodPool:patches[0].value};sections=foodPool.project(sections,{catalog:true});delete sections.itineraryRules;}
  schema.sectionKeys(sections,trip,{source:true});
 }
 return {data:{sections},revision:digest(envelope)};
}
module.exports={describe,read};
