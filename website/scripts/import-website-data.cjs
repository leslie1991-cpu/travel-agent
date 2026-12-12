const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const schema = require('./website-schema.cjs');
const { compareItineraries, enforcePreservation, recordAudit } = require('./itinerary-diff.cjs');
const { checkPrivacy } = require('./privacy-check.cjs');
const { projectExport } = require('./export-policy.cjs');
const { readRegistry, readArchive } = require('./registry-legacy-rows.cjs');

// Source validators also run in Workers, where CLI paths do not exist.
// Resolve the unchanged Node paths only when an operation needs local files.
function localFilesystemPaths() {
  assert.ok(typeof __dirname === 'string' && __dirname.length > 0, 'local_filesystem_unavailable');
  const root = path.join(__dirname, '..');
  const output = path.join(root, 'dist');
  return { root, output, dataFile: path.join(output, 'trips.json') };
}
const read = file => {
  localFilesystemPaths();
  return JSON.parse(fs.readFileSync(file, 'utf8'));
};
const registrySpreadsheet = '10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M';
const slugPattern = /^[a-z][a-z0-9-]*$/;
const columns = ['Date', 'Day', 'City', 'Overview', 'Stay', 'Order', 'Time', 'Stop', 'Type', 'Details'];
const sectionNames = new Set(['overview', 'points', 'weather', 'weatherHistory', 'estimatedSteps', 'stays', 'bookings', 'bookingChecklist', 'finances', 'planning', 'itineraryRules']);
const imageHeaders = ['Image key', 'Site image path', 'Alt (EN)', 'Alt (中文)'];
const storedImagePattern = /^\/(?:[\w-]+\/)*[\w-]+\.(?:avif|gif|jpe?g|png|svg|webp)$/i;
// Server-internal asset evidence; never inferred from incoming source paths.
function validateStoredAssetPaths(value) {
  if (value === undefined) return value;
  assert.ok(Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype && Object.isFrozen(value) && value.length <= 4096,
    'Immutable stored asset paths required');
  assert.ok(Reflect.ownKeys(value).length === value.length + 1 && Object.keys(value).every((key, index) => key === String(index)), 'Invalid stored asset paths');
  const seen = new Set();
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    assert.ok(descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable && typeof descriptor.value === 'string' && storedImagePattern.test(descriptor.value) && !seen.has(descriptor.value), 'Invalid or duplicate stored asset path');
    seen.add(descriptor.value);
  }
  return value;
}
function assertStoredAssetPath(imagePath, storedAssetPaths) {
  validateStoredAssetPaths(storedAssetPaths);
  if (!storedImagePattern.test(imagePath)) return;
  if (storedAssetPaths !== undefined) assert.ok(storedAssetPaths.includes(imagePath), 'Stored image is outside trusted asset paths: ' + imagePath);
  else {
    const { output } = localFilesystemPaths();
    assert.ok(fs.existsSync(path.join(output, imagePath)), 'Missing stored image ' + imagePath);
  }
}

const imageExtension = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;
const dateLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

