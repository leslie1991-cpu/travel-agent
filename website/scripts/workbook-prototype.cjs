// Synthetic editing prototype. Not registered, exported or accepted by live readers.
const assert = require('node:assert/strict');
const headers = {
  Days: ['Day ID', 'Date', 'Heading', '标题', 'Summary', '概览', 'City ID', 'Banner asset'],
  Plan: ['Event ID', 'Day ID', 'Order', 'Kind', 'Place ID', 'Flight ID', 'Start', 'Minutes', 'Party', 'State', 'Note', '备注'],
  Places: ['Place ID', 'Name', '名称', 'Kind', 'City ID', 'Address', '地址', 'Map URL', 'Map status'],
  Flights: ['Flight ID', 'Number', 'From place', 'To place', 'Departure ISO', 'Arrival ISO', 'Status'],
  'Flight Groups': ['Group ID', 'Flight ID', 'Reference'],
  Passengers: ['Group ID', 'Participant ID', 'Seat', 'Cabin', 'Ticket document'],
  Stays: ['Stay ID', 'Place ID', 'Check-in date', 'Check-out date', 'Check-in time', 'Check-out time', 'Rooms', 'Payment', 'Currency', 'Booking total', 'Travellers'],
  Reservations: ['Reservation ID', 'Kind', 'Place ID', 'Day ID', 'Status', 'Required', 'Booking URL', 'Note', '备注'],
  Reading: ['Article ID', 'Place ID', 'Topic', 'Title', '标题', 'Body', '正文', 'Source URL'],
  Media: ['Asset ID', 'URL', 'Alt', '替代文字', 'Credit', 'Source URL'],
  Photos: ['Article ID', 'Asset ID', 'Order', 'Caption', '说明'],
  Participants: ['Participant ID', 'Name', '姓名', 'Portrait asset'],
  'Dinner Choices': ['Choice ID', 'Event ID', 'Place ID', 'Cuisine', '菜系', 'Note', '备注'],
  'Quiz Questions': ['Question ID', 'Theme ID', 'Question', '题目', 'A', '甲', 'B', '乙', 'C', '丙', 'D', '丁', 'Answer', 'Explanation', '解释', 'Article ID'],
  Documents: ['Document ID', 'Category', 'URL', 'Status'],
};
const title = name => 'Prototype ' + name;
const copy = value => JSON.parse(JSON.stringify(value));
const time = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,79}$/.test(value);
const integers = {Plan: ['Order', 'Minutes'], Stays: ['Rooms', 'Travellers'], Photos: ['Order']};
function cellValue(table, column, value) {
  // Connector/formatted-value reads encode numbers and booleans as strings.
  // Accept only canonical exact representations in explicitly typed columns.
  if (integers[table]?.includes(column) && typeof value === 'string' && /^(?:0|[1-9]\d*)$/.test(value)) return Number(value);
  if (table === 'Reservations' && column === 'Required' && ['TRUE', 'FALSE', 'yes', 'no'].includes(value)) return ['TRUE', 'yes'].includes(value);
  return value;
}
function toMinor(amount, currency) {
  require('./website-schema.cjs').sectionKeys({stays: {example: {cost: {currency, totalMinor: 0, travellers: 1, nights: 1}}}}, 'prototype');
  const digits = new Intl.NumberFormat('en', {style: 'currency', currency}).resolvedOptions().maximumFractionDigits;
  assert.ok(typeof amount === 'string' || typeof amount === 'number' && Number.isFinite(amount), 'Invalid booking amount');
  const match = String(amount).match(/^(0|[1-9]\d*)(?:\.(\d+))?$/);
  assert.ok(match && (match[2]?.length ?? 0) <= digits, 'Invalid booking amount precision');
  const minor = BigInt(match[1]) * BigInt(10) ** BigInt(digits) + BigInt((match[2] ?? '').padEnd(digits, '0') || '0');
  assert.ok(minor <= BigInt(Number.MAX_SAFE_INTEGER), 'Booking amount exceeds safe integer');
  return Number(minor);
}

