const assert=require('node:assert/strict');
const authority=require('../scripts/booking-source-authority.cjs');
const booking=require('../scripts/booking-source.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),entity=require('../scripts/entity-sheet-source.cjs'),{digest}=require('../scripts/itinerary-diff.cjs'),{tripRows}=require('./fixtures/site.cjs');
const copy=structuredClone,trip='example',workbook='synthetic-workbook',version='11111111-1111-4111-8111-111111111111',owned=['bookings','bookingChecklist','stays'];
function change(rows,name,fn){const row=rows.find(r=>r[11]===name),value=JSON.parse(row[12]);fn(value);row[12]=JSON.stringify(value);}
function add(rows,name,value){rows.push([...Array(11).fill(''),name,JSON.stringify(value)]);}
function rows(){
 const r=tripRows(0);r[1][4]='Example Hotel';r[2][4]='Example Hotel';
 add(r,'bookingChecklist',{asOf:'2098-12-01',recordLinks:'required',items:[{id:'flight-example',category:'flight',name:['Flight','航班'],date:'2099-01-01',status:'pending_confirmation',record:{kind:'flight',date:'2099-01-01',number:'SQ622'},documents:null},{id:'stay-example',category:'hotel',name:['Stay','住宿'],date:'2099-01-01',status:'confirmed',record:{kind:'stay',date:'2099-01-01',stay:'Example Hotel'},documents:[{name:['Voucher','凭证'],url:'https://drive.google.com/file/d/synthetic-stay/view',status:'available'}]},{id:'cancelled-example',category:'food',name:['Cancelled reservation','已取消预订'],status:'cancelled',record:null,bookingOpens:null,documents:[{name:['Confirmation','确认'],status:'missing'}]}],categoryOrder:null,completionRules:null});
 add(r,'planning',{items:[{id:'retained-plan',name:['Retained plan','保留计划'],status:'deferred',reason:['Later','稍后'],sources:['https://example.org/plan']}]});
 change(r,'route 2099-01-01',v=>v.pendingAlternatives=[{id:'retained-deferred',name:['Retained alternative','保留备选'],status:'pending',notes:['Pending evidence','待核实'],sourceId:'example-garden-1',sources:['https://example.org/deferred']}]);
 return r;
}
function source(r,sharedProfiles=null){
 const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'],stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(r,trip)])),{manifest,tables}=reader.prepare(r,trip,stages);
 return JSON.parse(JSON.stringify({sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles,linkedFinance:JSON.parse(r.find(x=>x[11]==='finances')[12])}));
}
function prepared(packet){const context={registry:{trip,revision:4,digest:digest('registry')},source:{workbook,manifestDigest:digest(packet.manifest),capturedAt:'2026-12-09T00:00:00.000Z'},expectedHead:null,provenance:{evidenceDigest:digest('evidence'),reviewDigest:digest('review')},managed:{current:null},includePublicFlightDetails:true};return booking.prepare(packet,context);}
function projection(packet){const p=prepared(packet);return authority.prepare({trip,mode:'active',revision:3,version,sourceBinding:{workbook,manifestDigest:digest(packet.manifest)},bookingDigest:p.bookingDigest,publicDigest:p.public.projectionDigest,sections:p.private.sections,families:p.private.families});}
function options(p){return {expected:{trip:p.trip,workbook:p.sourceBinding.workbook,revision:p.revision,version:p.version,bookingDigest:p.bookingDigest,publicDigest:p.publicDigest,digest:p.digest},includePublicFlightDetails:true};}
function compose(packet,p){return authority.compose(packet,p,options(p));}
function resign(value){const {digest:ignored,...body}=value;value.digest=digest(body);return value;}
const nonbooking=model=>{const out=copy(model);for(const k of owned)delete out.sections[k];return out;};
let passed=0;function run(name,fn){try{fn();passed++;}catch(error){error.message=name+': '+error.message;throw error;}}
const physical=source(rows()),p=projection(physical);
run('strict accepted three-family projection and exact physical/effective no-op parity',()=>{
 const before=copy({physical,p}),result=compose(physical,p),baseline=entity.compile(physical);assert.equal(authority.verify(p),true);assert.deepEqual(result.physical.packet,physical);assert.deepEqual(result.physical.compiled,baseline);assert.equal(result.physical.packetDigest,digest(physical));assert.equal(result.physical.manifestDigest,digest(physical.manifest));assert.equal(result.physical.sourceDigest,baseline.sourceDigest);assert.deepEqual(result.effective,baseline);assert.deepEqual({physical,p},before);assert.deepEqual(result.authority.sourceBinding,p.sourceBinding);
 const wire=JSON.stringify(p);for(const excluded of ['managed','context','provenance','capture','retained-plan','retained-deferred','finances','example-city'])assert.ok(!wire.includes('"'+excluded+'"'));
 assert.equal(p.sections.bookingChecklist.items[2].status,'cancelled');assert.equal(p.sections.bookingChecklist.items[0].documents,null);assert.equal(p.sections.bookingChecklist.items[2].record,null);
});
run('accepted booking changes replace only owned sections; historical family roots never transplanted',()=>{
 const next=rows();change(next,'bookings',b=>{b.flights[0].route='Updated airport → Current city';b.hotel.paymentMethod='updated-private-evidence';b.documents.push({name:['Private stay','私人住宿'],category:'hotel',url:'https://drive.google.com/file/d/private-reference/view'});});change(next,'stays',s=>s['Example Hotel'].amenities.gym=true);
 const accepted=projection(source(next)),before=copy(physical),result=compose(physical,accepted),baseline=entity.compile(physical);
 assert.notEqual(accepted.families.flights.sourceRevision,physical.manifest.sourceRevision);assert.deepEqual(result.physical.packet,physical);assert.deepEqual(physical,before);assert.notEqual(result.effective.sourceDigest,result.physical.sourceDigest);assert.equal(result.effective.source.sections.bookings.flights[0].route,'Updated airport → Current city');assert.equal(result.effective.source.sections.bookings.hotel.paymentMethod,'updated-private-evidence');assert.equal(result.effective.source.sections.stays['Example Hotel'].amenities.gym,true);
 assert.deepEqual(nonbooking(result.effective.source),nonbooking(baseline.source));assert.deepEqual(nonbooking(result.effective.model),nonbooking(baseline.model));assert.deepEqual(nonbooking(result.effective.public.trips.example),nonbooking(baseline.public.trips.example));assert.deepEqual(result.effective.source.sections.planning,baseline.source.sections.planning);assert.deepEqual(result.effective.source.sections.route['2099-01-01'].pendingAlternatives,baseline.source.sections.route['2099-01-01'].pendingAlternatives);
 const publicWire=JSON.stringify(result.effective.public);for(const privateText of ['updated-private-evidence','private-reference','private-metadata','synthetic-stay'])assert.ok(!publicWire.includes(privateText));assert.ok(JSON.stringify(accepted).includes('private-reference'));
 for(const [i,row]of result.effective.rows.entries())if(!owned.includes(row[11]))assert.deepEqual(row,baseline.rows[i]);
});
run('current itinerary structural root may evolve independently of historical accepted source binding',()=>{
 const evolved=rows();evolved[1][9]+=' Additional current itinerary detail.';const current=source(evolved);assert.notEqual(digest(current.manifest),p.sourceBinding.manifestDigest);const result=compose(current,p);assert.match(result.effective.source.days[0].stops[0].description??JSON.stringify(result.effective.source.days[0]),/Additional current itinerary detail/);assert.equal(result.authority.sourceBinding.manifestDigest,p.sourceBinding.manifestDigest);assert.deepEqual(result.physical.packet.manifest,current.manifest);
});
run('Registry portrait display projection survives without changing archived source image metadata',()=>{
 const r=rows();change(r,'overview',v=>v.participants=[{id:'owner',name:['Old name','旧名'],image:'example-portrait'}]);r.push([...Array(24).fill(''),'example-portrait','/images/jp3/kobe-2.webp','Old portrait','旧头像']);
 const shared={Users:[['User ID','Name','姓名','Portrait asset'],['owner','Current name','现名','example-portrait']],'Profile media':[['Asset ID','URL','Alt','替代文字','Credit','Source URL'],['example-portrait','https://example.org/current.jpg','Current portrait','现头像','Example author','https://example.org/source']]};
 const packet=source(r,shared),accepted=projection(packet),result=compose(packet,accepted),baseline=entity.compile(packet);assert.deepEqual(result.physical.compiled,baseline);assert.equal(result.effective.source.images['example-portrait'].path,'/images/jp3/kobe-2.webp');assert.equal(result.effective.model.images['example-portrait'].path,'https://example.org/current.jpg');assert.deepEqual(result.effective.sharedAssetProjectionChanges,['example-portrait']);assert.deepEqual(nonbooking(result.effective.public.trips.example),nonbooking(baseline.public.trips.example));
});
run('active D1 Registry source keeps current roster/portraits, physical archive and route binding',()=>{
 const r=rows();change(r,'overview',v=>v.participants=[{id:'owner',name:['Old owner','旧名'],image:'example-portrait'}]);r.push([...Array(24).fill(''),'example-portrait','/images/jp3/kobe-2.webp','Archived portrait','存档头像']);
 const shared={Users:[['User ID','Name','姓名','Portrait asset'],['owner','Current owner','现名','example-portrait']],'Profile media':[['Asset ID','URL','Alt','替代文字','Credit','Source URL'],['example-portrait','https://example.org/portrait.jpg','Current portrait','现头像','Example author','https://example.org/source']]};
 const packet=source(r,shared),registry='synthetic-registry-identity-123456';packet.registryAuthority={v:1,ok:true,mode:'active',revision:7,trip,record:{code:'EX',name:'Example',nameZh:'示例',start:'2099-01-01',end:'2099-01-02',spreadsheet:workbook,filename:'',key:trip,flag:'',timezone:'Asia/Singapore',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'},route:{sourceFormat:entity.format,workbook,registry,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(packet.manifest),finance:{sheet:packet.manifest.finance.sourceTab,cell:packet.manifest.finance.sourceCell}},participants:[['User ID','Order','Participation'],['owner',1,'attended']],sharedProfiles:copy(shared)};
 const accepted=projection(packet),result=compose(packet,accepted);assert.deepEqual(result.physical.packet.registryAuthority,packet.registryAuthority);assert.equal(result.effective.model.sections.overview.participants[0].name[0],'Current owner');assert.equal(result.effective.model.images['example-portrait'].path,'https://example.org/portrait.jpg');assert.deepEqual(nonbooking(result.effective.model),nonbooking(result.physical.compiled.model));
 const wrong=copy(accepted);wrong.sourceBinding.workbook='another-workbook';resign(wrong);assert.throws(()=>compose(packet,wrong),/route workbook differs/);
});
run('missing/empty/null booking fields remain distinct and private documents retain original refs',()=>{
 for(const documents of [null,[],undefined]){const r=rows();change(r,'bookings',b=>{b.hotel=null;if(documents===undefined)delete b.documents;else b.documents=documents;delete b.paymentReceipts;delete b.flights[0].travellers[0].checkedBaggage;});const packet=source(r),accepted=projection(packet),result=compose(physical,accepted),b=result.effective.source.sections.bookings;assert.equal(b.hotel,null);assert.equal(Object.hasOwn(b,'documents'),documents!==undefined);if(documents!==undefined)assert.deepEqual(b.documents,documents);assert.ok(!Object.hasOwn(b,'paymentReceipts'));assert.ok(!Object.hasOwn(b.flights[0].travellers[0],'checkedBaggage'));}
});
run('strict envelope refuses unknown and invalid identity/head/source metadata',()=>{
 for(const mutate of [v=>v.extra=true,v=>v.mode='prepared',v=>v.mode='paused',v=>v.trip='OTHER',v=>v.revision=-1,v=>v.version='invalid',v=>v.sourceBinding.extra=true,v=>v.sourceBinding.workbook='../workbook',v=>v.sourceBinding.manifestDigest='bad',v=>v.bookingDigest='0'.repeat(64),v=>v.families.flights.trip='other',v=>v.families.stays.sourceRevision=digest('different'),v=>v.sections.finances={}]){const bad=copy(p);mutate(bad);resign(bad);assert.throws(()=>authority.verify(bad));}
 const bad=copy(p);bad.digest='0'.repeat(64);assert.throws(()=>authority.verify(bad));
});
run('trusted expected head and source workbook bindings cannot be inferred or bypassed by same slug',()=>{
 for(const key of Object.keys(options(p).expected)){const settings=options(p);settings.expected[key]=key==='revision'?99:key==='workbook'?'different-workbook':'different';assert.throws(()=>authority.compose(physical,p,settings));}
 const settings=options(p);settings.expected.extra=true;assert.throws(()=>authority.compose(physical,p,settings));assert.throws(()=>authority.compose(physical,p,{...options(p),extra:true}));assert.throws(()=>authority.compose(physical,p,{...options(p),includePublicFlightDetails:false}));
});
run('planning/deferred rows/bindings and alternate families never enter narrow projection',()=>{
 for(const mutate of [v=>v.families.context=physical.manifest.families.context,v=>v.families.bookingRecords.bindings.sections.planning=copy(physical.manifest.families.bookingRecords.bindings.sections.planning),v=>v.families.bookingRecords.tables['Planning Items'].push(copy(physical.tables['Planning Items'][1])),v=>v.families.bookingRecords.bindings.tables['Planning Items'].extra={fields:{}},v=>v.families.bookingRecords.tables['Deferred Items'].push(copy(physical.tables['Deferred Items'][1]))]){const bad=copy(p);mutate(bad);resign(bad);assert.throws(()=>authority.verify(bad));}
});
run('original codec identities, headers, bindings, exact reconstructed sections are enforced',()=>{
 for(const mutate of [v=>v.families.flights.tables.Flights[1][0]='renamed-flight',v=>v.families.flights.tables.Passengers[1][1]='orphan',v=>v.families.stays.tables.Stays[1][0]='renamed-stay',v=>v.families.stays.tables.Stays[0].push('Unknown'),v=>delete v.families.flights.bindings.passengers,v=>v.sections.bookings.hotel.name='Different from encoded',v=>v.families.bookingRecords.tables['Checklist Items'][1][1]=99]){const bad=copy(p);mutate(bad);bad.bookingDigest=digest(bad.sections);resign(bad);assert.throws(()=>authority.verify(bad));}
});
run('public projection digest is verified only after actual current-trip schema and redaction',()=>{
 const bad=copy(p);bad.publicDigest=digest(bad.sections);resign(bad);assert.equal(authority.verify(bad),true,'Standalone private verification cannot certify current-trip redaction/references');assert.throws(()=>compose(physical,bad),/public digest differs/);
});
run('current itinerary stay periods and linked flight references fail closed on conflicts',()=>{
 const current=rows();current[1][4]='';current[2][4]='';current.splice(current.findIndex(r=>r[11]==='bookingChecklist'),1);const physicalNoChecklist=source(current),acceptedRows=rows();change(acceptedRows,'bookingChecklist',v=>v.items=v.items.filter(i=>i.category!=='hotel'));const missingSection=projection(source(acceptedRows));assert.throws(()=>compose(physicalNoChecklist,missingSection),/Unsupported booking section layout/);
 const noStayPeriod=rows();noStayPeriod[1][4]='';noStayPeriod[2][4]='';change(noStayPeriod,'bookingChecklist',v=>v.items=v.items.filter(i=>i.category!=='hotel'));const validCurrent=source(noStayPeriod);assert.throws(()=>compose(validCurrent,p),/Unknown linked stay period/);
 // A current archive already invalid against its own itinerary is an explicit
 // limitation of this inactive slice; the normal compiler is left unchanged.
 const broken=copy(physical);const lodgingColumn=broken.tables.Days[0].indexOf('Lodging');for(const row of broken.tables.Days.slice(1))row[lodgingColumn]='';assert.throws(()=>compose(broken,p));
});
run('source table/manifest/layout tampering is never repaired or hidden by booking authority',()=>{
 for(const mutate of [v=>v.tables.Passengers[1][1]='orphan',v=>v.manifest.sourceRevision=digest('other'),v=>v.tables['Planning Items'][1][0]='missing-binding',v=>v.linkedFinance.extra='unknown',v=>v.manifest.layout.push(copy(v.manifest.layout[1]))]){const bad=copy(physical);mutate(bad);assert.throws(()=>compose(bad,p),String(mutate));}
});
run('section addition/removal is explicit unsupported layout, never append/drop',()=>{
 const r=rows();r.splice(r.findIndex(row=>row[11]==='bookingChecklist'),1);const without=source(r),acceptedWithout=projection(without);assert.throws(()=>compose(physical,acceptedWithout),/Unsupported booking section layout/);assert.throws(()=>compose(without,p),/Unsupported booking section layout/);assert.deepEqual(compose(without,acceptedWithout).effective,entity.compile(without));
});
run('nonJSON objects/accessors/unsafe keys/cycles/oversize fail without executing accessors',()=>{
 let getter=false;for(const mutate of [v=>v.extra=undefined,v=>v.extra=Infinity,v=>v.extra=1n,v=>v.extra=new Date(),v=>v.extra=v,v=>v.extra=Array(2),v=>{v.extra=['x'];v.extra.extra='not-json';},v=>Object.defineProperty(v,'extra',{enumerable:true,get(){getter=true;return 'unsafe';}}),v=>Object.defineProperty(v,'toJSON',{value(){getter=true;return {};}}),v=>v.extra=JSON.parse('{"__proto__":{}}')]){const bad=copy(p);mutate(bad);assert.throws(()=>authority.verify(bad));}assert.equal(getter,false);assert.throws(()=>authority.verify({oversize:'食'.repeat(Math.ceil(authority.MAX_BYTES/3))}),/size limit/);
});
run('module performs no network/writes and keeps caller inputs independent of output mutations',()=>{
 const previous=globalThis.fetch;globalThis.fetch=()=>{throw Error('network forbidden');};try{const packet=copy(physical),accepted=copy(p),before=copy({packet,accepted}),result=compose(packet,accepted);result.physical.packet.tables.Flights[1][0]='caller mutation';result.effective.source.sections.bookings.hotel.name='caller mutation';assert.deepEqual({packet,accepted},before);}finally{globalThis.fetch=previous;}
});
run('same pure module runs through existing Apps Script ES2020 bundler/runtime adapters',()=>{
 const vm=require('node:vm'),crypto=require('node:crypto'),bundle=require('../scripts/apps-script-bundle.cjs').bundle('booking-source-authority','BookingAuthority',{discover:true});
 const context=vm.createContext({Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,wire)=>[...crypto.createHash('sha256').update(wire).digest()]},physicalWire:JSON.stringify(physical),projectionWire:JSON.stringify(p),optionsWire:JSON.stringify(options(p))});
 vm.runInContext(bundle,context);vm.runInContext('var result=BookingAuthority.compose(JSON.parse(physicalWire),JSON.parse(projectionWire),JSON.parse(optionsWire));var outputWire=JSON.stringify(result);',context);
 assert.deepEqual(JSON.parse(context.outputWire),JSON.parse(JSON.stringify(compose(physical,p))));
});
console.log(JSON.stringify({suite:'booking-source-authority',passed,inactive:true,io:false}));
