const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { primaryPhoto, attractionPhotos, auditAttractionPhotos } = require('../scripts/attraction-photos.cjs');
const schema = require('../scripts/website-schema.cjs');
const { projectExport } = require('../scripts/export-policy.cjs');
const { compareItineraries, enforcePreservation } = require('../scripts/itinerary-diff.cjs');
const date = '2099-01-01';
const fixture = () => ({ registry: [], trips: { example: {
  days: [{ date, stops: [{ id: 'garden', type: 'Attraction - Optional', title: 'Example garden' }] }],
  sections: { overview: { attractionPhotos: 'required' }, route: { [date]: { stops: [{ sourceOrder: 1, photo: 'garden' }] } } },
  images: { garden: { path: '/images/example/garden.webp', alt: ['Garden pond', '花园池塘'] } }
} } });
const validate = data => { schema.sectionKeys(data.trips.example.sections, 'example'); return attractionPhotos(data.trips.example, 'example'); };
assert.equal(validate(fixture()).length, 1);
const before = fixture(); assert.deepEqual(projectExport(before), before);
const missing = fixture(); delete missing.trips.example.sections.route[date].stops[0].photo;
assert.throws(() => validate(missing), /Missing attraction photo.*2099-01-01/);
const omitted = fixture(); omitted.trips.example.sections.route[date].stops = [];
assert.throws(() => validate(omitted), /Missing attraction photo/);
const changedType = fixture(); changedType.trips.example.sections.route[date].stops[0].type = ['Transit', '交通'];
assert.equal(validate(changedType).length, 1, 'An overlay cannot exempt a source attraction');
delete changedType.trips.example.sections.route[date].stops[0].photo;
assert.throws(() => validate(changedType), /Missing attraction photo/);
for (const type of ['Visit', 'Shopping', 'Attraction - Must do', 'Attraction - Optional', '景点']) {
  const data = structuredClone(missing); data.trips.example.days[0].stops[0].type = type;
  assert.throws(() => validate(data), /Missing attraction photo/);
}
for (const type of ['Flight', 'Transit (Scheduled)', 'Accommodation', 'Food']) {
  const data = structuredClone(missing); data.trips.example.days[0].stops[0].type = type;
  assert.equal(validate(data).length, 0);
}
const market = structuredClone(missing); market.trips.example.days[0].stops[0].type = 'Food';
market.trips.example.sections.route[date].stops[0].photoRequired = true;
assert.throws(() => validate(market), /Missing attraction photo/);
for (const photoRequired of [false, 'yes', 1, null]) {
  const data = fixture(); data.trips.example.sections.route[date].stops[0].photoRequired = photoRequired;
  assert.throws(() => validate(data), /photoRequired/);
}
const future = fixture(); future.trips.example.days.push({ date: '2099-01-02', stops: [{ type: 'Attraction' }] });
assert.throws(() => validate(future), /Missing attraction photo.*2099-01-02/);
const typo = fixture(); typo.trips.example.sections.route[date].stops[0].photograph = 'garden';
assert.throws(() => validate(typo), /Unsupported Website Data field/);
const highlight = structuredClone(missing);
highlight.trips.example.sections.route[date].stops[0].guide = { highlights: [{ image: 'garden' }] };
assert.throws(() => validate(highlight), /Missing attraction photo/, 'An expanded-only highlight does not supply the summary image');
assert.equal(primaryPhoto({ photo: 'actual', guide: { gallery: [{ image: 'artwork' }] }, images: ['other'] }), 'actual');
assert.equal(primaryPhoto({ guide: { gallery: [{ image: 'garden' }] } }), 'garden');
assert.equal(primaryPhoto({ images: ['garden'] }), 'garden');
// Explicit artwork typing governs primary selection even without artwork words in alt text.
const illustrated = structuredClone(missing), illustratedTrip = illustrated.trips.example;
illustratedTrip.images.drawing = { path: '/images/example/drawing.webp', alt: ['Earlier garden view', '旧时花园景观'] };
illustratedTrip.images['drawing-alias'] = { ...illustratedTrip.images.drawing };
const illustratedStop = illustratedTrip.sections.route[date].stops[0];
illustratedStop.guide = { gallery: [
  { image: 'drawing', kind: 'illustration', label: ['Earlier view', '旧景观'] },
  { image: 'garden', label: ['Garden photograph', '花园照片'] }
] };
assert.equal(primaryPhoto(illustratedStop, illustratedTrip.images), 'garden');
assert.equal(validate(illustrated)[0].key, 'garden');
assert.equal(primaryPhoto({ ...illustratedStop, images: ['drawing', 'garden'], guide: { gallery: [illustratedStop.guide.gallery[0]] } }, illustratedTrip.images), 'garden');
for (const key of ['drawing', 'drawing-alias']) {
  illustratedStop.photo = key;
  assert.equal(primaryPhoto(illustratedStop, illustratedTrip.images), undefined);
  assert.throws(() => validate(illustrated), /Artwork cannot fulfil/);
}
delete illustratedStop.photo;
illustratedStop.guide.gallery.pop();
assert.equal(primaryPhoto(illustratedStop, illustratedTrip.images), undefined);
assert.throws(() => validate(illustrated), /Missing attraction photo/);
// Reading-gallery preparation cannot promote an ordinary meal into a photo card.
const food = structuredClone(missing), foodTrip = food.trips.example;
foodTrip.days[0].stops[0].type = 'Food';
const foodStop = foodTrip.sections.route[date].stops[0];
foodStop.type = ['Food', '餐饮'];
foodStop.guide = { gallery: [1, 2, 3].map(i => ({ image: 'meal' + i, label: ['Dish reference ' + i, '菜肴参考 ' + i] })) };
for (let i = 1; i <= 3; i++) foodTrip.images['meal' + i] = { path: '/images/example/meal' + i + '.webp', alt: ['Dish ' + i, '菜肴 ' + i] };
const foodBefore = JSON.stringify(food);
assert.equal(primaryPhoto(foodStop, foodTrip.images), undefined);
assert.equal(validate(food).length, 0);
assert.equal(foodStop.guide.gallery.length, 3);
assert.equal(JSON.stringify(food), foodBefore);
for (const configured of [{ photoRequired: true }, { photo: 'meal2' }, { images: ['meal2'] }]) {
  const candidate = { ...foodStop, ...configured };
  assert.ok(primaryPhoto(candidate, foodTrip.images), 'Prepared/required food photos remain enabled');
}
assert.equal(primaryPhoto({ ...foodStop, type: ['Food market attraction', '美食景点'] }, foodTrip.images), 'meal1', 'A major attraction is not an ordinary meal');
for (const key of ['missing', '', null]) {
  const data = fixture(); data.trips.example.sections.route[date].stops[0].photo = key;
  assert.throws(() => validate(data), /photo|image key/i);
}
for (const alt of [['English only'], ['', '花园'], ['Garden', '']]) {
  const data = fixture(); data.trips.example.images.garden.alt = alt;
  assert.throws(() => validate(data), /bilingual/);
}
for (const alt of [['Watercolor garden', '花园'], ['Garden', '花园插画']]) {
  const data = fixture(); data.trips.example.images.garden.alt = alt;
  assert.throws(() => validate(data), /Artwork cannot fulfil/);
}
const banner = fixture(); banner.trips.example.sections.route[date].illustration = 'garden';
assert.throws(() => validate(banner), /Artwork cannot fulfil/, 'A configured day banner is not an attraction photograph');
for (const imagePath of ['https://example.org/photo.jpg', '/images/example/../../private.jpg', '/images/example/illustration.svg']) {
  const data = fixture(); data.trips.example.images.garden.path = imagePath;
  assert.throws(() => validate(data), /stored raster/);
}
const removedPolicy = fixture(); delete removedPolicy.trips.example.sections.overview.attractionPhotos;
assert.throws(() => enforcePreservation(compareItineraries(before, removedPolicy)), /Unapproved itinerary/);
assert.throws(() => enforcePreservation(compareItineraries(before, missing)), /Unapproved itinerary/);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'attraction-photos-'));
try {
  const file = path.join(root, 'images/example/garden.webp'); fs.mkdirSync(path.dirname(file), { recursive: true });
  assert.throws(() => auditAttractionPhotos(before, root), /Missing stored/);
  fs.writeFileSync(file, '<html>not an image</html>');
  assert.throws(() => auditAttractionPhotos(before, root), /Invalid stored/);
  fs.copyFileSync(path.resolve(__dirname, '../dist/images/jp3/uji-osaka-banner.webp'), file);
  const report = auditAttractionPhotos(before, root); assert.equal(report.total, 1);
  assert.equal(report.subjectAndRightsReviewRequired, true, 'A file format check cannot certify photographic content');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
console.log('Attraction-photo contract: optional/future/fallback cards, source classification, bilingual alt, strict fields, stored raster assets, export and preservation passed.');
