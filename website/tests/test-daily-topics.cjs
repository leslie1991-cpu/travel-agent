const assert = require('node:assert/strict');
const schema = require('../scripts/website-schema.cjs');
const { projectExport } = require('../scripts/export-policy.cjs');
const { compareItineraries, enforcePreservation } = require('../scripts/itinerary-diff.cjs');
const date = '2099-01-01';
const guide = id => ({ id, name: [id, '话题' + id], overview: ['A regional craft.', '地方工艺。'],
  history: ['Its origins explain the technique.', '起源解释了工艺。'], culture: ['Skills pass between generations.', '技艺代代相传。'],
  significance: ['The craft shapes local identity.', '工艺塑造本地特色。'], knownFor: [['Handwork', '手工']],
  facts: [['Tools reveal how it is made.', '工具展示制作方式。']], sources: [{ url: 'https://example.org/official', label: ['Official history', '官方历史'] }] });
const trip = () => ({ days: [{ date, title: 'Example', titleZh: '示例', stops: [] }], sections: {
  overview: { dailyTopics: 'required' }, arrival: {}, route: { [date]: { cityGuide: guide('city'), regionGuide: guide('region'), topicGuides: [guide('craft'), guide('food')] } }
} });
const validate = value => { schema.sectionKeys(value.sections, 'example'); schema.dailyTopics(value, 'example'); };
validate(trip());
const compact = trip(); compact.sections.route[date].cityGuide.shortName = ['City','城市']; validate(compact);
const boundary=trip();boundary.sections.route[date].cityGuide.shortName=['Regional culture','城市故事'];validate(boundary);
const tooLong=trip();tooLong.sections.route[date].cityGuide.shortName=['Regional culture!','城市故事'];assert.throws(()=>validate(tooLong),/shortName/);
compact.sections.route[date].cityGuide.icon='globe';validate(compact);
for(const icon of ['unreviewed','<svg>',null,5]){const invalid=trip();invalid.sections.route[date].cityGuide.icon=icon;assert.throws(()=>validate(invalid),/topic icon/);}
const compactSource={registry:[],trips:{example:compact}};
assert.deepEqual(projectExport(compactSource).trips.example.sections.route[date].cityGuide.shortName,['City','城市']);
assert.equal(projectExport(compactSource).trips.example.sections.route[date].cityGuide.icon,'globe');
const lostIcon=structuredClone(compactSource);delete lostIcon.trips.example.sections.route[date].cityGuide.icon;assert.throws(()=>enforcePreservation(compareItineraries(compactSource,lostIcon)),/Unapproved itinerary/);
for(const invalid of [['Only English'],['Label is too long','城市'],['City','中文标签过长'],['','城市']]) {
 const bad=trip();bad.sections.route[date].cityGuide.shortName=invalid;
 assert.throws(()=>validate(bad),/shortName|English and Chinese/);
}
const missing = trip(); missing.sections.route[date].topicGuides = [];
assert.throws(() => validate(missing), /at least three distinct/);
const future = trip(); future.days.push({ date: '2099-01-02', title: 'Future', titleZh: '未来', stops: [] });
assert.throws(() => validate(future), /2099-01-02/);
const duplicate = trip(); duplicate.sections.route[date].topicGuides[0].id = 'city';
assert.throws(() => validate(duplicate), /once per trip/);
for (const language of [0, 1]) {
  const repeated = trip(); repeated.sections.route[date].topicGuides[0].name[language] = repeated.sections.route[date].cityGuide.name[language];
  assert.throws(() => validate(repeated), /Duplicate topic name/);
}
for (const field of ['name', 'overview', 'history', 'culture', 'significance']) {
  const broken = trip(); broken.sections.route[date].topicGuides[0][field] = ['English only'];
  assert.throws(() => validate(broken), /English and Chinese/);
}
const unknown = trip(); unknown.sections.route[date].topicGuides[0].unreviewed = 'No';
assert.throws(() => validate(unknown), /Unsupported Website Data field/);
const noSource = trip(); noSource.sections.route[date].topicGuides[0].sources = [];
assert.throws(() => validate(noSource), /sources/);
const source = { registry: [], trips: { example: trip() } };
const projected = projectExport(source);
assert.deepEqual(projected.trips.example.sections.route[date].topicGuides, source.trips.example.sections.route[date].topicGuides);
const removed = structuredClone(source); removed.trips.example.sections.route[date].topicGuides.pop();
validate(removed.trips.example); // Still three; preservation independently protects the fourth topic.
assert.throws(() => enforcePreservation(compareItineraries(source, removed)), /Unapproved itinerary/);
const disabled = structuredClone(source); delete disabled.trips.example.sections.overview.dailyTopics;
assert.throws(() => enforcePreservation(compareItineraries(source, disabled)), /Unapproved itinerary/);
console.log('Daily topic contracts passed: minimum three on every future day, unique IDs/names, bilingual sourced prose, strict fields, public export and preservation of topics/policy.');
