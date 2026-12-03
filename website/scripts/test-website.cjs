const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const template = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const { importTrip, renderPages } = require('./import-website-data.cjs');
const headers = [
  'Date', 'Day', 'City', 'Overview', 'Stay', 'Order', 'Time', 'Stop', 'Type', 'Details',
  'Stop ID', 'Website field', 'Configuration (JSON)', '', '', '', '', '',
  'Day title (中文)', 'Overview (中文)', 'Stop (中文)', 'Details (中文)', 'Agent recommendation (EN)',
  'Agent recommendation (中文)', 'Image key', 'Site image path', 'Alt (EN)', 'Alt (中文)'
];

function date(offset) {
  return new Date(Date.UTC(2099, 0, 1 + offset)).toISOString().slice(0, 10);
}

function tripRows(start) {
  const day = offset => {
    const row = [date(start + offset), offset + 1, 'Example City', 'Temple and museum · riverside lunch · matcha · return for Osaka Shopping', '', 1,
      '09:00am', 'Example Garden', 'Visit', 'Walk through the garden.', 'example-garden-' + (offset + 1)];
    Object.assign(row, { 18: '示例城市', 19: '寺庙与博物馆、河畔午餐与抹茶，然后返回市区购物及晚餐', 20: '示例花园', 21: '游览花园。', 28: '09:00', 29: '游览' });
    return row;
  };
  const section = (name, value) => [...Array(11).fill(''), name, JSON.stringify(value)];
  const illustration = Array(24).fill('');
  illustration.push('example-art', '/images/jp3/uji-osaka-banner.webp', 'Sample watercolor', '示例水彩画');
  const gallery = ['example-art', 'example-photo-two', 'example-photo-three'].map((image, index) =>
    ({ image, label: ['Synthetic gallery subject ' + (index + 1), '测试图库主题 ' + (index + 1)] }));
  const flight = {
    date: date(start), label: '1 January 2099', number: 'SQ622', departureTerminal: '2',
    route: 'Singapore → Osaka Kansai', routeZh: '新加坡 → 大阪关西', time: '14:25–21:25',
    preTrip: true, status: 'private-metadata-flight-status',
    travellers: [{ id: 'example', en: 'Example Traveller', zh: '示例旅客', bookingCode: 'TEST01', seat: '12A', ticket: 'https://drive.google.com/file/d/synthetic-ticket/view', confirmationEmail: 'synthetic-only@example.invalid',
      fareClass: 'private-metadata-fare', addOns: ['private-metadata-addon'],
      cabinBaggage: 'private-metadata-baggage', checkedBaggage: 'private-metadata-checked-baggage', seatSelection: 'private-metadata-seat-selection' }]
  };
  return [headers, day(0), day(1), illustration,
    [...Array(24).fill(''), 'example-photo', '/images/jp3/temple-1.webp', 'Synthetic photo fixture', '测试照片'],
    [...Array(24).fill(''), 'example-photo-two', '/images/jp3/kobe-1.webp', 'Second synthetic photo fixture', '第二张测试照片'],
    [...Array(24).fill(''), 'example-photo-three', '/images/jp3/kobe-2.webp', 'Third synthetic photo fixture', '第三张测试照片'],
    section('overview', { mapProvider: start === 0 ? 'google' : 'amap', attractionPhotos: 'required' }),
    section('route ' + date(start), { stops: [{ sourceOrder: 1, photo: 'example-photo', guide: { gallery } }] }),
    section('stays', { 'Example Hotel': { nameZh: '示例酒店',
      amenities: { breakfast: true, dryer: null, gym: false, laundry: true },
      cost: { currency: start === 0 ? 'SGD' : 'JPY', totalMinor: 123457, travellers: 4, nights: 2 } } }),
    section('bookings', { hotel: { name: 'Example Hotel', voucher: 'https://example.org/private-voucher.pdf',
      roomCount: 2, roomType: 'private-metadata-room', totalPaid: 432.10, currency: 'USD',
      paymentMethod: 'private-metadata-payment', specialRequests: ['private-metadata-request'] },
      paymentReceipts: [{ bookingCode: 'PRIVATE-RECEIPT', currency: 'SGD', total: 123.45, baseFare: 100,
        taxes: 20, processingFee: 3.45, status: 'private-metadata-receipt-status', source: 'private-metadata-receipt-source' },
        { bookingCode: 'PRIVATE-MILEAGE', currency: 'USD', total: 100, miles: 1000, milesDiscount: 10,
          includes: ['private-metadata-inclusion'], source: 'private-metadata-redemption' }],
      documents: [{ name: ['Insurance', '保险'], category: 'insurance', url: 'https://example.org/private-insurance.pdf' }],
      flights: [flight, { date: date(start + 1), label: '2 January 2099', number: 'ZZ102', route: 'Example Airport → Sample Airport', routeZh: '示例机场 → 样本机场', time: '09:00' }] }),
    section('finances', { currency: 'SGD', byCategory: { Flights: 300000, Activities: 15194 } }),
    section('weather', {
      [date(start)]: ['Example City', '示例城市', 35, 135],
      [date(start + 1)]: ['Example City', '示例城市', 35, 135]
    }),
    section('weatherHistory', {
      source: 'Synthetic fixture', referenceSeasons: ['2098'],
      hoursByDate: {
        [date(start)]: Array.from({ length: 24 }, (_, i) => i),
        [date(start + 1)]: Array.from({ length: 24 }, (_, i) => i)
      }
    }),
    section('arrival ' + date(start), {
      title: ['Example Arrival', '示例抵达'],
      cityGuide: { id: 'example-city', name: ['Example City', '示例城市'],
        overview: ['A riverside regional centre.', '河畔地区中心。'],
        history: ['The city grew around its river port.', '城市沿河港发展。'],
        culture: ['Local craft traditions remain part of daily life.', '地方工艺仍融入日常生活。'],
        significance: ['The port connected neighbouring regions.', '港口连接周边地区。'],
        knownFor: [['River markets', '河畔市场']], facts: [['The old market became a public square.', '老市场成为公共广场。']],
        sources: [{ url: 'https://example.org/city-history', label: ['City archive', '城市档案'] }] },
      start: ['Example Airport', '示例机场'], end: ['Example City', '示例城市'],
      regionGuide: { id: 'example-region', name: ['Example Region', '示例地区'],
        overview: ['A region between hills and sea.', '位于山海之间的地区。'],
        history: ['Ports linked its towns.', '港口连接各城镇。'],
        culture: ['Several local traditions coexist.', '多种地方传统并存。'],
        significance: ['Trade connected the region overseas.', '贸易联系本地与海外。'],
        knownFor: [['Tea', '茶']], facts: [['Its old name is still used.', '旧称沿用至今。']],
        sources: [{ url: 'https://example.org/region', label: ['Regional archive', '地区档案'] }] },
      legs: [['train', ['Airport train', '机场列车'], ['Airport to city', '机场前往市区'],
        ['Take the train to the city.', '乘列车前往市区。']]],
      illustratedHeader: true, illustration: 'example-art',
      artwork: { subject: ['Garden', '花园'], place: ['Example City', '示例城市'],
        season: ['Winter', '冬季'], source: 'https://example.org/art' }
    }),
    section('route ' + date(start + 1), {
      title: start === 0 ? ['Example Garden Day', '示例花园日'] :
        ['Example Garden and Heritage Museum', '示例花园与文化博物馆'],
      illustratedHeader: true, illustration: 'example-art',
      artwork: { subject: ['Garden', '花园'], place: ['Example City', '示例城市'],
        season: ['Winter', '冬季'], source: 'https://example.org/art' },
      journey: [{ id: 'outbound-' + start, placement: 'before', sourceOrder: 1,
        suggestedStart: '08:40',
        title: ['Hotel to garden', '酒店到花园'], legs: [{ from: ['Example Hotel', '示例酒店'],
          to: ['Example Garden', '示例花园'], mode: ['Walk', '步行'], duration: ['~10 min', '约10分钟'],
          map: start === 0 ? 'https://www.google.com/maps/' : 'https://uri.amap.com/search?keyword=example' }] }],
      stops: [{ sourceOrder: 1, photo: 'example-photo', estimatedSteps: 11000, guide: { about: ['An example guide', '示例指南'],
        gallery,
        sources: [{ url: 'https://example.org/source', label: ['Official source', '官方资料'] }],
        highlights: [{ label: ['Rooftop phoenix replica', '屋顶凤凰复制品'], image: 'example-art',
          description: ['Synthetic photo fixture only', '仅为测试图片'] },
          { label: ['Original bronze phoenixes in museum', '馆内铜凤凰原件'],
            description: ['Museum originals remain distinct from roof replicas.', '馆内原件与屋顶复制品分开展示。'] }] } }]
    })
  ];
}

