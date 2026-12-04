// Synthetic source data shared by regressions and isolated previews. No live trip records.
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

module.exports = { snapshot, tripRows, date };