function snapshotRouting(sheets) {
  if(sheets.sourceRouting===undefined)return require('./sheet-source-routing.json');
  const value=sheets.sourceRouting;
  if(value?.authority==='d1'){
    assert.equal(value.registryId,registrySpreadsheet,'Unexpected D1 Registry identity');
    const projected=require('./registry-source-client.cjs').project(value);
    assert.deepEqual(sheets.registry,projected.registry,'Registry projection differs from D1 authority');assert.deepEqual(sheets.pastTrips,projected.pastTrips,'Archive projection differs from D1 authority');return projected.routes;
  }
  assert.ok(value&&Object.keys(value).sort().join()==='registryId,rows,tripRows,v'&&value.v===1&&value.registryId===registrySpreadsheet,'Invalid Registry source-routing snapshot');
  const combined=require('./registry-trips.cjs'),records=combined.read(combined.canonicalRows(value.tripRows)),legacy=combined.legacyRows(records);
  assert.deepEqual(sheets.registry,legacy.registry,'Registry projection differs from canonical Trips');assert.deepEqual(sheets.pastTrips,legacy.pastTrips,'Archive projection differs from canonical Trips');
  const prepared=require('./registry-service-routes.cjs').read(value.rows,value.tripRows,{registryId:value.registryId,kind:'website'});
  for(const entry of readRegistry(sheets.registry))assert.ok(Object.hasOwn(prepared.routes,entry.key),'Registered trip needs a reviewed source route: '+entry.key);
  return prepared.routes;
}
function sourceDigest(sheets) {
  const routing=snapshotRouting(sheets);
  const entries = readRegistry(sheets.registry);
  const parts = [['registry', sheets.registry], ['pastTrips', sheets.pastTrips ?? []], ...(sheets.sourceRouting===undefined?[]:[['sourceRouting',sheets.sourceRouting]]), ...entries.map(({ key, spreadsheet }) => {
    const route=routing[key];
    if(route){
      const entity=require('./entity-sheet-source.cjs');entity.config(route,spreadsheet,registrySpreadsheet);
      assert.equal(sheets[key]?.sourceFormat,route.sourceFormat,'Snapshot uses retired trip source: '+key);
      if(sheets.sourceRouting?.authority==='d1'){
        const roster=sheets.sourceRouting.packets[key];assert.deepEqual(sheets[key].registryAuthority,roster,'Trip authority differs from D1 authority');assert.deepEqual(sheets[key].sharedProfiles,roster.sharedProfiles,'Trip profiles differ from D1 authority');
      }
      const pin=sheets[key].scheduling;
      if(pin){assert.equal(pin.rootManifest,route.manifestDigest,'Scheduling evidence has a different reviewed root');require('./entity-schedule-authority.cjs').validate(pin,sheets[key].manifest);}
      else assert.equal(require('./itinerary-diff.cjs').digest(sheets[key].manifest),route.manifestDigest,'Snapshot layout differs from reviewed routing');
    }
    if(sheets[key]?.sourceFormat==='normalized-entity-tables-v1') require('./entity-sheet-source.cjs').compile(sheets[key]);
    else assert.ok(Array.isArray(sheets[key]) && sheets[key].length, 'Missing trip source for ' + key);
    return [key, sheets[key]];
  })];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

function freshReadTime(value) {
  assert.match(value ?? '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/, 'Expected an ISO UTC retrievedAt timestamp');
  const timestamp = Date.parse(value);
  assert.ok(Number.isFinite(timestamp) && timestamp >= Date.now() - 15 * 60000 && timestamp <= Date.now() + 60000,
    'Sheets read is stale or has an invalid timestamp');
  return timestamp;
}

async function loadSheets({ token = process.env.GOOGLE_SHEETS_ACCESS_TOKEN, fetchImpl = fetch,
  sources = require('./sheet-source-routing.json'), sourceMode = process.env.EMILIE_SOURCE_MODE || 'static',
  schedulingEditors = process.env.EMILIE_SCHEDULING_EDITORS ? JSON.parse(process.env.EMILIE_SCHEDULING_EDITORS) : undefined,
  familyEditorHistoryTrips = process.env.EMILIE_FAMILY_EDITOR_HISTORY_TRIPS ? JSON.parse(process.env.EMILIE_FAMILY_EDITOR_HISTORY_TRIPS) : [],
  registrySourceToken=process.env.EMILIE_REGISTRY_SOURCE_READ_TOKEN,
  bookingSourceMode=process.env.EMILIE_BOOKING_SOURCE_MODE||'sheets',bookingSourceToken=process.env.EMILIE_BOOKING_SOURCE_READ_TOKEN } = {}) {
  const bookingModes=require('./booking-source-mode.cjs');
  bookingModes.parseBookingSourceMode(bookingSourceMode);
  assert.ok(token, 'Set GOOGLE_SHEETS_ACCESS_TOKEN or pass a Sheets snapshot file');
  assert.ok(['static','registry','d1'].includes(sourceMode),'Unknown source-routing mode');

  async function getRows(spreadsheet, range, label, render='UNFORMATTED_VALUE') {
    const endpoint = new URL('https://sheets.googleapis.com');
    endpoint.pathname = '/v4/spreadsheets/' + spreadsheet + '/values/' + encodeURIComponent(range);
    endpoint.searchParams.set('valueRenderOption', render);
    const response = await fetchImpl(endpoint, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(30000)
    });
    assert.ok(response.ok, 'Cannot read ' + label + ' from Google Sheets (HTTP ' + response.status + ')');
    const { values } = await response.json();
    assert.ok(values?.length, label + ' has no data');
    return values;
  }

  async function getRanges(spreadsheet,ranges,render) {
    const endpoint=new URL('https://sheets.googleapis.com');endpoint.pathname='/v4/spreadsheets/'+spreadsheet+'/values:batchGet';
    ranges.forEach(range=>endpoint.searchParams.append('ranges',range));endpoint.searchParams.set('valueRenderOption',render);
    const response=await fetchImpl(endpoint,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
    assert.ok(response.ok,'Cannot read entity source batch (HTTP '+response.status+')');const result=await response.json();
    assert.equal(result.valueRanges?.length,ranges.length,'Incomplete entity source response');
    return result.valueRanges.map(value=>{assert.ok(Array.isArray(value.values)&&value.values.length,'Missing entity source table');return value.values;});
  }
  async function getMetadata(spreadsheet){
    const endpoint=new URL('https://sheets.googleapis.com');endpoint.pathname='/v4/spreadsheets/'+spreadsheet;
    endpoint.searchParams.set('fields','sheets(properties(sheetId,title),protectedRanges(range,description,warningOnly,unprotectedRanges,editors))');
    const response=await fetchImpl(endpoint,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
    assert.ok(response.ok,'Cannot verify scheduling protection metadata');return response.json();
  }

  let registry,pastTrips,sourceRouting,d1Registry;
  if(sourceMode==='d1'){
    const client=require('./registry-source-client.cjs');d1Registry=client.createRegistrySourceClient({token:registrySourceToken,fetchImpl});const catalog=await d1Registry.catalog(),packets={};
    for(const record of catalog.trips.filter(record=>record.recordType==='trip'))packets[record.key]=await d1Registry.trip(record.key,catalog.revision);
    sourceRouting={v:1,authority:'d1',registryId:registrySpreadsheet,revision:catalog.revision,catalog,packets};const projected=client.project(sourceRouting);
    registry=projected.registry;pastTrips=projected.pastTrips;sources=projected.routes;
  }else if(sourceMode==='registry'){
    const [tripRows,rows]=await Promise.all([getRows(registrySpreadsheet,"'Trips'!A:P",'canonical Trips','FORMATTED_VALUE'),getRows(registrySpreadsheet,"'Service routes'!A:L",'reviewed source routes','FORMATTED_VALUE')]);
    sourceRouting={v:1,registryId:registrySpreadsheet,tripRows,rows};
    const combined=require('./registry-trips.cjs'),legacy=combined.legacyRows(combined.read(combined.canonicalRows(tripRows)));registry=legacy.registry;pastTrips=legacy.pastTrips;
    sources=snapshotRouting({registry,pastTrips,sourceRouting});
  }else [registry,pastTrips]=await Promise.all([
    getRows(registrySpreadsheet, "'Trip Registry'!A:G", 'Trip Registry'),getRows(registrySpreadsheet, "'Past Trips'!A:G", 'Past Trips')
  ]);
  const tripRecords=readRegistry(registry);
  // Resolve every trip before starting physical reads. A native current source
  // cannot be replaced by an archived Sheet packet during a publishable import.
  const selectedBookings=new Map(tripRecords.map(({key})=>[key,bookingModes.resolveBookingSourceMode(bookingSourceMode,key)]));
  assert.ok([...selectedBookings.values()].every(mode=>mode!=='native'),'Native trip authority cannot be imported from Sheets');
  const bookingSource=[...selectedBookings.values()].includes('d1')?require('./booking-source-client.cjs').createBookingSourceClient({token:bookingSourceToken,fetchImpl}):null;
  const itineraries = await Promise.all(tripRecords.map(async ({ key, spreadsheet }) => {
    const tripBookingSource=selectedBookings.get(key)==='d1'?bookingSource:null;
    if(Object.hasOwn(sources,key)) {
      const entity=require('./entity-sheet-source.cjs'),route=entity.config(sources[key],spreadsheet,registrySpreadsheet);
      return [key,await entity.load(route,{getRows,getRanges,getMetadata,getFinance:trip=>require('./prism-finance-source.cjs').request(trip,{fetchImpl}),trip:key,schedulingEditors,familyEditorHistoryTrips,...(tripBookingSource?{bookingSource:tripBookingSource}:{}),...(d1Registry?{registrySource:sourceRouting.packets[key]}:{})})];
    }
    assert.ok(!tripBookingSource,'D1 booking source requires reviewed entity routing');
    assert.equal(sourceMode,'static','Registered source cannot fall back to Website Data');
    const rows = await getRows(spreadsheet, "'Website Data'!A:AF", key + ' Website Data');
    return [key, rows];
  }));
  if(d1Registry){
    assert.deepEqual(await d1Registry.catalog(),sourceRouting.catalog,'D1 Registry changed during source read');
    for(const record of sourceRouting.catalog.trips.filter(record=>record.recordType==='trip'))assert.deepEqual(await d1Registry.trip(record.key,sourceRouting.revision),sourceRouting.packets[record.key],'D1 Registry roster changed during source read');
  }else if(sourceRouting){
    const [tripRows,rows]=await Promise.all([getRows(registrySpreadsheet,"'Trips'!A:P",'canonical Trips','FORMATTED_VALUE'),getRows(registrySpreadsheet,"'Service routes'!A:L",'reviewed source routes','FORMATTED_VALUE')]);
    assert.deepEqual({tripRows,rows},{tripRows:sourceRouting.tripRows,rows:sourceRouting.rows},'Registry routing changed during source read');
  }
  return { registry, pastTrips, ...(sourceRouting?{sourceRouting}:{}), ...Object.fromEntries(itineraries), retrievedAt: new Date().toISOString() };
}

function importTrip(rows, key, {storedAssetPaths} = {}) {
  validateStoredAssetPaths(storedAssetPaths);
  if(rows?.sourceFormat==='normalized-entity-tables-v1'){assert.equal(rows.manifest.trip,key,'Wrong entity source trip');return require('./entity-sheet-source.cjs').compile(rows,{storedAssetPaths}).source;}
  if (rows && !Array.isArray(rows)) rows = require('./source-workbook.cjs').compile(rows);
  assert.deepEqual(rows[0].slice(0, 10), columns, 'Unexpected itinerary headers for ' + key);
  assert.deepEqual(rows[0].slice(11, 13), ['Website field', 'Configuration (JSON)'], 'Unexpected configuration headers for ' + key);
  assert.deepEqual(rows[0].slice(24, 28), imageHeaders, 'Unexpected image headers for ' + key);
  assert.ok(!rows[0][10] || rows[0][10] === 'Stop ID', 'Expected Stop ID in column K for ' + key);
  assert.deepEqual(rows[0].slice(18, 24), ['Day title (中文)', 'Overview (中文)', 'Stop (中文)', 'Details (中文)',
    'Agent recommendation (EN)', 'Agent recommendation (中文)'], 'Unexpected translation headers for ' + key);

  const declarations = rows.slice(1).filter(row => row[11] === 'itineraryRules');
  assert.ok(declarations.length <= 1, 'Duplicate configuration field: itineraryRules');
  let dayZero;
  if (declarations.length) {
    let rules;
    try { rules = JSON.parse(declarations[0][12]); } catch { throw new Error('Invalid configuration JSON for ' + key + ': itineraryRules'); }
    dayZero = rules.dayZero;
    if (dayZero) {
      schema.date(dayZero.date, key + '/itineraryRules.dayZero.date');
      assert.equal(dayZero.longHaulRedEye, true, 'Day 0 requires an explicitly declared long-haul red-eye');
      schema.pair(dayZero.reason, key + '/itineraryRules.dayZero.reason');
      schema.url(dayZero.source, key + '/itineraryRules.dayZero.source');
    }
  }
  const firstDay = dayZero ? 0 : 1;
  const days = [];
  const sections = { arrival: {}, route: {} };
  const images = Object.create(null);
  const schedules = Object.create(null);
  const stopIds = new Set();
  const dayOnlyDates = new Set();
  for (const row of rows.slice(1)) {
    const [date, dayNumber, title, summary, lodging, order, time, stop, type, note] = row;
    const [id, field, config, , scheduleDate, scheduleOrder, start, duration] = row.slice(10, 18);
    const [titleZh, summaryZh, stopZh, noteZh, recommendation, recommendationZh] = row.slice(18, 24);
    const [image, imagePath, alt, altZh, timeZh, typeZh, imageCredit, imageSource] = row.slice(24, 32);

    if (field || config) {
      const [section, sectionDate, extra] = String(field).split(' ');
      const dailySection = section === 'arrival' || section === 'route';
      const quizSection = section === 'quiz';
      assert.ok(dailySection || quizSection ? sectionDate && !extra : sectionNames.has(section) && !sectionDate, 'Unknown configuration field: ' + field);
      const target = dailySection ? sections[section] : quizSection ? (sections.quiz ?? (sections.quiz = Object.create(null))) : sections;
      const id = dailySection || quizSection ? sectionDate : section;
      assert.ok(!Object.hasOwn(target, id), 'Duplicate configuration field: ' + field);
      let value;
      try {
        value = JSON.parse(config);
      } catch {
        throw new Error('Invalid configuration JSON for ' + key + ': ' + field);
      }
      assert.ok(value && typeof value === 'object' && !Array.isArray(value), 'Expected a configuration object for ' + field);
      if (dailySection) assert.match(sectionDate, /^\d{4}-\d{2}-\d{2}$/);
      if (quizSection) assert.match(sectionDate, /^[a-z][a-z0-9-]*$/, 'Expected stable quiz version ID');
      target[id] = value;
    }

    if (image || imagePath || alt || altZh || imageCredit || imageSource) {
      assert.match(image, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid image key');
      assert.ok(!Object.hasOwn(images, image), 'Duplicate image key ' + image);
      assert.ok(alt && altZh, 'Add alt text in both languages for ' + image);
      if (storedImagePattern.test(imagePath)) {
        assertStoredAssetPath(imagePath, storedAssetPaths);
      } else {
        let url;
        try { url = new URL(imagePath); } catch { /* Report the image key below. */ }
        assert.ok(url?.protocol === 'https:' && !url.username && !url.password && imageExtension.test(url.pathname),
          'Expected a stored image path or a direct HTTPS image URL for ' + image);
        assert.ok(imageCredit && imageSource, 'Add an attribution and source for external image ' + image);
      }
      if (imageCredit || imageSource) {
        assert.ok(imageCredit && imageSource && new URL(imageSource).protocol === 'https:', 'Invalid photo credit for ' + image);
      }
      images[image] = { path: imagePath, alt: [alt, altZh], credit: imageCredit || undefined, source: imageSource || undefined };
    }

    if (scheduleDate) {
      assert.match(start, /^(?:[01]\d|2[0-3]):[0-5]\d$/);
      const minutes = Number(duration);
      assert.ok(Number.isInteger(minutes) && minutes > 0, 'Invalid duration on ' + scheduleDate);
      const stops = schedules[scheduleDate] ?? (schedules[scheduleDate] = []);
      assert.equal(Number(scheduleOrder), stops.length + 1, 'Invalid schedule order on ' + scheduleDate);
      stops.push([start, minutes]);
    }

    if (!date) {
      assert.ok(!row.slice(1, 11).some(Boolean) && !row.slice(18, 24).some(Boolean) && !timeZh && !typeZh,
        'An itinerary or translation row in ' + key + ' is missing its date');
      continue;
    }
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
    const timestamp = new Date(date);
    assert.ok(Number.isFinite(+timestamp) && timestamp.toISOString().slice(0, 10) === date, 'Invalid itinerary date ' + date);
    // A day may be deliberately unplanned. Its dated bilingual metadata is
    // retained without inventing a placeholder attraction or schedule event.
    const dayOnly = [order, time, stop, type, note, id, stopZh, noteZh, timeZh, typeZh]
      .every(value => value === '' || value === undefined || value === null);
    assert.ok(title && (dayOnly || time && stop && type), 'Incomplete itinerary row on ' + date);
    if (dayOnly) {
      assert.ok([scheduleDate, scheduleOrder, start, duration].every(value => value === '' || value === undefined || value === null),
        'Day-only itinerary rows cannot contain schedule fields on ' + date);
      assert.ok(!days.some(day => day.date === date), 'Duplicate or mixed day-only itinerary row on ' + date);
      dayOnlyDates.add(date);
    } else assert.ok(!dayOnlyDates.has(date), 'Duplicate or mixed day-only itinerary row on ' + date);
    if (days.at(-1)?.date !== date) {
      assert.ok(!days.length || +timestamp - Date.parse(days.at(-1).date) === 86400000,
        'Trip dates must be chronological and consecutive: ' + date);
      assert.equal(Number(dayNumber), days.length + firstDay, dayZero ? 'Declared red-eye itinerary must start at Day 0' : 'Day numbering must start at 1');
      if (!days.length && dayZero) assert.equal(date, dayZero.date, 'Day 0 declaration must match the first itinerary date');
      assert.ok(titleZh && (dayOnly ? Boolean(summary) === Boolean(summaryZh) : summary && summaryZh),
        'Missing bilingual day title or overview for ' + date);
      days.push({ date, dayNumber: Number(dayNumber), label: dateLabel.format(timestamp).replace(',', ''), title, titleZh, summary, summaryZh, lodging: lodging || null, stops: [] });
    }
    const day = days.at(-1);
    assert.equal(Number(dayNumber), days.length - 1 + firstDay, 'Incorrect day number for ' + date);
    if (recommendation || recommendationZh) {
      assert.ok(recommendation && recommendationZh, 'Missing recommendation translation on ' + date);
      assert.ok(!day.recommendation, 'Duplicate recommendation cells on ' + date);
      day.recommendation = [recommendation, recommendationZh];
    }
    if (dayOnly) continue;
    assert.equal(Number(order), day.stops.length + 1, 'Invalid stop order on ' + date);
    assert.ok(stopZh && timeZh && typeZh && Boolean(note) === Boolean(noteZh), 'Missing translation for stop ' + order + ' on ' + date);
    if (id) {
      assert.match(id, slugPattern, 'Invalid Stop ID on ' + date);
      assert.ok(!stopIds.has(id), 'Duplicate Stop ID across itinerary dates in ' + key + ': ' + id);
      stopIds.add(id);
    }
    day.stops.push({ id: id || undefined, time, timeZh, title: stop, titleZh: stopZh, type, typeZh, note, noteZh });
  }
  assert.ok(days.length, 'Empty itinerary for ' + key);
  const dates = new Set(days.map(day => day.date));
  for (const date of [...Object.keys(sections.arrival), ...Object.keys(sections.route), ...Object.keys(schedules)]) {
    assert.ok(dates.has(date), 'Configuration date is outside the trip: ' + date);
  }
  const estimates = sections.estimatedSteps;
  for (const date of Object.keys(estimates?.perStopByDate ?? {})) {
    assert.ok(dates.has(date), 'Per-stop estimate date is outside the trip: ' + date);
  }
  for (const [date,route] of Object.entries(sections.route))for(const stop of route.stops??[])if(stop.scheduleState){assert.ok(dates.has(stop.scheduleState.originDate),'Original scheduling day outside trip: '+date);}
  for (const day of days) reconcileDay(day, sections.route[day.date], schedules, estimates);
  const imported = { days, sections, images, schedules };
  schema.timelineTiming(imported, key);
  schema.bilingualTitles(imported, key);
  schema.dailyTopics(imported, key);
  schema.participantImages(imported, key);
  schema.attractionPhotos(imported, key);
  schema.bookingRecords(imported, key);
  return imported;
}

function stopOrder(day, { sourceId, sourceOrder }, label) {
  if (!sourceId && sourceOrder === undefined) return undefined;
  const order = sourceId ? day.stops.findIndex(stop => stop.id === sourceId) + 1 : sourceOrder;
  assert.ok(Number.isInteger(order) && order >= 1 && order <= day.stops.length,
    'Unknown ' + label + ' source stop on ' + day.date + ': ' + (sourceId ?? sourceOrder));
  return order;
}

function reconcileDay(day, route, schedules, estimates = {}) {
  const date = day.date;
  const schedule = schedules[date] ?? [];
  const routeStops = route?.stops ?? [];
  assert.ok(day.stops.length || routeStops.length || !schedule.length, 'Schedule requires an itinerary event on ' + date);
  const parts = new Set();
  const overlay = routeStops.map((stop, index) => {
    const sourceOrder = stopOrder(day, stop, 'route');
    if (stop.sourcePart !== undefined) {
      assert.ok(sourceOrder, 'A route source part must reference a stop on ' + date);
      assert.match(stop.sourcePart, slugPattern, 'Invalid route source part on ' + date);
    }
    if (sourceOrder) {
      const key = sourceOrder + ':' + (stop.sourcePart ?? '');
      assert.ok(!parts.has(key), 'Duplicate source stop overlay on ' + date + ': ' + key);
      parts.add(key);
    }
    return { stop: sourceOrder ? { ...stop, sourceOrder } : stop, time: schedule[index] };
  });

  let cards = overlay;
  if (!cards.length || cards.some(({ stop }) => stop.sourceOrder)) {
    const ordered = day.stops.flatMap((stop, index) => {
      const sourceOrder = index + 1;
      const matches = overlay.filter(card => card.stop.sourceOrder === sourceOrder);
      return matches.length ? matches : [{ stop: { sourceOrder }, time: overlay.length ? undefined : schedule[index] }];
    });
    if (overlay.every(({ stop }) => stop.sourceOrder)) cards = ordered;
    else cards = [...overlay, ...ordered.filter(card => !overlay.includes(card))];
  }

  if (route) route.stops = cards.map(card => card.stop);
  if (route && schedule.length) {
    assert.ok(schedule.length <= Math.max(routeStops.length, cards.length), 'Extra schedule entries on ' + date);
    if (schedule.length <= routeStops.length) schedules[date] = cards.map(card => card.time ?? null);
  }
  const perStop = new Map();
  for (const entry of estimates.perStopByDate?.[date] ?? []) {
    const order = stopOrder(day, entry, 'step estimate');
    assert.ok(order && Number.isSafeInteger(entry.steps) && entry.steps >= 0, 'Invalid per-stop estimate on ' + date);
    assert.ok(!perStop.has(order), 'Duplicate per-stop estimate on ' + date + ': ' + order);
    perStop.set(order, entry.steps);
  }
  const visible = route ? route.stops : day.stops;
  const exact = visible.some(stop => stop.estimatedSteps !== undefined);
  if (perStop.size || exact || estimates.defaultPerStop !== undefined) {
    const detailedOrders = new Set(visible.filter(stop => stop.estimatedSteps !== undefined).map(stop => stop.sourceOrder));
    const counted = new Set();
    let total = 0;
    for (const [index, stop] of visible.entries()) {
      const order = route ? stop.sourceOrder : index + 1;
      let amount = stop.estimatedSteps;
      if (amount === undefined && (!order || !counted.has(order) && !detailedOrders.has(order))) {
        amount = perStop.get(order) ?? estimates.defaultPerStop;
      }
      if (order) counted.add(order);
      if (amount === undefined) continue;
      assert.ok(Number.isSafeInteger(amount) && amount >= 0, 'Invalid stop step estimate on ' + date);
      stop.estimatedSteps = amount;
      total += amount;
    }
    const roundTo = estimates.roundTo ?? 1;
    assert.ok(Number.isSafeInteger(roundTo) && roundTo > 0, 'Invalid step rounding increment');
    day.estimatedSteps = Math.round(total / roundTo) * roundTo;
    return;
  }
  const baseline = estimates.byDate?.[date];
  if (baseline === undefined) return;
  const baselineCount = estimates.baselineStopCountByDate?.[date] ?? day.stops.length;
  const adjustment = estimates.stepsPerAddedAttraction ?? 0;
  assert.ok([baseline, baselineCount, adjustment].every(value => Number.isSafeInteger(value) && value >= 0),
    'Invalid legacy step baseline or adjustment on ' + date);
  const difference = day.stops.length - baselineCount;
  day.estimatedSteps = Math.max(0, baseline + difference * adjustment);
}

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function english(value) {
  return Array.isArray(value) ? value[0] : value;
}

function fallback(entry, { days, sections }) {
  const intro = english(sections.overview?.title) ?? entry.name;
  const markup = days.map(day => {
    const route = sections.route[day.date];
    const title = route?.overviewTitle ?? sections.arrival[day.date]?.overviewTitle ?? day.title;
    const stops = (route?.stops ?? day.stops).map(stop => {
      const card = stop.sourceOrder ? { ...day.stops[stop.sourceOrder - 1], ...stop } : stop;
      return '<li><strong>' + escapeHtml(english(card.title)) + '</strong> · ' + escapeHtml(english(card.time)) +
        '<br>' + escapeHtml(english(card.note)) + '</li>';
    }).join('');
    return '<details><summary>' + escapeHtml(day.label + ' · ' + english(title)) + '</summary><p>' +
      escapeHtml(day.summary) + '</p><ul>' + stops + '</ul></details>';
  }).join('');
  return '<h2>' + escapeHtml(intro) + '</h2>' + markup;
}

function importArguments(args) {
  const options = { snapshots: [] };
  const valueFlags = new Map([['--baseline', 'baseline'], ['--approval', 'approval'],
    ['--audience-evidence', 'audienceEvidence'], ['--site-project-id', 'siteProjectId']]);
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--initialize-baseline') options.initializeBaseline = true;
    else if (arg === '--include-public-flight-details') options.includePublicFlightDetails = true;
    else if (arg === '--release') options.release = true;
    else if (valueFlags.has(arg)) {
      assert.ok(args[index + 1] && !args[index + 1].startsWith('--'), 'Missing value for ' + arg);
      options[valueFlags.get(arg)] = args[++index];
    } else {
      assert.ok(!arg.startsWith('--'), 'Unknown import option: ' + arg);
      options.snapshots.push(arg);
    }
  }
  assert.ok(options.snapshots.length <= 2, 'Provide at most two independent Sheets snapshots');
  return options;
}

// Preview imports also use a rollback transaction. Releases additionally stage and
// validate a complete dist directory in prepare-release before swapping it in.
function writeGeneratedFiles(pages, data, previousRegistry = []) {
  const { output, dataFile } = localFilesystemPaths();
  const files = new Map([...pages, [dataFile, JSON.stringify(data) + '\n']]);
  const stale = previousRegistry.map(({ key }) => /^[a-z][a-z0-9-]*$/.test(key) ?
    path.join(output, key, 'index.html') : null).filter(file => file && !files.has(file));
  const backup = new Map([...files.keys(), ...stale].map(file =>
    [file, fs.existsSync(file) ? fs.readFileSync(file) : null]));
  const staged = new Map();
  try {
    for (const [file, content] of files) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const temporary = file + '.candidate-' + randomUUID();
      staged.set(file, temporary);
      fs.writeFileSync(temporary, content, { flag: 'wx', mode: 0o600 });
    }
    for (const [file, temporary] of staged) fs.renameSync(temporary, file);
    for (const file of stale) fs.rmSync(file, { force: true });
  } catch (error) {
    for (const [file, content] of backup) {
      if (content === null) fs.rmSync(file, { force: true });
      else fs.writeFileSync(file, content, { mode: 0o600 });
    }
    throw error;
  } finally {
    for (const temporary of staged.values()) fs.rmSync(temporary, { force: true });
  }
}

async function main() {
  const { root, dataFile } = localFilesystemPaths();
  const options = importArguments(process.argv.slice(2));
  const [snapshot, verification] = options.snapshots;
  if (verification) {
    assert.notEqual(fs.realpathSync(snapshot), fs.realpathSync(verification), 'Verification requires a separate Sheets read');
  }
  const sheets = snapshot ? read(snapshot) : await loadSheets();
  const confirmation = verification ? read(verification) : snapshot ? null : await loadSheets();
  const digest = sourceDigest(sheets);
  let sourceVerifiedAt;
  if (confirmation) {
    assert.ok(sheets.pastTrips && confirmation.pastTrips, 'Verified releases require the Past Trips tab in both reads');
    const first = freshReadTime(sheets.retrievedAt);
    const second = freshReadTime(confirmation.retrievedAt);
    assert.ok(second > first, 'Verification must be a later Sheets read');
    assert.equal(sourceDigest(confirmation), digest, 'Google Sheets changed during import. Read both sources again.');
    sourceVerifiedAt = confirmation.retrievedAt;
  }
  assert.ok(!options.release || confirmation, 'Release requires two matching independent Sheets reads');
  const entries = readRegistry(sheets.registry);
  const pastTrips = readArchive(sheets.pastTrips, entries);
  const template = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
  const baselineFile = options.baseline ? path.resolve(options.baseline) : dataFile;
  const previousData = fs.existsSync(baselineFile) ? read(baselineFile) : null;
  assert.ok(!options.baseline || previousData, 'The requested itinerary baseline does not exist');
  assert.ok(!options.initializeBaseline || !previousData, 'Cannot reinitialize an existing itinerary baseline');
  if (confirmation && !previousData) {
    assert.ok(options.initializeBaseline,
      'First verified import requires --initialize-baseline after explicitly reviewing the initial dataset.');
  }
  const registry = entries.map(({ spreadsheet, ...entry }, index) => ({
    ...entry, href: index === 0 ? '/' : '/' + entry.key + '/'
  }));
  const trips = Object.fromEntries(registry.map(({ key }) => {
    assert.ok(Object.hasOwn(sheets, key), 'Missing Website Data for ' + key);
    return [key, importTrip(sheets[key], key)];
  }));
  for (const [key, trip] of Object.entries(trips)) schema.sectionKeys(trip.sections, key, { source: true });
  const sourceData = {
    registry, pastTrips, trips,
    sourceDigest: digest,
    sourceVerified: Boolean(confirmation),
    sourceVerifiedAt,
    lastSuccessfulRefreshAt: sourceVerifiedAt,
    snapshotVersion: process.env.SITE_SNAPSHOT_VERSION || undefined,
    updated: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Singapore' }).format(new Date(sourceVerifiedAt ?? Date.now()))
  };
  assert.match(sourceData.updated, /^\d{4}-\d{2}-\d{2}$/, 'Expected a YYYY-MM-DD snapshot date');
  const approval = options.approval ? read(path.resolve(options.approval)) : undefined;
  const report = compareItineraries(previousData, sourceData);
  const auditDirectory = process.env.SITE_AUDIT_DIR || path.join(root, '.private', 'itinerary-history');
  let data;
  try {
    enforcePreservation(report, approval);
    const exportOptions = { restrictedAudience: Boolean(options.audienceEvidence) };
    data = projectExport(sourceData, exportOptions);
    // Shared portraits are display projections; retain original trip media in
    // the full-source preservation audit rather than overwriting its evidence.
    for(const {key} of registry) if(sheets[key]?.sourceFormat==='normalized-entity-tables-v1') {
      const result=require('./entity-sheet-source.cjs').compile(sheets[key]);
      for(const id of result.sharedAssetProjectionChanges)data.trips[key].images[id]=result.model.images[id];
    }
    // Source preservation is authoritative, including its digest-bound approvals.
    // The release wrapper audits output against the identically projected baseline.
    if (confirmation) checkPrivacy(data, {
      restrictedAudience: options.audienceEvidence ? read(path.resolve(options.audienceEvidence)) : undefined,
      expectedProjectId: options.siteProjectId,
      includePublicFlightDetails: options.includePublicFlightDetails
    });
  } catch (error) {
    recordAudit(auditDirectory, previousData, sourceData, report, 'blocked', approval);
    throw error;
  }
  const pages = renderPages(data, template);
  recordAudit(auditDirectory, previousData, sourceData, report, 'prepared', approval);
  try {
    writeGeneratedFiles(pages, data, previousData?.registry);
  } catch (error) {
    recordAudit(auditDirectory, previousData, sourceData, report, 'write-failed', approval);
    throw error;
  }
  recordAudit(auditDirectory, previousData, sourceData, report, options.release ? 'release-staged' : 'local-imported', approval);
}

function inlineExpenseScripts(template) {
  // Inline the shared expense modules so published trip pages remain self-contained.
  return template.replace('/*EXPENSE_BUNDLE*/', () => {
    const { root } = localFilesystemPaths();
    return [require('./managed-browser-bundle.cjs').buildManagedBrowserBundle(), ...['app-update.js', 'schedule-options.js', 'schedule-adjustments.js', 'schedule-intents.js', 'expense-rates.js', 'shared-expenses.js', 'shared-expenses-sync.js', 'shared-expenses-local.js', 'preference-sync.js', 'shared-expenses-ui.js', 'managed-weather.js', 'managed-content-client.js', 'registry-client.js', 'trip-runtime-client.js'].map(file => fs.readFileSync(path.join(root, 'src', file), 'utf8'))].join('\n');
  });
}

function renderPages(data, template, { appReleaseVersion } = {}) {
  // The branded web release is maintained separately from build/source identities.
  const { root, output } = localFilesystemPaths();
  // Local metadata must not become a dependency of the portable Apps Script bundle.
  if (appReleaseVersion === undefined) appReleaseVersion = read(path.join(root, 'app-release.json')).version;
  assert.match(appReleaseVersion, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Invalid app release version');
  template = template.replace('<!--APP_RELEASE_VERSION-->', () => escapeHtml(appReleaseVersion));
  template = inlineExpenseScripts(template);
  assert.ok(template.includes('<!--TRIP_LINKS-->') && template.includes('<!--TRIP_DATA-->') &&
    template.includes('<!--FALLBACK-->'), 'Missing page template placeholders');
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  const navigation = data.registry.map(entry => '<a href="' + (entry.href === '/' ? '/?trip=' + encodeURIComponent(entry.key) : entry.href) + '" class="trip-link">' +
    '<span aria-hidden="true">' + escapeHtml(entry.flag) + '</span><span>' + escapeHtml(entry.name) +
    '</span><span class="trip-code">#' + escapeHtml(entry.code) + '</span></a>').join('\n');
  return new Map(data.registry.map(entry => [path.join(output, entry.href, 'index.html'), template
    .replace('<!--TRIP_LINKS-->', () => navigation)
    .replace('<!--FALLBACK-->', () => fallback(entry, data.trips[entry.key]))
    .replace('__TRIP_SLUG__', () => entry.key)
    .replace('<!--TRIP_DATA-->', () => json)
  ]));
}

module.exports = { validateStoredAssetPaths, assertStoredAssetPath, loadSheets, importArguments, importTrip, readRegistry, readArchive, renderPages, inlineExpenseScripts, sourceDigest, writeGeneratedFiles };

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
