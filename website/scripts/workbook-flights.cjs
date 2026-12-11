// Reversible flight-table staging, not a registered source or live writer.
const assert = require('node:assert/strict');
const {inventory} = require('./workbook-contract.cjs');
const {digest} = require('./itinerary-diff.cjs');
const {shapes} = require('./website-schema.cjs');
const {sourceFields} = require('./source-metadata.cjs');
const copy = value => structuredClone(value);
const maps = {
  Flights: {date:'Date', departureTerminal:'Departure terminal', label:'Label', number:'Number', route:'Route', routeZh:'路线', time:'Time', scope:'Scope', checkInUrl:'Check-in URL'},
  Passengers: {id:'Participant ID', en:'Name', zh:'姓名', baggage:'Baggage', cabin:'Cabin', seat:'Seat', status:'Status', ticket:'E-ticket URL', portrait:'Portrait asset'},
  'Flight Metadata': {preTrip:'Pre-trip', status:'Status', aircraft:'Aircraft', departureAirport:'Departure airport', arrivalAirport:'Arrival airport', departureTerminalName:'Departure terminal name', arrivalTerminalName:'Arrival terminal name', durationMinutes:'Duration minutes', connectionMinutes:'Connection minutes'},
  'Passenger Metadata': {confirmationEmail:'Confirmation email', fareClass:'Fare code', cabinBaggage:'Cabin baggage', checkedBaggage:'Checked baggage', seatSelection:'Seat selection'},
};
const headers = {
  Flights:['Flight ID','Order',...Object.values(maps.Flights)],
  'Flight Groups':['Group ID','Flight ID','Booking reference'],
  Passengers:['Passenger row ID','Flight ID','Group ID','Order',...Object.values(maps.Passengers)],
  'Aircraft Seats':['Flight ID','Group order','Seat order','Letter'],
  'Flight Metadata':['Flight ID',...Object.values(maps['Flight Metadata'])],
  'Passenger Metadata':['Passenger row ID',...Object.values(maps['Passenger Metadata'])],
  'Passenger Add-ons':['Passenger row ID','Order','Add-on'],
};
const definitions = {
  Flights:['bookings.flights[]',['travellers','aircraftLayout']],
  Passengers:['bookings.flights[].travellers[]',['bookingCode']],
};
function coverage() {
  for (const [table,[path,children]] of Object.entries(definitions)) assert.deepEqual(
    [...Object.keys(maps[table]),...children].sort(), shapes[path].split(' ').sort(), 'Review flight column bindings after schema change');
  for (const [table,path,children] of [['Flight Metadata','bookings.flights[]',[]],['Passenger Metadata','bookings.flights[].travellers[]',['addOns']]]) assert.deepEqual(
    [...Object.keys(maps[table]),...children].sort(), Object.keys(sourceFields[path]).sort(), 'Review private flight column bindings after schema change');
}
function cells(value, table) {
  return Object.keys(maps[table]).map(key => {
    const v = value[key];
    assert.ok(v === undefined || v === null || ['string','number','boolean'].includes(typeof v), 'Unsupported flight scalar shape: '+key);
    return v === undefined || v === null ? '' : typeof v === 'boolean' ? (v ? 'yes':'no') : v;
  });
}
function present(value) { return Object.fromEntries(Object.entries(value).map(([key,v]) => [key, v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v])); }
function prepare(rows, trip, {storedAssetPaths} = {}) {
  coverage(); inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
  const index = rows.findIndex((row,i) => i && row[11] === 'bookings');
  assert.ok(index > 0,'Missing bookings source');
  const bookings = JSON.parse(rows[index][12]);
  assert.ok(Array.isArray(bookings.flights),'Missing flight records');
  const tables = Object.fromEntries(Object.entries(headers).map(([name,h]) => [name,[h.slice()]]));
  const bindings = {flights:{},passengers:{},groups:{}};
  bookings.flights.forEach((flight,fi) => {
    const id = 'flight-'+(fi+1), groups = new Map();
    bindings.flights[id] = present(flight);
    tables.Flights.push([id,fi+1,...cells(flight,'Flights')]);
    tables['Flight Metadata'].push([id,...cells(flight,'Flight Metadata')]);
    if (flight.aircraftLayout) flight.aircraftLayout.seatGroups.forEach((group,g) => group.forEach((letter,s) => tables['Aircraft Seats'].push([id,g+1,s+1,letter])));
    assert.ok(flight.travellers === undefined || Array.isArray(flight.travellers),'Unsupported traveller shape');
    (flight.travellers??[]).forEach((person,pi) => {
      const pid = id+'-passenger-'+(pi+1), reference = person.bookingCode??'';
      assert.ok(typeof reference === 'string','Unsupported booking-reference shape');
      if (!groups.has(reference)) {
        const gid = id+'-group-'+(groups.size+1); groups.set(reference,gid);
        tables['Flight Groups'].push([gid,id,reference]); bindings.groups[gid]=id;
      }
      const gid=groups.get(reference);
      bindings.passengers[pid]={flight:id,group:gid,fields:present(person)};
      tables.Passengers.push([pid,id,gid,pi+1,...cells(person,'Passengers')]);
      tables['Passenger Metadata'].push([pid,...cells(person,'Passenger Metadata')]);
      (person.addOns??[]).forEach((value,a) => tables['Passenger Add-ons'].push([pid,a+1,value]));
    });
  });
  return {version:1,scope:'flight-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
const exact = (value, keys, label) => assert.ok(value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length===keys.length && keys.every(key=>Object.hasOwn(value,key)), 'Unexpected '+label);
function integer(value) {
  if(typeof value==='string' && /^(?:0|[1-9]\d*)$/.test(value)) value=Number(value);
  assert.ok(Number.isSafeInteger(value)&&value>=0,'Expected canonical nonnegative integer'); return value;
}
function ordered(items, field) {
  const sorted=items.slice().sort((a,b)=>a[field]-b[field]);
  sorted.forEach((item,i)=>assert.equal(item[field],i+1,'Missing or duplicate order')); return sorted;
}
function compile(stage,rows,trip){
 assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since flights staging');
 const baseline=prepare(rows,trip),patches=decodeTables(stage,baseline),next=require('./workbook-table-assembly.cjs').applyPatches(rows,patches);
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function decodeTables(stage,baseline) {
  const trip=baseline.trip;
  exact(stage,['version','scope','trip','sourceRevision','bindings','tables'],'flight staging envelope');
  assert.equal(stage.version,1); assert.equal(stage.scope,'flight-table-staging'); assert.equal(stage.trip,trip,'Wrong trip');
  assert.equal(stage.sourceRevision,baseline.sourceRevision,'Source changed since flight-table staging');
  assert.deepEqual(stage.bindings,baseline.bindings,'Flight bindings were modified');
  exact(stage.tables,Object.keys(headers),'flight tables');
  const data={};
  for (const [name,header] of Object.entries(headers)) {
    const table=stage.tables[name]; assert.ok(Array.isArray(table)&&table.length<=10000,'Invalid flight table');
    assert.deepEqual(table[0],header,'Unexpected flight columns: '+name);
    data[name]=table.slice(1).map(row=>{
      assert.ok(Array.isArray(row)&&row.length<=header.length,'Unexpected flight row columns');
      const result=Object.fromEntries(header.map((key,i)=>[key,row[i]??'']));
      for(const key of ['Order','Group order','Seat order','Duration minutes','Connection minutes']) if(Object.hasOwn(result,key)&&result[key]!=='') result[key]=integer(result[key]);
      for(const [key,v] of Object.entries(result)) assert.ok(['string','number','boolean'].includes(typeof v),'Invalid flight cell type: '+key);
      return result;
    });
  }
  function indexed(table,id,expected) {
    const map=new Map();
    for(const row of data[table]) { assert.ok(!map.has(row[id]),'Duplicate '+table+' identity'); map.set(row[id],row); }
    assert.deepEqual([...map.keys()].sort(),Object.keys(expected).sort(),'Missing or unexpected '+table+' identity'); return map;
  }
  const flights=indexed('Flights','Flight ID',stage.bindings.flights);
  const groups=indexed('Flight Groups','Group ID',stage.bindings.groups);
  const people=indexed('Passengers','Passenger row ID',stage.bindings.passengers);
  const flightMeta=indexed('Flight Metadata','Flight ID',stage.bindings.flights);
  const personMeta=indexed('Passenger Metadata','Passenger row ID',stage.bindings.passengers);
  const scalar=(out,table,row,fields) => {
    for(const [key,col] of Object.entries(maps[table])) {
      let value=row[col];
      if(value===''&&!Object.hasOwn(fields,key)) continue;
      if(value===''&&fields[key]==='null') value=null;
      else if(key==='preTrip') { assert.ok(['yes','no'].includes(value),'Use yes/no for Pre-trip'); value=value==='yes'; }
      else if(!['durationMinutes','connectionMinutes'].includes(key)) assert.equal(typeof value,'string','Expected text cell: '+col);
      out[key]=value;
    }
  };
  for(const [gid,row] of groups) assert.equal(row['Flight ID'],stage.bindings.groups[gid],'Group linked to wrong flight');
  const addOns=new Map(),seatRows=new Map();
  for(const row of data['Passenger Add-ons']) {
    const pid=row['Passenger row ID']; assert.ok(people.has(pid),'Orphan passenger add-on');
    assert.equal(typeof row['Add-on'],'string'); (addOns.get(pid)??addOns.set(pid,[]).get(pid)).push(row);
  }
  for(const row of data['Aircraft Seats']) {
    const fid=row['Flight ID']; assert.ok(flights.has(fid),'Orphan aircraft seat');
    (seatRows.get(fid)??seatRows.set(fid,[]).get(fid)).push(row);
  }
  const nextFlights=[];
  for(const row of ordered([...flights.values()],'Order')) {
    const fid=row['Flight ID'],fields=stage.bindings.flights[fid],flight={};
    scalar(flight,'Flights',row,fields); scalar(flight,'Flight Metadata',flightMeta.get(fid),fields);
    const passengers=[...people.values()].filter(p=>p['Flight ID']===fid);
    if(Object.hasOwn(fields,'travellers')||passengers.length) flight.travellers=ordered(passengers,'Order').map(p=>{
      const pid=p['Passenger row ID'],binding=stage.bindings.passengers[pid];
      assert.equal(binding.flight,fid,'Passenger linked to wrong flight');
      assert.equal(p['Group ID'],binding.group,'Passenger linked to wrong booking group');
      const person={}; scalar(person,'Passengers',p,binding.fields); scalar(person,'Passenger Metadata',personMeta.get(pid),binding.fields);
      const reference=groups.get(p['Group ID'])['Booking reference']; assert.equal(typeof reference,'string','Expected booking reference text');
      if(reference!==''||Object.hasOwn(binding.fields,'bookingCode')) person.bookingCode=reference===''&&binding.fields.bookingCode==='null'?null:reference;
      if(addOns.has(pid)||Object.hasOwn(binding.fields,'addOns')) person.addOns=ordered(addOns.get(pid)??[],'Order').map(a=>a['Add-on']);
      return person;
    });
    const seats=seatRows.get(fid)??[];
    if(seats.length||Object.hasOwn(fields,'aircraftLayout')) {
      const byGroup=new Map(); for(const seat of seats) (byGroup.get(seat['Group order'])??byGroup.set(seat['Group order'],[]).get(seat['Group order'])).push(seat);
      const groups=ordered([...byGroup].map(([order,items])=>({order,items})),'order');
      flight.aircraftLayout={seatGroups:groups.map(g=>ordered(g.items,'Seat order').map(s=>s.Letter))};
    }
    nextFlights.push(flight);
  }
  // Catch passengers redirected to a nonexistent flight, not just those visited above.
  for(const p of people.values()) assert.equal(p['Flight ID'],stage.bindings.passengers[p['Passenger row ID']].flight,'Passenger linked to wrong flight');
  return [{section:'bookings',path:['flights'],value:nextFlights}];
}
function structure(stage){return require('./workbook-table-assembly.cjs').structure(stage,{});}

module.exports={prepare,compile,decodeTables,structure,headers,coverage};