function snapshot() {
  return {
    registry: [
      ['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Time zone', 'Spreadsheet ID'],
      ['example', 'FIX01', 'Example', '示例', '🗺️', 'Asia/Tokyo', 'fixture-example'],
      ['sample', 'FIX02', 'Sample', '样本', '🗺️', 'Asia/Shanghai', 'fixture-sample']
    ],
    pastTrips: [['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Month', 'Planner filename']],
    example: tripRows(0), sample: tripRows(2)
  };
}

async function checkWeather() {
  const htmlScript = template.match(/<script>\n([\s\S]*?)<\/script>/)[1];
  const weatherSource = htmlScript.slice(htmlScript.indexOf('const weatherCache'), htmlScript.indexOf('function weatherHeadline'));
  const forecastSource = htmlScript.slice(htmlScript.indexOf('function forecastHours'), htmlScript.indexOf('function weatherChart'));
  const conditionSource = htmlScript.match(/^function weatherCondition\(code\)\{[\s\S]*?^\}/m)[0];
  const context = { AbortSignal, URLSearchParams, local: en => en, localDate: date(0), activeTrip: { timezone: 'Asia/Tokyo' } };
  const readings = Array.from({ length: 24 }, (_, hour) => hour + 2);
  context.tripData = { sections: { weather: { 'Example City': ['Example City', '示例城市', 35, 135] },
    weatherHistory: { hoursByDate: { [date(16)]: readings, [date(1)]: readings } } } };
  let forecastRequests = 0;
  context.fetch = async url => {
    forecastRequests++;
    const forecastDate = new URL(url).searchParams.get('start_date');
    if (forecastDate === date(1)) throw new Error('Test forecast failure');
    return { ok: true, json: async () => ({
      daily: { time: [forecastDate], weather_code: [2] },
      hourly: { time: readings.map((_, i) => forecastDate + 'T' + String(i).padStart(2, '0') + ':00'),
        temperature_2m: readings }
    }) };
  };
  const weather = vm.runInNewContext(weatherSource + forecastSource + conditionSource +
    '\n({ inForecast, weatherReport, weatherCondition })', context);
  const day = offset => ({ date: date(offset), title: 'Example City' });
  assert.equal(weather.inForecast(day(-1)), false);
  assert.equal(weather.inForecast(day(0)), true);
  assert.equal(weather.inForecast(day(15)), true);
  assert.equal(weather.inForecast(day(16)), false);
  assert.equal((await weather.weatherReport(day(15))).forecast.daily.weather_code[0], 2);
  assert.equal(weather.weatherCondition(2)[1], '⛅');
  assert.equal(weather.weatherCondition(undefined)[1], '🌡️');
  assert.equal((await weather.weatherReport(day(16))).hours.length, 24);
  assert.equal((await weather.weatherReport(day(1))).forecast, null);
  assert.equal(forecastRequests, 2);
}