function prototype() {
  const tables = Object.fromEntries(Object.entries(headers).map(([name, row]) => [name, [row.slice()]]));
  const add = (name, ...rows) => tables[name].push(...rows);
  for (let n = 1; n <= 4; n++) add('Days', ['day-' + n, '2099-04-0' + n, ['Arrival', 'A relaxed day', 'Split-party choices', 'Departure'][n - 1], ['抵达', '轻松的一天', '分组活动', '离开'][n - 1], 'Fictional example for editing review.', '仅供编辑体验的虚构示例。', 'example-city', '']);
  add('Places',
    ['example-city', 'Example City', '示例城市', 'city', '', '', '', '', 'unknown'],
    ['origin-airport', 'Origin Airport', '出发机场', 'airport', '', '', '', '', 'unknown'],
    ['arrival-airport', 'Example City Airport', '示例城市机场', 'airport', 'example-city', '', '', '', 'unknown'],
    ['example-hotel', 'Example Hotel', '示例酒店', 'hotel', 'example-city', '8 Example Road', '示例路8号', 'https://example.org/maps/hotel', 'destination_search'],
    ['example-museum', 'Example Museum', '示例博物馆', 'attraction', 'example-city', '', '', 'https://example.org/maps/museum', 'destination_search'],
    ['example-park', 'Example Park', '示例公园', 'attraction', 'example-city', '', '', '', 'unknown'],
    ['example-cafe', 'Example Cafe', '示例餐厅', 'restaurant', 'example-city', '', '', '', 'unknown'],
    ['example-grill', 'Example Grill', '示例烧烤店', 'restaurant', 'example-city', '', '', '', 'unknown']);
  add('Flights',
    ['flight-out', 'EX101', 'origin-airport', 'arrival-airport', '2099-04-01T09:00:00+08:00', '2099-04-01T11:00:00+08:00', 'confirmed'],
    ['flight-home', 'EX102', 'arrival-airport', 'origin-airport', '2099-04-04T19:00:00+08:00', '2099-04-04T21:00:00+08:00', 'confirmed']);
  add('Flight Groups', ['group-out', 'flight-out', 'EXAMPLE-OUT'], ['group-home', 'flight-home', 'EXAMPLE-HOME']);
  add('Participants', ['person-a', 'Traveller A', '旅客甲', ''], ['person-b', 'Traveller B', '旅客乙', ''], ['person-c', 'Traveller C', '旅客丙', ''], ['person-d', 'Traveller D', '旅客丁', '']);
  for (const group of ['group-out', 'group-home']) for (const [i, who] of ['person-a', 'person-b', 'person-c', 'person-d'].entries()) add('Passengers', [group, who, group === 'group-out' ? '12' + 'ABCD'[i] : '', i === 1 && group === 'group-home' ? '' : 'Economy', '']);
  add('Stays', ['stay-example', 'example-hotel', '2099-04-01', '2099-04-04', '14:00', '12:00', 2, 'prepaid', 'SGD', '960.00', 4]);
  const event = (day, order, kind, place, start, duration, party = 'all', state = 'scheduled', flight = '', note = '', zh = '') => add('Plan', ['event-' + day + '-' + order + '-' + party, 'day-' + day, order, kind, place, flight, start, duration, party, state, note, zh]);
  event(1, 1, 'flight', '', '', '', 'all', 'scheduled', 'flight-out');
  event(1, 2, 'transfer', 'example-hotel', '11:15', 45);
  event(1, 3, 'rest', 'example-hotel', '12:00', 30);
  event(1, 4, 'lunch', 'example-cafe', '12:30', 90);
  event(1, 5, 'attraction', 'example-museum', '14:15', 60, 'all', 'optional');
  event(1, 6, 'dinner', 'example-cafe', '18:00', 90);
  event(1, 7, 'hotel_return', 'example-hotel', '19:45', 15);
  event(2, 1, 'rest', 'example-hotel', '09:00', 60);
  event(2, 2, 'attraction', 'example-museum', '10:15', 90);
  event(2, 3, 'lunch', 'example-cafe', '12:15', 90);
  event(2, 4, 'attraction', 'example-park', '14:15', 60, 'all', 'skipped', '', 'Retained for Undo; not an active visit.', '保留以便恢复；不计入有效行程。');
  event(2, 5, 'dinner', 'example-cafe', '18:00', 90);
  event(2, 6, 'hotel_return', 'example-hotel', '19:45', 15);
  event(3, 1, 'rest', 'example-hotel', '09:00', 30);
  event(3, 2, 'attraction', 'example-museum', '10:00', 60, 'parents');
  event(3, 3, 'attraction', 'example-park', '10:00', 90, 'couple');
  event(3, 4, 'lunch', 'example-cafe', '12:00', 90);
  event(3, 5, 'rest', 'example-hotel', '14:00', 120);
  event(3, 6, 'dinner', 'example-cafe', '18:00', 90);
  event(3, 7, 'hotel_return', 'example-hotel', '19:45', 15);
  event(4, 1, 'check_out', 'example-hotel', '09:00', 30);
  event(4, 2, 'lunch', 'example-cafe', '11:00', 90);
  event(4, 3, 'transfer', 'arrival-airport', '14:00', 45);
  event(4, 4, 'dinner', 'example-cafe', '16:00', 90);
  event(4, 5, 'flight', '', '', '', 'all', 'scheduled', 'flight-home');
  add('Reservations', ['reservation-pending', 'activity', 'example-museum', 'day-2', 'not_booked', 'yes', 'https://example.org/book', 'Synthetic missing-booking example.', '虚构的待预订示例。']);
  add('Reading', ['article-museum', 'example-museum', 'architecture', 'A building worth noticing', '值得留意的建筑', 'This fictional museum demonstrates a readable article cell.\nA second paragraph stays in the same source field.', '这座虚构的博物馆用于演示可读的文章单元格。\n第二段仍保存在同一个源字段中。', 'https://example.org/museum']);
  for (let n = 1; n <= 3; n++) {
    add('Media', ['museum-photo-' + n, 'https://example.org/assets/museum-' + n + '.jpg', 'Synthetic photo ' + n, '虚构照片' + n, 'Example asset; not a verified photograph', 'https://example.org/assets']);
    add('Photos', ['article-museum', 'museum-photo-' + n, n, 'Detail ' + n, '细节' + n]);
  }
  add('Dinner Choices', ['choice-cafe', 'event-2-5-all', 'example-cafe', 'Local', '本地菜', '', ''], ['choice-grill', 'event-2-5-all', 'example-grill', 'Grill', '烧烤', '', '']);
  add('Quiz Questions', ['question-example', 'architecture', 'What does this example demonstrate?', '这个示例展示了什么？', 'One source field', '单一源字段', 'Two editable copies', '两份可编辑副本', 'Hardcoded trip text', '硬编码行程文字', 'A second database', '第二个数据库', 'A', 'The article lives in one editable Sheet field.', '文章保存在一个可编辑的表格字段中。', 'article-museum']);
  return {version: 'prototype-1', tables};
}

