const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

// Read-only card review. Input and generated reports must remain private.
// This checks actual shared-renderer markup, not browser geometry or photo rights.
function auditAttractionWidgets(data, template) {
  const before = JSON.stringify(data);
  const element = () => ({ addEventListener() {}, querySelectorAll() { return []; }, classList: { add() {}, toggle() {} } });
  const document = { documentElement: { lang: 'en' }, getElementById: element, querySelectorAll: () => [], querySelector: element };
  const context = vm.createContext({ document, URL, URLSearchParams, Intl, Date, AbortSignal, Map, setTimeout, clearTimeout,
    window: { matchMedia: () => ({ matches: false }) }, localStorage: { getItem: () => null }, fetch: () => Promise.reject(Error('Offline attraction review')) });
  const script = template.match(/<script>\n([\s\S]*?)<\/script>/)[1];
  vm.runInContext(script.replace(/\ninit\(\);\s*$/, '\n'), context);
  const records = [], sourceCoverageGaps = [];
  const attractionType = value => /attraction|sightseeing|\bvisit\b|shopping|景点|景點|观光|觀光|参观|參觀|购物|購物/i.test(value);
  for (const [slug, trip] of Object.entries(data.trips)) {
    // Exclude booking/finance records from the review context and its HTML payload.
    context.reviewTrip = { days: trip.days, images: trip.images, schedules: trip.schedules,
      sections: { route: trip.sections.route ?? {}, arrival: trip.sections.arrival ?? {}, points: trip.sections.points ?? {},
        overview: trip.sections.overview, stays: trip.sections.stays ?? {}, estimatedSteps: trip.sections.estimatedSteps } };
    context.reviewRegistry = data.registry.find(entry => entry.key === slug);
    vm.runInContext('tripData=reviewTrip;trip=tripData.days;activeTrip=reviewRegistry;', context);
    for (const day of trip.days) {
      const overlays = trip.sections.route?.[day.date]?.stops ?? [];
      if (overlays.length) for (const [index, stop] of day.stops.entries()) {
        if (attractionType([stop.type, stop.typeZh].flat().join(' ')) &&
            !overlays.some(overlay => overlay.sourceOrder === index + 1 || overlay.sourceId && overlay.sourceId === stop.id)) {
          sourceCoverageGaps.push({ trip: slug, date: day.date, sourceOrder: index + 1, issue: 'source-attraction-not-rendered' });
        }
      }
      const effective = overlays.length ? overlays : day.stops.map((stop, i) => ({ ...stop, sourceOrder: i + 1 }));
      for (const [index, overlay] of effective.entries()) {
        const sourceIndex = overlay.sourceOrder ? overlay.sourceOrder - 1 : overlay.sourceId ? day.stops.findIndex(stop => stop.id === overlay.sourceId) : -1;
        const stop = { ...day.stops[sourceIndex], ...overlay };
        const type = [day.stops[sourceIndex]?.type, stop.type].flat().join(' ');
        if (!stop.guide && !stop.photoRequired && !attractionType(type)) continue;
        context.reviewStop = stop; context.reviewDay = day; context.reviewIndex = index;
        const guide = vm.runInContext('attractionPhotoGuide(reviewStop)', context);
        const keys = [...(guide?.highlights ?? []), ...(guide?.gallery ?? []).filter(item => item.kind !== 'illustration')].map(item => item.image).filter(key => trip.images[key]);
        const cards = {};
        let photoCount;
        context.reviewOverlay = overlay; context.reviewFallback = !overlays.length;
        for (const language of ['en', 'zh-Hans']) {
          document.documentElement.lang = language;
          const markup = vm.runInContext('routeStop(reviewFallback?{...translatedDay(reviewDay).stops[reviewIndex],sourceOrder:reviewIndex+1}:reviewOverlay,reviewIndex,translatedDay(reviewDay))', context);
          const start = markup.lastIndexOf('<div class="stop timed-stop"');
          assert.ok(start >= 0 || markup.includes('class="journey-group"'), 'Guide did not use a shared timeline or journey card: ' + slug + '/' + day.date + '/' + index);
          const card = start >= 0 ? markup.slice(start) : markup;
          const summary = card.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? '';
          const primaryPaths = new Set([...summary.matchAll(/<img\b[^>]*src="([^"]+)"/g)].map(match => match[1]));
          const identity = assetPath => { context.reviewPhotoPath = assetPath; return vm.runInContext('photoPathIdentity(reviewPhotoPath)', context); };
          const primaryIdentities = new Set([...primaryPaths].map(identity));
          const expectedPaths = new Set(keys.map(key => identity(trip.images[key].path)).filter(assetPath => !primaryIdentities.has(assetPath)));
          if (photoCount === undefined) photoCount = expectedPaths.size;
          else assert.equal(photoCount, expectedPaths.size, 'Languages must share photo-grid coverage');
          assert.doesNotMatch(card, /class="photo-strip"|<details[^>]*\sopen(?:\s|>)/, 'Attraction uses a legacy strip or expanded default');
          const displayed = photoCount >= 4 ? 4 : photoCount >= 2 ? 2 : photoCount;
          assert.equal((card.match(/class="guide-photo"/g) ?? []).length, displayed, 'Photo grid must show a complete pair or four, with a single-photo fallback');
          const accessible = new Set([...card.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => identity(match[1])));
          for (const [photoIndex,asset] of [...expectedPaths].entries()) {
            if (photoIndex < displayed) assert.ok(accessible.has(asset), 'The selected photo pair/quartet must retain its source images');
            else assert.ok(!accessible.has(asset), 'Surplus photos must not become extra images or fallback photo links');
          }
          if (photoCount) assert.match(card, new RegExp('guide-photo-grid ' + (displayed === 1 ? 'is-single' : 'is-pair')));
          cards[language] = card;
        }
        const layout = photoCount >= 4 ? 'B' : photoCount >= 2 ? 'A' : null;
        const issues = [];
        if (!layout) issues.push('needs-verified-photos');
        if (!stop.guide?.about) issues.push('missing-short-description');
        if (!stop.guide?.aboutExtended && !stop.guide?.facts?.length) issues.push('missing-story');
        const id = slug + '-' + day.date + '-' + index;
        records.push({ id, trip: slug, date: day.date, dayNumber: day.dayNumber, stopIndex: index, sourceOrder: stop.sourceOrder,
          title: Array.isArray(stop.title) ? stop.title : [stop.title, stop.titleZh ?? stop.title],
          path: 'route.' + day.date + '.stops[' + index + ']', photoCount, layout, issues, cards });
      }
    }
  }
  assert.equal(JSON.stringify(data), before, 'Card review must not change source records');
  const summary = { total: records.length, layoutA: records.filter(r => r.layout === 'A').length,
    layoutB: records.filter(r => r.layout === 'B').length, incomplete: records.filter(r => !r.layout).length,
    unrenderedSourceAttractions: sourceCoverageGaps.length, sourceUnchanged: true, browserQA: 'pending', sourceDigest: createHash('sha256').update(before).digest('hex') };
  return { summary, sourceCoverageGaps, records };
}

function attractionReviewPage(audit, template) {
  const css = template.match(/<style>([\s\S]*?)<\/style>/)[1];
  const payload = JSON.stringify(audit).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>All attraction cards · Emilie Travel</title><style>${css}
  .review-controls{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.review-controls button,.review-controls select{font:inherit;min-height:44px;padding:var(--compact-action-pad-block) var(--compact-action-pad-inline);border:1px solid var(--border);border-radius:8px;background:var(--card);color:var(--ink)}.review-status{font-size:var(--text-support);color:var(--muted);margin:8px 0}.review-entry{margin:20px 0}.review-entry>h3{font-size:var(--text-main);margin:0 0 6px}.review-entry[data-incomplete=true]>.review-status{border-inline-start:2px dotted var(--muted);padding-inline-start:8px}
  </style></head><body><main><h2 class="view-title" id="review-title"></h2><p class="review-status" id="review-summary"></p><div class="review-controls"><button id="review-language" type="button">中文</button><button id="review-theme" type="button">Dark mode</button><select id="review-trip" aria-label="Trip"><option value="all">All trips</option></select><button id="review-photos" type="button">Open photos</button></div><p class="review-status" id="review-note"></p><div id="review-cards"></div></main><script>
  const audit=${payload};let language='en',trip='all';const local=(en,zh)=>language==='en'?en:zh;
  function render(){const states=new Map([...document.querySelectorAll('.review-entry')].map(entry=>[entry.id,[...entry.querySelectorAll('details')].map(node=>node.open)]));document.documentElement.lang=language;document.getElementById('review-title').textContent=local('All attraction cards','全部景点卡片');document.getElementById('review-summary').textContent=local(audit.summary.total+' cards · A: '+audit.summary.layoutA+' · B: '+audit.summary.layoutB+' · incomplete: '+audit.summary.incomplete,audit.summary.total+' 张卡片 · A：'+audit.summary.layoutA+' · B：'+audit.summary.layoutB+' · 未完成：'+audit.summary.incomplete);document.getElementById('review-note').textContent=local('Current source card content · A: 2 displayed photos · B: 4 displayed photos · incomplete cards need verified source photos. Browser visual review remains pending.','当前来源内容 · A：显示两张照片 · B：显示四张照片 · 未完成卡片需要已核实的来源照片，仍待浏览器视觉检查。');document.getElementById('review-cards').innerHTML=audit.records.filter(record=>trip==='all'||record.trip===trip).map(record=>'<section class="review-entry" id="'+record.id+'" data-incomplete="'+!record.layout+'"><h3>'+record.trip.toUpperCase()+' · '+record.date+' · '+local('Day ','第 ')+record.dayNumber+(language==='en'?'':' 天')+'</h3><p class="review-status">'+(record.layout?local('Layout ','布局 ')+record.layout:local('Needs verified photos','待补已核实照片'))+' · '+record.photoCount+local(' linked photos',' 张已关联照片')+'</p><div class="day-timeline plain-timeline">'+record.cards[language]+'</div></section>').join('');for(const [id,open]of states)document.getElementById(id)?.querySelectorAll('details').forEach((node,i)=>node.open=Boolean(open[i]));document.getElementById('review-trip').firstElementChild.textContent=local('All trips','全部行程');document.getElementById('review-trip').setAttribute('aria-label',local('Trip','行程'));document.getElementById('review-language').textContent=local('中文','EN');document.getElementById('review-theme').textContent=document.documentElement.dataset.theme==='dark'?local('Light mode','浅色模式'):local('Dark mode','深色模式');document.getElementById('review-photos').textContent=local('Open photos','展开照片');}
  const select=document.getElementById('review-trip');for(const id of new Set(audit.records.map(record=>record.trip))){const option=document.createElement('option');option.value=id;option.textContent=id.toUpperCase();select.append(option);}select.onchange=()=>{trip=select.value;render();};document.getElementById('review-language').onclick=()=>{language=language==='en'?'zh-Hans':'en';render();};document.getElementById('review-theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';render();};document.getElementById('review-photos').onclick=()=>{for(const entry of document.querySelectorAll('.review-entry')){const card=entry.querySelector('.timed-stop-card,.journey-group');if(card)card.open=true;for(const section of entry.querySelectorAll('.guide-section'))if(/Highlights & photos|亮点与拍照/.test(section.querySelector('summary').textContent))section.open=true;}};render();
  </script></body></html>`;
}

if (require.main === module) {
  try {
    const [input, output, ...flags] = process.argv.slice(2);
    assert.ok(input && output, 'Usage: node scripts/audit-attraction-widgets.cjs /private/trips.json /private/review [--require-photo-layout]');
    const root = path.resolve(__dirname, '../..'), target = path.resolve(output);
    assert.ok(!target.startsWith(root + path.sep) || target.startsWith(path.join(root, 'website/.private/')), 'Keep actual trip reviews private');
    const template = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
    const audit = auditAttractionWidgets(JSON.parse(fs.readFileSync(input, 'utf8')), template);
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(target, 'index.html'), attractionReviewPage(audit, template), { mode: 0o600 });
    fs.writeFileSync(path.join(target, 'audit.json'), JSON.stringify({ summary: audit.summary, sourceCoverageGaps: audit.sourceCoverageGaps, records: audit.records.map(({ cards, ...record }) => record) }, null, 2), { mode: 0o600 });
    console.log(JSON.stringify(audit.summary));
    if (flags.includes('--require-photo-layout') && (audit.summary.incomplete || audit.summary.unrenderedSourceAttractions)) process.exitCode = 1;
  } catch (error) { console.error(error.message.split('\n')[0]); process.exitCode = 1; }
}
module.exports = { auditAttractionWidgets, attractionReviewPage };
