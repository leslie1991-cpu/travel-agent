const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const schema = require('../scripts/website-schema.cjs');
const { snapshot } = require('./fixtures/site.cjs');
const { importTrip, readRegistry } = require('../scripts/import-website-data.cjs');
const { projectExport } = require('../scripts/export-policy.cjs');
const { auditBilingual, signature } = require('../scripts/audit-bilingual.cjs');
const { compareItineraries, enforcePreservation } = require('../scripts/itinerary-diff.cjs');

const editorLink=lang=>'<a class="schedule-stop-action" href="https://example.org/editor?trip=example&amp;stop=stable-1&amp;intent=time&amp;lang='+lang+'">Edit</a>';
const editorEnglish=signature(editorLink('en'),'en');
assert.deepEqual(editorEnglish,signature(editorLink('zh'),'zh'),'Scheduling UI language may follow the page language');
for(const [before,after]of [['example.org','other.example.org'],['trip=example','trip=other'],['stop=stable-1','stop=stable-2'],['intent=time','intent=skip']]){
 assert.notDeepEqual(editorEnglish.links,signature(editorLink('zh').replace(before,after),'zh').links,'Scheduling identity changes must remain visible: '+before);
}
assert.throws(()=>signature(editorLink('en'),'zh'),/selected UI language/,'Language must actually follow the selected page language');
assert.notDeepEqual(signature(editorLink('en').replace('schedule-stop-action','other-link'),'en').links,signature(editorLink('zh').replace('schedule-stop-action','other-link'),'zh').links,'Other links with lang parameters must compare exactly');
assert.notDeepEqual(signature(editorLink('en').replace('class=','data-class='),'en').links,signature(editorLink('zh').replace('class=','data-class='),'zh').links,'A data attribute cannot opt an unrelated link into normalization');
assert.doesNotThrow(()=>signature(editorLink('zh').replace(' href=',' data-href="https://example.org/ignored?lang=en" href='),'zh'),'Normalize the actual href rather than a similarly named data attribute');

// Details are optional as a bilingual pair; this never approves losing existing details.
const blankNotes = snapshot();
blankNotes.example[1][9] = ''; blankNotes.example[1][21] = '';
const noNoteTrip = importTrip(blankNotes.example, 'example');
assert.equal(noNoteTrip.days[0].stops[0].note, '');
assert.equal(noNoteTrip.days[0].stops[0].noteZh, '');
assert.equal(noNoteTrip.days[1].stops[0].note, 'Walk through the garden.');
for (const column of [9, 21]) {
  const oneSided = snapshot(); oneSided.example[1][column] = '';
  assert.throws(() => importTrip(oneSided.example, 'example'), /Missing translation/);
}
const beforeNotes = { trips: { example: importTrip(snapshot().example, 'example') } };
assert.throws(() => enforcePreservation(compareItineraries(beforeNotes, { trips: { example: noNoteTrip } })), /Unapproved/);

const rows = snapshot();
const registry = readRegistry(rows.registry);
const source = { registry, pastTrips: [], updated: '2099-01-01', trips: Object.fromEntries(
  registry.map(entry => [entry.key, importTrip(rows[entry.key], entry.key)])) };
const trip = source.trips.example, day = trip.days[1];
const config = trip.sections.route[day.date];
config.overviewTitle = ['A custom arrival title', '自定义抵达标题'];
// Translations need not repeat a booking identity. Source flight number still
// selects the same card, and an unrelated flight must never match by date alone.
day.stops[0].type = 'Flight'; day.stops[0].typeZh = '航班';
day.stops[0].title = 'ZZ101 Example Airport to city'; day.stops[0].titleZh = '示例机场前往市区';
trip.sections.bookings.flights[1].number = 'ZZ101';
const template = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const data = projectExport(source);
const original = JSON.stringify(data);
const result = auditBilingual(data, template);
assert.equal(result.findings.length, 0, JSON.stringify(result.findings));
assert.equal(JSON.stringify(data), original, 'Bilingual audit must not mutate source');
assert.equal(result.checks, 16, 'Both trips, all days, overview/bookings and both themes');
assert.throws(()=>auditBilingual(data,template.replace('function flushManagedContent(){','function flushManagedContent(){return;')),/requires real adopted directory and content/,'Audit must not treat prepared or staged inputs as adopted authority');
assert.throws(()=>auditBilingual(data,template.replace('function managedContentReady(){','function managedContentReady(){return false;')),/requires real adopted directory and content/,'Audit must honor the production readiness gate');