function read(workbook) {
  assert.ok(workbook && Object.keys(workbook).sort().join() === 'tables,version' && workbook.version === 'prototype-1', 'Unknown prototype envelope');
  assert.deepEqual(Object.keys(workbook.tables).sort(), Object.keys(headers).sort(), 'Unknown or missing prototype tables');
  const tables = {};
  for (const [name, columns] of Object.entries(headers)) {
    const rows = workbook.tables[name];
    assert.ok(Array.isArray(rows) && rows.length <= 5001, 'Invalid table: ' + name);
    assert.deepEqual(rows[0], columns, 'Unexpected columns: ' + name);
    tables[name] = rows.slice(1).filter(row => row.some(value => value !== '' && value != null)).map((row, index) => {
      assert.ok(row.length <= columns.length && row.every(value => value == null || ['string', 'number', 'boolean'].includes(typeof value)), 'Invalid row: ' + name + '!' + (index + 2));
      return Object.fromEntries(columns.map((column, i) => [column, cellValue(name, column, row[i] ?? '')]));
    });
  }
  const keyed = name => {
    const map = new Map();
    for (const row of tables[name]) { const key = row[headers[name][0]]; assert.ok(id(key) && !map.has(key), 'Duplicate or invalid ID: ' + name); map.set(key, row); }
    return map;
  };
  const by = Object.fromEntries(['Days', 'Plan', 'Places', 'Flights', 'Flight Groups', 'Stays', 'Reservations', 'Reading', 'Media', 'Participants', 'Dinner Choices', 'Quiz Questions', 'Documents'].map(name => [name, keyed(name)]));
  const reference = (table, key, at, optional = false) => { assert.ok(optional && key === '' || by[table].has(key), 'Unresolved ' + table + ' reference: ' + at); return by[table].get(key); };
  const bilingual = (row, en, zh, at) => assert.ok(typeof row[en] === 'string' && row[en].trim() && typeof row[zh] === 'string' && row[zh].trim(), 'Incomplete bilingual text: ' + at);
  const url = (value, at, optional = false) => { if (optional && value === '') return; let parsed; try { parsed = new URL(value); } catch {} assert.ok(parsed?.protocol === 'https:' && !parsed.username && !parsed.password, 'Invalid HTTPS URL: ' + at); };
  const iso = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value));
  const dates = new Set();
  for (const row of tables.Days) {
    assert.ok(date(row.Date) && !dates.has(row.Date), 'Duplicate or invalid day date'); dates.add(row.Date);
    bilingual(row, 'Heading', '标题', 'Days'); bilingual(row, 'Summary', '概览', 'Days'); reference('Places', row['City ID'], 'Days'); reference('Media', row['Banner asset'], 'Days', true);
  }
  for (const row of tables.Places) {
    bilingual(row, 'Name', '名称', 'Places'); reference('Places', row['City ID'], 'Places', true); url(row['Map URL'], 'Places', true);
    assert.ok(['city', 'airport', 'hotel', 'attraction', 'restaurant'].includes(row.Kind), 'Unknown place kind');
    assert.ok(['unknown', 'destination_search', 'verified_route'].includes(row['Map status']), 'Unknown map status');
  }
  for (const row of tables.Flights) {
    reference('Places', row['From place'], 'Flights'); reference('Places', row['To place'], 'Flights');
    assert.ok(iso(row['Departure ISO']) && iso(row['Arrival ISO']) && Date.parse(row['Arrival ISO']) > Date.parse(row['Departure ISO']), 'Invalid flight clocks');
  }
  for (const row of tables['Flight Groups']) reference('Flights', row['Flight ID'], 'Flight Groups');
  const passengers = new Set();
  for (const row of tables.Passengers) {
    reference('Flight Groups', row['Group ID'], 'Passengers'); reference('Participants', row['Participant ID'], 'Passengers'); reference('Documents', row['Ticket document'], 'Passengers', true);
    const key = row['Group ID'] + '/' + row['Participant ID']; assert.ok(!passengers.has(key), 'Duplicate passenger assignment'); passengers.add(key);
    assert.ok(row.Cabin === '' || ['Business', 'Economy', 'First', 'Premium Economy'].includes(row.Cabin), 'Invalid cabin');
  }
  const events = tables.Plan.map(row => {
    const day = reference('Days', row['Day ID'], 'Plan');
    assert.ok(Number.isSafeInteger(row.Order) && row.Order > 0, 'Invalid event order');
    assert.ok(['flight', 'transfer', 'rest', 'attraction', 'lunch', 'dinner', 'hotel_return', 'check_out'].includes(row.Kind), 'Unknown event kind');
    assert.ok(['all', 'parents', 'couple'].includes(row.Party), 'Unknown prototype party');
    assert.ok(['scheduled', 'optional', 'skipped', 'deferred'].includes(row.State), 'Unknown event state');
    assert.ok(!['skipped', 'deferred'].includes(row.State) || row.Kind === 'attraction', 'Meals and fixed events cannot skip');
    let start = row.Start, duration = row.Minutes;
    if (row.Kind === 'flight') {
      const flight = reference('Flights', row['Flight ID'], 'Plan flight');
      assert.ok(start === '' && duration === '' && row['Place ID'] === '', 'Flight clocks/places belong to Flights, not Plan');
      assert.equal(day.Date, flight['Departure ISO'].slice(0, 10), 'Flight date conflicts with assigned day');
      start = flight['Departure ISO'].slice(11, 16); duration = (Date.parse(flight['Arrival ISO']) - Date.parse(flight['Departure ISO'])) / 60000;
    } else {
      assert.equal(row['Flight ID'], '', 'Unexpected flight reference'); reference('Places', row['Place ID'], 'Plan');
      assert.ok(time(start) && Number.isSafeInteger(duration) && duration > 0 && minutes(start) + duration <= 1440, 'Invalid event timing');
    }
    return {...copy(row), start, minutes: duration, date: day.Date};
  });
  for (const day of tables.Days) {
    const all = events.filter(event => event['Day ID'] === day['Day ID']); assert.ok(all.length, 'Empty day');
    assert.equal(new Set(all.map(event => event.Order)).size, all.length, 'Duplicate day order');
    const branches = [...new Set(all.map(event => event.Party).filter(party => party !== 'all'))];
    for (const branch of branches.length ? branches : ['all']) {
      const active = all.filter(event => (event.Party === 'all' || event.Party === branch) && !['skipped', 'deferred'].includes(event.State)).sort((a, b) => a.Order - b.Order);
      for (const kind of ['lunch', 'dinner']) assert.ok(active.some(event => event.Kind === kind), 'Missing branch meal: ' + kind);
      for (let i = 1; i < active.length; i++) assert.ok(minutes(active[i].start) >= minutes(active[i - 1].start) + active[i - 1].minutes, 'Overlapping branch events');
    }
  }
  const costs = [];
  for (const row of tables.Stays) {
    reference('Places', row['Place ID'], 'Stays'); assert.ok(date(row['Check-in date']) && date(row['Check-out date']) && row['Check-out date'] > row['Check-in date'], 'Invalid stay dates');
    assert.ok(time(row['Check-in time']) && time(row['Check-out time']), 'Invalid stay times');
    assert.ok(Number.isSafeInteger(row.Rooms) && row.Rooms > 0, 'Invalid room count');
    const cost = [row.Currency, row['Booking total'], row.Travellers];
    if (cost.some(value => value !== '')) {
      const nights = (Date.parse(row['Check-out date']) - Date.parse(row['Check-in date'])) / 86400000;
      const value = {currency: row.Currency, totalMinor: toMinor(row['Booking total'], row.Currency), travellers: row.Travellers, nights};
      require('./website-schema.cjs').sectionKeys({stays: {example: {cost: value}}}, 'prototype');
      costs.push({stayId: row['Stay ID'], cost: value});
    }
  }
  for (const row of tables.Participants) { bilingual(row, 'Name', '姓名', 'Participants'); reference('Media', row['Portrait asset'], 'Participants', true); }
  for (const row of tables.Reading) { reference('Places', row['Place ID'], 'Reading'); bilingual(row, 'Title', '标题', 'Reading'); bilingual(row, 'Body', '正文', 'Reading'); url(row['Source URL'], 'Reading'); }
  for (const row of tables.Media) { bilingual(row, 'Alt', '替代文字', 'Media'); url(row.URL, 'Media'); url(row['Source URL'], 'Media'); }
  const photos = new Set();
  for (const row of tables.Photos) { reference('Reading', row['Article ID'], 'Photos'); reference('Media', row['Asset ID'], 'Photos'); assert.ok(Number.isSafeInteger(row.Order) && row.Order > 0, 'Invalid photo order'); const key = row['Article ID'] + '/' + row.Order; assert.ok(!photos.has(key), 'Duplicate photo position'); photos.add(key); bilingual(row, 'Caption', '说明', 'Photos'); }
  for (const row of tables.Reservations) { reference('Places', row['Place ID'], 'Reservations'); reference('Days', row['Day ID'], 'Reservations'); assert.ok(typeof row.Required === 'boolean', 'Expected booking requirement'); url(row['Booking URL'], 'Reservations', true); }
  for (const row of tables['Dinner Choices']) { const event = reference('Plan', row['Event ID'], 'Dinner Choices'); assert.equal(event.Kind, 'dinner', 'Choice does not reference dinner'); reference('Places', row['Place ID'], 'Dinner Choices'); bilingual(row, 'Cuisine', '菜系', 'Dinner Choices'); }
  for (const row of tables['Quiz Questions']) { reference('Reading', row['Article ID'], 'Quiz Questions'); bilingual(row, 'Question', '题目', 'Quiz Questions'); bilingual(row, 'Explanation', '解释', 'Quiz Questions'); for (const [en, zh] of [['A', '甲'], ['B', '乙'], ['C', '丙'], ['D', '丁']]) bilingual(row, en, zh, 'Quiz Questions'); assert.ok(['A', 'B', 'C', 'D'].includes(row.Answer), 'Invalid quiz answer'); }
  for (const row of tables.Documents) { url(row.URL, 'Documents', true); assert.ok(['ticket', 'hotel', 'insurance', 'receipt'].includes(row.Category), 'Unknown document category'); }
  return {tables, events, costs, status: 'prototype-only', readyForCutover: false};
}