function checkLiveParity(baseline) {
  const data = JSON.parse(fs.readFileSync(path.join(baseline, 'trips.json'), 'utf8'));
  for (const [rendered, html] of renderPages(data, template)) {
    const file = path.relative(path.join(root, 'dist'), rendered);
    assert.ok(Buffer.from(html).equals(fs.readFileSync(path.join(baseline, file))), 'Baseline page differs: ' + file);
  }
  console.log('Both rendered pages match the production baseline byte for byte.');
}

async function main() {
  if (process.argv[2] === '--baseline' && process.argv[3]) return checkLiveParity(process.argv[3]);
  if (!process.argv.includes('--preview')) {
    for (const test of ['test-repository-docs.cjs', 'test-handover.cjs', 'test-source-workbook.cjs', 'test-workbook-prototype.cjs', 'test-trip-workbook-demo.cjs', 'test-trip-workbook-dummy.cjs', 'test-preview-trip-workbook.cjs', 'test-table-feed.cjs', 'test-registry-users.cjs', 'test-registry-trips.cjs', 'test-workbook-contract.cjs', 'test-connector-sheet-pages.cjs', 'test-workbook-flights.cjs', 'test-user-profile.cjs', 'test-schedule-constraints.cjs', 'test-schedule-transactions.cjs', 'test-schedule-source.cjs', 'test-schedule-meals.cjs', 'test-schedule-parallel.cjs', 'test-schedule-flex.cjs', 'test-schedule-service.cjs', 'test-immediate-editor-client.cjs', 'test-trip-feed.cjs', 'test-dinner-voting.cjs', 'test-schedule-playground.cjs', "test-itinerary-editor.cjs", 'test-trip-quiz.cjs', 'test-quiz-sync.cjs', 'test-booking-sections.cjs', 'test-attraction-photos.cjs', 'test-design.cjs', 'test-itinerary-flow.cjs', 'test-itinerary-diff.cjs', 'test-privacy.cjs', 'test-schema.cjs', 'test-timeline-timing.cjs', 'test-sheets-sync.cjs', 'test-export-policy.cjs', 'test-travel-atlas.cjs', 'test-flight-checkin.cjs', 'test-renderer.cjs', 'test-bilingual.cjs', 'test-daily-topics.cjs', 'test-participants.cjs']) {
      execFileSync(process.execPath, [path.join(__dirname, test)], { stdio: 'inherit' });
    }
  }
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'emilie-fixture-'));
  try {
    const fixture = snapshot();
    const wrongDay = tripRows(0);
    wrongDay[1][1] = 0;
    assert.throws(() => importTrip(wrongDay, 'example'), /Day numbering must start at 1/);
    const redEye = tripRows(0);
    redEye.filter(row => row[0] && row[0] !== 'Date').forEach(row => { row[1] -= 1; });
    const dayZero = { date: date(0), longHaulRedEye: true, reason: ['Long-haul overnight flight', '长途过夜航班'], source: 'https://example.org/flight' };
    redEye.push([...Array(11).fill(''), 'itineraryRules', JSON.stringify({ dayZero })]);
    assert.deepEqual(importTrip(redEye, 'example').days.map(day => day.dayNumber), [0, 1]);
    const sameDayArrival = structuredClone(redEye);
    sameDayArrival.at(-1)[12] = JSON.stringify({ dayZero: { ...dayZero, longHaulRedEye: false } });
    assert.throws(() => importTrip(sameDayArrival, 'example'), /long-haul red-eye/);
    if (process.argv.includes('--preview')) {
      assert.ok(!fs.existsSync(path.join(root, 'dist/trips.json')), 'An itinerary snapshot already exists. Move it aside before generating the preview.');
    }
    const first = path.join(scratch, 'first.json');
    const second = path.join(scratch, 'second.json');
    fs.writeFileSync(first, JSON.stringify({ ...fixture, retrievedAt: new Date(Date.now() - 1000).toISOString() }));
    fs.writeFileSync(second, JSON.stringify({ ...fixture, retrievedAt: new Date().toISOString() }));
    if (process.argv.includes('--preview')) {
      execFileSync(process.execPath, [path.join(__dirname, 'import-website-data.cjs'), first], { stdio: 'inherit' });
    } else {
      const app = path.join(scratch, 'website');
      for (const part of ['src', 'scripts', 'dist']) {
        fs.cpSync(path.join(root, part), path.join(app, part), {
          recursive: true,
          filter: source => {
            const relative = path.relative(root, source);
            return !/^dist\/(?:[^/]+\/)?index\.html$/.test(relative) && relative !== 'dist/trips.json';
          }
        });
      }
      const sourceData = { registry: fixture.registry.slice(1).map(([key]) => ({ key })),
        trips: Object.fromEntries(['example', 'sample'].map(key => [key, importTrip(fixture[key], key)])) };
      const baselineFile = path.join(scratch, 'source-baseline.json');
      fs.writeFileSync(baselineFile, JSON.stringify(sourceData));
      execFileSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
        '--baseline', baselineFile, '--include-public-flight-details'], { stdio: 'inherit' });
      const exported = JSON.parse(fs.readFileSync(path.join(app, 'dist/trips.json')));
      assert.equal(exported.trips.example.sections.bookings.flights[0].travellers[0].bookingCode, 'TEST01', 'Explicit public flight opt-in preserves synthetic references through the release wrapper');
      const { projectExport } = require('./export-policy.cjs');
      const { checkPrivacy } = require('./privacy-check.cjs');
      const { compareItineraries, enforcePreservation } = require('./itinerary-diff.cjs');
      const projected = projectExport(sourceData);
      enforcePreservation(compareItineraries(projected, exported));
      checkPrivacy(exported, { includePublicFlightDetails: true });
      const files = ['trips.json', 'index.html', 'sample/index.html'];
      for (const file of files) {
        const text = fs.readFileSync(path.join(app, 'dist', file), 'utf8');
        assert.doesNotMatch(text, /confirmationEmail|synthetic-only@example.invalid|private-voucher|private-insurance|fareClass|addOns|cabinBaggage|checkedBaggage|seatSelection|preTrip|paymentReceipts|roomCount|roomType|totalPaid|paymentMethod|specialRequests|private-metadata|PRIVATE-RECEIPT/);
        for (const detail of ['Example Traveller', '示例旅客', '12A', 'TEST01', 'https://drive.google.com/file/d/synthetic-ticket/view']) {
          assert.ok(text.includes(detail), 'Authorized flight detail missing from ' + file);
        }
      }
      assert.ok(fs.readFileSync(first, 'utf8').includes('confirmationEmail'), 'Source snapshot must retain email metadata');
      for (const trip of Object.values(JSON.parse(fs.readFileSync(path.join(app, 'dist/trips.json'), 'utf8')).trips)) {
        assert.equal(Object.hasOwn(trip.sections.bookings.hotel, 'currency'), false, 'Hotel currency remains source-only');
      }
      assert.equal(JSON.stringify(JSON.parse(fs.readFileSync(first)).example), JSON.stringify(fixture.example), 'All source-only metadata must remain intact');
      const outputBefore = files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8'));
      const sourceFile = path.join(app, 'src/index.html');
      const validSource = fs.readFileSync(sourceFile, 'utf8');
      try {
        fs.writeFileSync(sourceFile, validSource.replace('--card-action-inset:12px', '--card-action-inset:0px'));
        const brokenDesign = spawnSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
          '--baseline', baselineFile, '--include-public-flight-details'], { encoding: 'utf8' });
        assert.equal(brokenDesign.status, 1, 'Broken design contracts must block release promotion');
        const diagnostic = fs.readFileSync(path.join(app, '.private/itinerary-history/last-release-error.txt'), 'utf8');
        assert.match(diagnostic, /Source design contracts failed/);
        assert.deepEqual(files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8')), outputBefore,
          'A design failure must retain the last good generated files');
      } finally { fs.writeFileSync(sourceFile, validSource); }
      try {
        const photoGroups = 'const photoGroups=[...groups.values()].filter(group=>tripData.images[group.key].path!==primaryPhotoPath);';
        assert.ok(validSource.includes(photoGroups), 'Gallery mutation must exercise the current renderer');
        fs.writeFileSync(sourceFile, validSource.replace(photoGroups, photoGroups.replace(';', '.slice(1);')));
        const incompleteGallery = spawnSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
          '--baseline', baselineFile, '--include-public-flight-details'], { encoding: 'utf8' });
        assert.equal(incompleteGallery.status, 1, 'A dropped rendered gallery photo must block release promotion');
        const diagnostic = fs.readFileSync(path.join(app, '.private/itinerary-history/last-release-error.txt'), 'utf8');
        assert.match(diagnostic, /Photo grid loses or duplicates an asset/);
        assert.doesNotMatch(diagnostic, /Synthetic gallery subject|Example Traveller|TEST01|synthetic-ticket|private-metadata/,
          'The photo release gate must report counts without private source content');
        assert.deepEqual(files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8')), outputBefore,
          'An incomplete rendered gallery must retain the last good generated files');
      } finally { fs.writeFileSync(sourceFile, validSource); }
      for (const [change, errorPattern] of [
        [bookings => { delete bookings.hotel.voucher; }, /Unapproved itinerary/],
        [bookings => { bookings.documents.pop(); }, /Unapproved itinerary/],
        [bookings => { delete bookings.flights[0].travellers[0].ticket; }, /Unapproved itinerary/],
        [bookings => { bookings.paymentReceipts.pop(); }, /Unapproved itinerary/],
        [bookings => { delete bookings.hotel.roomCount; }, /Unapproved itinerary/],
        [bookings => { bookings.hotel.specialRequests = [{}]; }, /Invalid source metadata shape/],
        [bookings => { bookings.hotel.unexpected = 'private-metadata-unknown'; }, /Unsupported Website Data field/],
        [bookings => { delete bookings.paymentReceipts[1].includes; }, /Missing source metadata field/],
        [bookings => { bookings.paymentReceipts[0].unexpected = 'private-metadata-unknown'; }, /Unsupported Website Data field/],
        [bookings => { bookings.flights[0].travellers[0].addOns = [{}]; }, /Invalid source metadata shape/],
        [bookings => { bookings.flights[0].scope = 'pre-trip'; }, /Flight date\/scope does not match/],
        [bookings => { bookings.flights[0].travellers[0].unexpectedEmail = 'synthetic@example.invalid'; }, /Unsupported Website Data field/]
      ]) {
        const altered = structuredClone(fixture);
        const row = altered.example.find(row => row[11] === 'bookings');
        const bookings = JSON.parse(row[12]); change(bookings); row[12] = JSON.stringify(bookings);
        fs.writeFileSync(first, JSON.stringify({ ...altered, retrievedAt: new Date(Date.now() - 1000).toISOString() }));
        fs.writeFileSync(second, JSON.stringify({ ...altered, retrievedAt: new Date().toISOString() }));
        const result = spawnSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
          '--baseline', baselineFile, '--include-public-flight-details'], { encoding: 'utf8' });
        assert.equal(result.status, 1, 'Source deletion/unknown field must fail the release wrapper');
        const diagnostic = fs.readFileSync(path.join(app, '.private/itinerary-history/last-release-error.txt'), 'utf8');
        assert.match(diagnostic, errorPattern);
        assert.deepEqual(files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8')), outputBefore,
          'A blocked release must retain every previous generated file');
      }
      console.log('Verified explicit --include-public-flight-details release forwarding without restricted-audience evidence.');
      await checkWeather();
      console.log('Verified Day 1 numbering, the 15-day forecast boundary, and historical fallback.');
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { snapshot };