const boundaries=structuredClone(source),boundaryTrip=boundaries.trips.example;
boundaryTrip.sections.overview.places=['Synthetic reading','示例文章'];
boundaryTrip.sections.overview.quiz={id:'synthetic-boundary-quiz',title:['Example quiz','示例测验'],questions:Array.from({length:10},(_,i)=>({id:'question-'+i,prompt:['Question '+i,'问题'+i],options:Array.from({length:4},(_,j)=>['Option '+j,'选项'+j]),answer:i%4,explanation:['Example explanation','示例说明'],source:{section:'overview',path:'/places',label:['Reading','文章']}}))};
for(const [index,day]of boundaryTrip.days.entries()){
 const config=boundaryTrip.sections.arrival[day.date]??boundaryTrip.sections.route[day.date];
 const guide=id=>({id:'boundary-'+index+'-'+id,name:['Topic '+index+' '+id,'话题'+index+id],overview:['Overview','概览'],history:['History','历史'],culture:['Culture','文化'],significance:['Significance','意义'],knownFor:[['Craft','工艺']],facts:[['Fact','事实']],sources:[{url:'https://example.org/reading',label:['Source','来源']}]});
 config.cityGuide=guide('city');config.regionGuide=guide('region');config.topicGuides=[guide('craft')];
}
const boundaryData=projectExport(boundaries);assert.equal(auditBilingual(boundaryData,template).findings.length,0,'Quiz plus two controls keeps all extra articles on the first and last days');
const droppedExtraReadings=template.replace('allGuides.slice(buttonLimit)','[]');
assert.notEqual(droppedExtraReadings,template,'The retained-article mutation must change the current renderer');
assert.throws(()=>auditBilingual(boundaryData,droppedExtraReadings),/Daily topic panel absent/,'Retained nested articles remain mandatory');
const crowded=structuredClone(boundaries);delete crowded.trips.example.sections.overview.quiz;
for(const day of crowded.trips.example.days){
 const config=crowded.trips.example.sections.arrival[day.date]??crowded.trips.example.sections.route[day.date];
 const extra=structuredClone(config.topicGuides[0]);extra.id+='-extra';extra.name=['Another topic '+day.date,'另一个话题'+day.date];config.topicGuides.push(extra);
}
const crowdedData=projectExport(crowded);
assert.equal(auditBilingual(crowdedData,template).findings.length,0,'Three topic controls retain additional articles on days without a quiz');
assert.throws(()=>auditBilingual(crowdedData,droppedExtraReadings),/Daily topic panel absent/,'Additional articles remain mandatory without a quiz');
assert.throws(()=>auditBilingual(boundaryData,template.replace('const quiz=firstDay||lastDay?','const quiz=firstDay?')),/Quiz launcher/,'The last-day quiz remains mandatory');

// Mutation proof: returning translated stops instead of canonical source stops
// recreates the duplicate flight that appeared only in Chinese.
const broken = template.replace('function canonicalStop(stop,date){', 'function canonicalStop(stop,date){return stop;');
assert.notEqual(broken, template);
assert.ok(auditBilingual(data, broken).findings.some(item => item.trip === 'example' && item.view === day.date),
  'Audit must catch language-dependent duplicate flight cards');
assert.throws(() => auditBilingual(data, template.replace('const title=dayTitle(entry,true);', 'const title=day.title;')),
  /Configured title absent/, 'Audit must catch the overview discarding configured title translations');
const attributedTitles=template.replace('<strong title="', '<strong class="overview-day-title" title="');
assert.notEqual(attributedTitles,template);
assert.equal(auditBilingual(data,attributedTitles).findings.length,0,'Valid heading attributes do not hide the visible configured title');
const tooltipOnlyTitle=template.replace("esc(title)+(now?", "esc(day.title)+(now?");
assert.notEqual(tooltipOnlyTitle,template);
assert.throws(()=>auditBilingual(data,tooltipOnlyTitle),/Configured title absent/,'A configured tooltip cannot substitute for the visible day title');
const swappedDayTitles=template.replace('const title=dayTitle(entry,true);','const title=dayTitle(trip[(i+1)%trip.length],true);');
assert.notEqual(swappedDayTitles,template);
assert.throws(()=>auditBilingual(data,swappedDayTitles),/Configured title absent/,'Each configured title belongs to its own overview day row');
const brokenTimes = template.replace("label=String(label??'').trim().split(/([–-])/).map(clock).join('');", '');
assert.notEqual(brokenTimes, template);
assert.ok(auditBilingual(data, brokenTimes).findings.length, 'Audit must catch 12/24-hour language-dependent time-pill structure');

for (const field of ['title', 'overviewTitle']) {
  const bad = structuredClone(source); bad.trips.example.sections.route[day.date][field] = 'English only';
  assert.throws(() => projectExport(bad), /Add English and Chinese text/);
}
const cityOnly = structuredClone(trip);
cityOnly.days[1].title = 'Example City';
cityOnly.sections.weather['Example City'] = ['Example City', '示例城市', 35, 135];
cityOnly.sections.route[day.date].title = ['Museum and garden', '示例城市'];
assert.throws(() => schema.bilingualTitles(cityOnly, 'synthetic'), /city-only Chinese/);
cityOnly.sections.route[day.date].title = ['Museum and garden', '博物馆与花园'];
schema.bilingualTitles(cityOnly, 'synthetic');

for (const field of ['researchStatus', 'verification']) {
  const sections = { route: { [day.date]: { title: ['Museum', '博物馆'], stops: [{ guide: { [field]: 'Unverified details' } }] } } };
  assert.throws(() => schema.sectionKeys(sections, 'synthetic'), /Add English and Chinese text/);
  sections.route[day.date].stops[0].guide[field] = ['Unverified details', '细节尚未核实'];
  schema.sectionKeys(sections, 'synthetic');
}
for (const field of ['visitorInfo', 'bookingInfo']) {
  for (const key of ['notes', 'affected', 'bookingChannel', 'payment', 'admission', 'hours', 'status']) {
    // Test only keys allowed in each strict object; unknown keys remain rejected.
    const allowed = field === 'visitorInfo' ? ['notes', 'affected', 'payment', 'admission', 'hours', 'status'] : ['notes', 'bookingChannel', 'status'];
    if (!allowed.includes(key)) continue;
    const sections = { route: { [day.date]: { stops: [{ guide: { [field]: { [key]: 'English prose only' } } }] } } };
    assert.throws(() => schema.sectionKeys(sections, 'synthetic'), /Add English and Chinese text/);
    sections.route[day.date].stops[0].guide[field][key] = ['English prose', '中文内容'];
    schema.sectionKeys(sections, 'synthetic');
  }
}
console.log('Bilingual contracts passed: paired headings/caveats, city-fallback guard, canonical booking identity, structural parity and language-toggle state in both themes.');