function sheetOperations(name, rows) {
  const sheet_title = title(name), count = rows[0].length;
  return [
    {type: 'update_cells', sheet_title, start_row: 0, start_col: 0, rows: rows.map(row => row.map(value => ({value})))},
    {type: 'format_cells', sheet_title, start_row: 0, end_row: Math.max(100, rows.length), start_col: 0, end_col: count, font_family: 'Arial', font_size: 11, wrap_strategy: 'WRAP', vertical_alignment: 'TOP'},
    {type: 'format_cells', sheet_title, start_row: 0, end_row: 1, start_col: 0, end_col: count, bold: true, background_color: '#E8F0EC', foreground_color: '#243A32'},
    {type: 'freeze', sheet_title, frozen_row_count: 1, frozen_column_count: 1},
    {type: 'resize_dimension', sheet_title, dimension: 'COLUMNS', start_index: 0, end_index: count, pixel_size: 150},
    ...rows[0].flatMap((column, index) => /Body|正文|Note|备注|Explanation|解释|Summary|概览|Address|地址/.test(column) ? [{type: 'resize_dimension', sheet_title, dimension: 'COLUMNS', start_index: index, end_index: index + 1, pixel_size: 300}] : []),
  ];
}

function presentation(workbook) {
  read(workbook);
  const p = column => `'Prototype Plan'!${column}2:${column}`;
  const lookup = (input, sheet, range, column) => `IFERROR(VLOOKUP(${input},'Prototype ${sheet}'!${range},${column},FALSE),"")`;
  const flightStart = `MID(${lookup(p('F'), 'Flights', 'A2:G', 5)},12,5)`;
  const label = `IF(${p('F')}<>"",${lookup(p('F'), 'Flights', 'A2:G', 2)},${lookup(p('E'), 'Places', 'A2:I', 2)})`;
  const summary = `=ARRAYFORMULA(IF(${p('A')}="","",{${lookup(p('B'), 'Days', 'A2:H', 3)},${lookup(p('B'), 'Days', 'A2:H', 2)},IF(${p('F')}<>"",${flightStart},${p('G')}),${label},${p('D')},${p('I')},${p('J')},${p('K')},${p('L')}}))`;
  return {
    Start: [
      ['Sheet redesign prototype', 'Synthetic examples only — not connected to Emilie Travel'],
      ['Start with Summary', 'A generated readable view of every Plan event. Do not edit its formula cells.'],
      ['Edit Days', 'Day headings and summaries live here once, with English and Chinese beside each other.'],
      ['Edit Plan', 'One event per row, including lunch, dinner, transfers, rest and hotel return. Date assignment comes from Day ID.'],
      ['Fixed flight times', 'Edit booking evidence in Flights. A flight event references Flight ID; its Plan Start/Minutes/Place cells stay empty. Summary derives the departure clock.'],
      ['Reusable places', 'Edit a place name or address once in Places. Linked Plan entries and Summary use the same record.'],
      ['Split parties', 'Day 3 has independent parents/couple activities and shared meals. The IDs are synthetic group labels, not permission.'],
      ['Retained skips', 'The skipped park remains in Plan and Summary so it can be restored. Skipping a meal or flight is invalid.'],
      ['Missing bookings', 'Reservations contains one not_booked example. Passengers deliberately includes missing seats, cabin and ticket fields.'],
      ['Hotel costs', 'Enter the booking total in original currency, such as SGD 960.00. Minor units and nights derive automatically in the reader; this is not actual expenditure.'],
      ['Actual expenditure', 'No finance query is copied into this prototype. Keep the existing live query authoritative.'],
      ['Guides and photos', 'Reading owns article text. Media owns asset URLs/alt/credit. Photos owns article associations, order and captions.'],
      ['Example image URLs', 'example.org links are fictional placeholders, not fetched or verified photographs. Actual image files remain in GitHub/site assets.'],
      ['Quizzes and preferences', 'One example question and two dinner choices illustrate editing only. Scores and votes remain service-owned and separate.'],
      ['Validation', 'Live formulas show selected missing-data counts. Node relational checks cover references and chronology; neither certifies real routes or availability.'],
      ['Integration status', 'No live reader/writer, source-version switch, runtime feed or scheduling service consumes these tabs. This is not a completed migration.'],
      ['Existing trips', 'JP3 and CN4 source records, finance, results and website publication remain unchanged.'],
    ],
    Summary: [['Day', 'Date', 'Time', 'Event', 'Kind', 'Party', 'State', 'Note', '备注'], [{formula: summary}]],
    Validation: [
      ['Check', 'Current result'],
      ['Plan events', {formula: '=COUNTA(\'Prototype Plan\'!A2:A)'}],
      ['Required reservations not booked', {formula: '=COUNTIFS(\'Prototype Reservations\'!F2:F,"yes",\'Prototype Reservations\'!E2:E,"not_booked")'}],
      ['Missing seats', {formula: '=COUNTIFS(\'Prototype Passengers\'!A2:A,"<>",\'Prototype Passengers\'!C2:C,"")'}],
      ['Missing cabins', {formula: '=COUNTIFS(\'Prototype Passengers\'!A2:A,"<>",\'Prototype Passengers\'!D2:D,"")'}],
      ['Missing e-ticket references', {formula: '=COUNTIFS(\'Prototype Passengers\'!A2:A,"<>",\'Prototype Passengers\'!E2:E,"")'}],
      ['Photo references', {formula: '=COUNTA(\'Prototype Photos\'!A2:A)'}],
      ['Route/availability evidence', 'Not prepared. No direct-save activation.'],
      ['Public export and migration', 'Not connected. Live privacy/preservation gates still required.'],
      ['Quiz coverage', 'One example question only; the live trip banks are not changed.'],
    ],
  };
}

