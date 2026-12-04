const assert=require('node:assert/strict');
const {fixture}=require('./test-schedule-source.cjs');
const {prepare,compile,coverage}=require('../scripts/workbook-flights.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const clone=value=>structuredClone(value);
const rows=fixture(),cell=rows.findIndex(row=>row[11]==='bookings'),bookings=JSON.parse(rows[cell][12]);
bookings.flights=[{
  date:'2030-04-01',departureTerminal:'T1',label:'Fictional outbound',number:'ZZ101',route:'AAA → BBB',routeZh:'甲 → 乙',time:'08:00–10:00',scope:'pre-trip',checkInUrl:'https://example.org/airline/check-in',
  aircraftLayout:{seatGroups:[['A','B','C'],['D','E','F']]},
  preTrip:true,status:'synthetic confirmed',aircraft:'Fictional plane',departureAirport:'AAA',arrivalAirport:'BBB',departureTerminalName:'Synthetic T1',arrivalTerminalName:'Synthetic T2',durationMinutes:120,connectionMinutes:0,
  travellers:[
    {id:'person-one',en:'Person One',zh:'甲',bookingCode:'SYNTHETIC-ONE',seat:'23D',cabin:'Business',ticket:'https://example.org/ticket-one',portrait:'person-one',baggage:'Synthetic baggage',status:'Synthetic status',confirmationEmail:'private@example.invalid',fareClass:'Synthetic fare',addOns:['Synthetic extra','Another extra'],cabinBaggage:'Synthetic cabin bag',checkedBaggage:'Synthetic checked bag',seatSelection:'Synthetic assigned'},
    {id:'person-two',en:'Person Two',zh:'乙',bookingCode:'SYNTHETIC-TWO',seat:null,cabin:'',addOns:[]},
    {id:'person-three',en:'Person Three',zh:'丙',bookingCode:'SYNTHETIC-ONE',seat:'23A'},
    {id:'person-four',en:'Person Four',zh:'丁'},
  ],
},{date:'2030-04-02',number:'ZZ102',route:'BBB → CCC',time:'12:00–13:00',preTrip:false,travellers:[]},
{date:'2030-04-03',number:'ZZ103',route:'CCC → AAA',time:'12:00–13:00'}];
bookings.paymentReceipts=[{bookingCode:'SYNTHETIC-ONE',currency:'SGD',total:10,baseFare:8,taxes:2,status:'paid',source:'synthetic-private-receipt'}];
rows[cell][12]=JSON.stringify(bookings);
const image=Array(32).fill('');image[24]='person-one';image[25]='https://example.org/person-one.webp';image[26]='Person One';image[27]='甲';image[30]='Synthetic fixture';image[31]='https://example.org/synthetic-image';rows.push(image);
const original=clone(rows),stage=prepare(rows,'example');
coverage(); assert.deepEqual(rows,original); assert.equal(stage.scope,'flight-table-staging');
assert.equal(stage.tables['Flight Groups'].length,4);
assert.equal(stage.tables['Aircraft Seats'].length,7);
assert.equal(stage.tables['Passenger Add-ons'].length,3);
const parsed=source=>JSON.parse(source[cell][12]);
assert.deepEqual(parsed(compile(stage,rows,'example')),bookings,'Every field, null, false, zero, empty list and absent field round-trips');
for(const [name,table] of Object.entries(stage.tables)) assert.ok(table.flat().every(v=>!v||typeof v!=='object'),'Every table has ordinary scalar cells: '+name);
assert.ok(!JSON.stringify(stage.tables.Passengers).includes('private@example.invalid'));
assert.ok(!JSON.stringify(stage).includes('synthetic-private-receipt'),'Receipts stay in their original source, outside this conversion');
const formatted=clone(stage);
for(const table of Object.values(formatted.tables))for(const row of table.slice(1))for(let i=0;i<row.length;i++)if(typeof row[i]==='number')row[i]=String(row[i]);
assert.deepEqual(parsed(compile(formatted,rows,'example')),bookings,'Formatted Google integer cells round-trip');
const edited=clone(stage),passengers=edited.tables.Passengers;
passengers[2][passengers[0].indexOf('Seat')]='23B';
passengers[2][passengers[0].indexOf('Cabin')]='Economy';
passengers[2][passengers[0].indexOf('E-ticket URL')]='https://example.org/ticket-two';
const next=compile(edited,rows,'example');
assert.equal(parsed(next).flights[0].travellers[1].seat,'23B');
assert.equal(parsed(next).flights[0].travellers[1].cabin,'Economy');
assert.equal(parsed(next).flights[0].travellers[1].ticket,'https://example.org/ticket-two');
assert.deepEqual(parsed(next).paymentReceipts,bookings.paymentReceipts);
assert.deepEqual(rows,original);
for(let i=0;i<rows.length;i++)if(i!==cell)assert.deepEqual(next[i],rows[i],'Unrelated source rows remain byte-identical');
const source=r=>({trips:{example:importTrip(r,'example')}});
assert.equal(enforcePreservation(compareItineraries(source(rows),source(next))).changes.filter(c=>c.destructive).length,0);
const publicData=projectExport(source(next)),encoded=JSON.stringify(publicData);
assert.ok(!encoded.includes('private@example.invalid')); assert.ok(!encoded.includes('synthetic-private-receipt'));
assert.ok(encoded.includes('https://example.org/ticket-two'));
assert.equal(publicData.trips.example.sections.bookings.flights[0].travellers[1].seat,'23B');
// Physical sorting does not change explicit order or booking grouping.
const sorted=clone(stage);for(const table of Object.values(sorted.tables))table.splice(1,table.length-1,...table.slice(1).reverse());
assert.deepEqual(parsed(compile(sorted,rows,'example')),bookings);
for(const mutate of [
  s=>s.tables.Flights[0].push('Unexpected'),
  s=>s.tables.Passengers.pop(),
  s=>s.tables.Passengers.push(clone(s.tables.Passengers[1])),
  s=>s.tables.Passengers[1][1]='nonexistent-flight',
  s=>s.tables.Passengers[1][2]='flight-1-group-2',
  s=>s.tables.Passengers[2][3]=1,
  s=>s.tables['Flight Groups'][1][1]='flight-2',
  s=>s.tables['Flight Metadata'][1][1]='TRUE',
  s=>s.tables['Flight Metadata'][1][9]='1e2',
  s=>s.tables['Flight Metadata'][1][10]=-1,
  s=>s.tables['Aircraft Seats'][2][2]=1,
  s=>s.tables['Aircraft Seats'][2][3]='A',
  s=>s.tables['Passenger Add-ons'][1][0]='orphan',
  s=>s.tables['Passenger Add-ons'][2][1]=3,
  s=>s.tables['Passenger Metadata'].pop(),
  s=>s.bindings.flights['flight-1'].unexpected='string',
]) { const invalid=clone(stage);mutate(invalid);assert.throws(()=>compile(invalid,rows,'example')); }
const stale=clone(rows);stale[1][9]+=' newer edit';
assert.throws(()=>compile(stage,stale,'example'),/Source changed/);
assert.throws(()=>compile(stage,rows,'wrong'),/Wrong trip/);
const unknown=clone(rows),b=parsed(unknown);b.flights[0].unexpected='must not disappear';unknown[cell][12]=JSON.stringify(b);
assert.throws(()=>prepare(unknown,'example'),/Unsupported Website Data field/);
console.log('Flight table bindings passed: complete public/private fields, booking groups, verified seat groups, null/absent/empty preservation, formatted cells, stable ordering, edits, stale-source rejection, strict references/schema, unchanged receipts/unrelated rows and public privacy. Staging only.');
