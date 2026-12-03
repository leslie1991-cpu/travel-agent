const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const {prepare,compile,decode,patches,structure,headers}=require('../scripts/workbook-booking-records.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {checkPrivacy}=require('../scripts/privacy-check.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const pair=['Synthetic booking detail','测试预订详情'];
const rows=tripRows(0),bookingRow=rows.findIndex(r=>r[11]==='bookings'),bookings=JSON.parse(rows[bookingRow][12]);
bookings.hotel.address='Example Road';bookings.hotel.breakfastZh='早餐';
Object.assign(bookings.paymentReceipts[0],{approvedPayments:[0,123.45],receipt:'https://example.org/synthetic-receipt',bookingDate:'2098-12-01',balanceDue:0,changeFee:0,fare:'Example fare',seatFees:0});
bookings.documents.push({name:['Passport guidance','护照指引'],status:'missing',category:'other'});rows[bookingRow][12]=JSON.stringify(bookings);
const restaurant={name:pair,address:'Synthetic address',hours:['Open daily','每天开放'],priceNote:'Original currency',website:'https://example.org/restaurant',source:'https://example.org/menu',maps:'https://www.google.com/maps/',phone:'000000000',notes:pair,dinnerBudgetJPY:[1000,2000],budgetBasis:'Synthetic budget',tabelogUrl:'https://example.org/rating',reservationPolicy:pair,checked:'2098-12-01',tabelogRating:3.5,tabelogReviewCount:100,reservationUrl:'https://example.org/reserve'};
function configRow(key,value){const row=Array(30).fill('');row[11]=key;row[12]=JSON.stringify(value);rows.push(row);return rows.length-1;}
const item={id:'synthetic-food',category:'food',name:pair,date:'2099-01-01',status:'pending',bookingOpens:null,notes:pair,bookingUrl:null,releaseRule:'Synthetic advance booking',releaseTimeZone:'Asia/Tokyo',releaseTime:'09:00',releaseTimeSingapore:'08:00',releaseRuleVerified:false,releaseSource:'https://example.org/booking',releaseTimeLookup:'https://example.org/time',bookingRequired:true,passengerCount:1,travellers:1,deadline:'2098-12-30',paymentStatus:'unknown',confirmationReference:'',paymentDue:'Before visit',documents:[{name:pair,status:'missing'}],restaurantOptions:[restaurant]};
const checklistRow=configRow('bookingChecklist',{asOf:'2098-12-01',windowDatesAreEstimates:true,releaseRulesChecked:'2098-12-01',items:[item],categoryOrder:['food'],completionRules:{exclude:['cancelled'],separate:['optional'],confirmed:['confirmed']}});
const planningRow=configRow('planning',{items:[{id:'synthetic-later',name:pair,status:'deferred',reason:pair,sourceId:'synthetic-original-stop',proposedDate:'2099-01-02',sources:['https://example.org/planning']}]});
const routeRow=rows.findIndex(row=>String(row[11]).startsWith('route ')),route=JSON.parse(rows[routeRow][12]);route.pendingAlternatives=[{id:'synthetic-option',name:pair,status:'pending',notes:pair,proposedDate:'2099-01-02',sourceId:'synthetic-retained-stop',sources:['https://example.org/alternative']}];rows[routeRow][12]=JSON.stringify(route);
const before=structuredClone(rows),stage=prepare(rows,'example'),next=compile(stage,rows,'example');
const hotelDateList=structuredClone(rows),dateBooking=JSON.parse(hotelDateList[bookingRow][12]);dateBooking.hotel.dates=['2099-01-01','2099-01-02','2099-01-03'];hotelDateList[bookingRow][12]=JSON.stringify(dateBooking);const datesStage=prepare(hotelDateList,'example');assert.equal(datesStage.tables['Booking Hotel'][1][headers['Booking Hotel'].indexOf('Dates')],'2099-01-01\n2099-01-02\n2099-01-03');assert.deepEqual(JSON.parse(compile(datesStage,hotelDateList,'example')[bookingRow][12]).hotel.dates,dateBooking.hotel.dates,'Hotel date lists use one date per line; scalar source dates remain scalar');
const source=rows=>({trips:{example:importTrip(rows,'example')}});
assert.deepEqual(rows,before);assert.equal(digest(source(next)),digest(source(rows)));assert.equal(digest(projectExport(source(next))),digest(projectExport(source(rows))));checkPrivacy(projectExport(source(next)),{includePublicFlightDetails:true});
assert.ok(!JSON.stringify(projectExport(source(next))).includes('private-metadata-payment'));
const payload=decode(stage);assert.deepEqual(payload.bookings.hotel,bookings.hotel);assert.deepEqual(payload.bookings.paymentReceipts,bookings.paymentReceipts);assert.ok(!Object.hasOwn(payload.bookings,'flights'));assert.deepEqual(payload.bookingChecklist,JSON.parse(rows[checklistRow][12]));assert.deepEqual(payload.planning,JSON.parse(rows[planningRow][12]));assert.deepEqual(payload[rows[routeRow][11]],{pendingAlternatives:route.pendingAlternatives});
const manifest=structure(stage);assert.ok(Object.values(manifest.tables).every(table=>table.length===1));assert.ok(!JSON.stringify(manifest).includes('private-metadata-payment'));assert.ok(!JSON.stringify(manifest).includes(pair[0]));assert.deepEqual(decode({...manifest,tables:structuredClone(stage.tables)}),payload);assert.ok(patches(stage).every(p=>Number.isSafeInteger(p.row)&&Array.isArray(p.path)&&Object.hasOwn(p,'value')));assert.ok(!patches(stage).some(p=>p.path[0]==='flights'));
for(const transform of [s=>{for(const t of Object.values(s.tables))for(const r of t.slice(1))for(let c=0;c<r.length;c++)r[c]=String(r[c]);},s=>{for(const t of Object.values(s.tables))t.splice(1,t.length-1,...t.slice(1).reverse());}]){const modified=structuredClone(stage);transform(modified);assert.equal(digest(source(compile(modified,rows,'example'))),digest(source(rows)));}
const edited=structuredClone(stage);edited.tables['Checklist Items'][1][headers['Checklist Items'].indexOf('Notes')]='Prepared useful replacement';const changed=compile(edited,rows,'example');assert.equal(JSON.parse(changed[checklistRow][12]).items[0].notes[0],'Prepared useful replacement');assert.deepEqual(JSON.parse(changed[bookingRow][12]).flights,bookings.flights);for(let i=0;i<rows.length;i++)if(i!==checklistRow)assert.deepEqual(changed[i],rows[i]);
for(const mutate of [
 s=>s.tables['Booking Receipts'].pop(),s=>s.tables['Booking Documents'].push(s.tables['Booking Documents'][1]),
 s=>s.tables['Checklist Items'][0].push('Unknown'),s=>s.tables['Checklist Items'][1][headers['Checklist Items'].indexOf('Item key')]='changed-id',
 s=>s.tables['Checklist Items'][1][headers['Checklist Items'].indexOf('Date')]='2099-01-02',
 s=>s.tables['Booking Receipts'][1][headers['Booking Receipts'].indexOf('Booking reference')]='REASSIGNED',
 s=>s.tables['Receipt Payments'][1][1]='orphan',s=>s.tables['Receipt Payments'][2][2]=1,
 s=>s.tables['Checklist Rules'][1][1]='unknown',s=>s.tables['Checklist Documents'][1][1]='orphan',
 s=>s.tables['Checklist Restaurants'][1][headers['Checklist Restaurants'].indexOf('Budget JPY max')]='',
 s=>s.tables['Checklist Restaurants'][1][headers['Checklist Restaurants'].indexOf('Address (中文)')]='Requires type conversion',
 s=>s.tables['Planning Sources'][1][1]='orphan',s=>s.tables['Deferred Items'][1][1]='2099-01-02',
 s=>s.tables['Hotel Private'][1][headers['Hotel Private'].indexOf('Rooms')]='1e2',
 s=>s.tables['Checklist Items'][1][headers['Checklist Items'].indexOf('Booking required')]='perhaps',
 s=>s.tables.Unknown=[['unknown']],s=>s.bindings.sections.bookings.fields.unexpected='string',
 ]){const invalid=structuredClone(stage);mutate(invalid);assert.throws(()=>compile(invalid,rows,'example'));}
const nullable=structuredClone(rows),nb=JSON.parse(nullable[bookingRow][12]);nb.documents=null;nb.hotel=null;nullable[bookingRow][12]=JSON.stringify(nb);const nc=JSON.parse(nullable[checklistRow][12]);nc.categoryOrder=null;nc.completionRules=null;nc.items[0].documents=null;nc.items[0].restaurantOptions=null;nc.items[0].record=null;nullable[checklistRow][12]=JSON.stringify(nc);assert.equal(digest(source(compile(prepare(nullable,'example'),nullable,'example'))),digest(source(nullable)),'Source-accepted null parents remain null');
const empty=structuredClone(rows),eb=JSON.parse(empty[bookingRow][12]);eb.documents=[];eb.hotel={};eb.paymentReceipts=[];empty[bookingRow][12]=JSON.stringify(eb);assert.equal(digest(source(compile(prepare(empty,'example'),empty,'example'))),digest(source(empty)),'Empty lists/objects remain distinct from absence/null');
const finite=structuredClone(rows),fb=JSON.parse(finite[bookingRow][12]);fb.paymentReceipts[0].approvedPayments=[1e-7,1e21,-0.01];finite[bookingRow][12]=JSON.stringify(fb);const fs=prepare(finite,'example');for(const t of Object.values(fs.tables))for(const r of t.slice(1))for(let c=0;c<r.length;c++)r[c]=String(r[c]);assert.equal(digest(source(compile(fs,finite,'example'))),digest(source(finite)),'Canonical finite-number text retains tiny, large and negative source amounts');
const stale=structuredClone(rows);stale[1][9]+=' newer';assert.throws(()=>compile(stage,stale,'example'),/Source changed/);assert.throws(()=>compile(stage,rows,'other'),/Wrong trip/);
console.log('Booking entities passed: hotel/private requests, standard+mileage receipts/payments, documents, complete checklist/rules/records/restaurants, planning/deferred sources; standalone decode, strict identities/types/nulls, privacy and untouched flights/finance.');