function operations(name, rows) {
  const result = sheetOperations(name, rows.map(row => row.map(value => typeof value === 'object' ? '' : value)));
  result[0].rows = rows.map(row => row.map(value => value && typeof value === 'object' ? value : {value}));
  if (['Start', 'Validation'].includes(name)) result.push({type: 'resize_dimension', sheet_title: title(name), dimension: 'COLUMNS', start_index: 1, end_index: 2, pixel_size: 640});
  const dropdown = (column, values, condition_type = 'ONE_OF_LIST') => result.push({type: 'set_data_validation', sheet_title: title(name), start_row: 1, end_row: 1000, start_col: column, end_col: column + 1, values, condition_type, strict: true, show_dropdown: true});
  if (name === 'Plan') {
    dropdown(1, ["='Prototype Days'!$A$2:$A"], 'ONE_OF_RANGE');
    dropdown(3, ['flight', 'transfer', 'rest', 'attraction', 'lunch', 'dinner', 'hotel_return', 'check_out']);
    dropdown(4, ["='Prototype Places'!$A$2:$A"], 'ONE_OF_RANGE');
    dropdown(5, ["='Prototype Flights'!$A$2:$A"], 'ONE_OF_RANGE');
    dropdown(8, ['all', 'parents', 'couple']);
    dropdown(9, ['scheduled', 'optional', 'skipped', 'deferred']);
  }
  if (name === 'Reservations') dropdown(5, ['yes', 'no']);
  return result;
}
module.exports = {headers, prototype, read, toMinor, sheetOperations, presentation, operations, title};
