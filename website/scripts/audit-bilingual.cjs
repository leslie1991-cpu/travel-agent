const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Execute the shared application without network or a browser. This checks
// content structure and toggle state, never layout or translation semantics.
class Element {
  constructor() {
    this._html = ''; this.children = []; this.attributes = {}; this.events = {};
    this.queries = new Map(); this.dataset = {}; this.classes = new Set(); this.isConnected = true;
    this.classList = { add: name => this.classes.add(name), toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) };
  }
  get innerHTML() { return this._html; }
  set innerHTML(value) { this._html = value; this.queries.clear(); }
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name]; }
  addEventListener(name, fn) { this.events[name] = fn; }
  append(value) { this.children.push(value); }
  prepend(value) { this.children.unshift(value); }
  replaceChildren(...values) { this.children = values; }
  insertAdjacentHTML(where, value) { this._html = where === 'afterbegin' ? value + this._html : this._html + value; }
  querySelector(selector) {
    if (selector === '[aria-current=date]') return this.children.find(item => item.attributes['aria-current'] === 'date');
    if (!this.queries.has(selector)) this.queries.set(selector, new Element());
    return this.queries.get(selector);
  }
  querySelectorAll() { return []; }
  focus() {}
  get firstElementChild() { return this.children[0]; }
  get lastElementChild() { return this.children.at(-1); }
  get childElementCount() { return this.children.length; }
}

function signature(html, language) {
  const collect = pattern => [...html.matchAll(pattern)].map(match => match[1]);
  // Scheduling actions retain their endpoint and stable record/intent. Only
  // their explicitly selected UI language is expected to change on a toggle.
  const linkMarkup = language ? html.replace(/<a\b[^>]*>/g, tag => {
    if (!tag.match(/\sclass="([^"]*)"/)?.[1].split(/\s+/).includes('schedule-stop-action')) return tag;
    return tag.replace(/(\s)href="([^"]*)"/, (_, space, href) => {
      const url = new URL(href.replace(/&amp;/g, '&'));
      assert.deepEqual(url.searchParams.getAll('lang'), [language], 'Scheduling link must use the selected UI language');
      url.searchParams.set('lang', 'presentation');
      return space + 'href="' + url.href + '"';
    });
  }) : html;
  return {
    structure: collect(/<(details|summary|button|img|time|fieldset|legend|input|progress|select|option|h[1-6])\b[^>]*>/g),
    quizVersions: collect(/<option value="([^"]+)"/g),
    icons: collect(/data-timeline-icon="([^"]+)"/g),
    quizzes: collect(/data-quiz-id="([^"]+)"/g),
    quizLeaderboardPlayers: collect(/data-quiz-leaderboard-player="([^"]+)"/g),
    topicIcons: collect(/data-topic-icon="([^"]+)"/g),
    bookingCategories: collect(/data-booking-category="([^"]+)"/g),
    bookingRecords: collect(/data-booking-record="([^"]+)"/g),
    bookingRequirements: collect(/data-booking-requirement="([^"]+)"/g),
    clocks: collect(/datetime="([^"]+)"/g),
    images: collect(/<img\b[^>]*src="([^"]+)"/g),
    links: [...linkMarkup.matchAll(/href="([^"]+)"/g)].map(match => match[1]),
    missing: collect(/class="([^"]*(?:flight-missing|is-missing)[^"]*)"/g)
  };
}

function auditBilingual(data, template) {
  const script = template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/, '\n');
  const findings = [];
  let checks = 0;
  for (const entry of data.registry) {
    const slug = entry.key, nodes = new Map(), saved = new Map();
    const element = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
    const document = { hidden:true, documentElement: { lang: 'en', dataset: {} }, getElementById: element,
      createElement: () => new Element(), querySelectorAll: () => [], querySelector: selector => selector==='dialog[open]'?null:element(selector) };
    const context = vm.createContext({ document, location:{origin:'https://synthetic.invalid'}, window: { matchMedia: () => ({ matches: false }), scrollTo() {} },
      localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
      URL, URLSearchParams, Intl, Date, AbortSignal, setTimeout, clearTimeout, queueMicrotask, console,
      fetch: async () => { throw Error('Network disabled in bilingual source-render audit'); }, dataset: data, slug });
    vm.runInContext(script, context);
    vm.runInContext("Object.assign(appSyncState(slug),{legacy404:true,checked:Date.now()});activeTrip=dataset.registry.find(item=>item.key===slug);tripData=dataset.trips[slug];trip=tripData.days;pastTrips=dataset.pastTrips??[];localDate='2099-01-01';snapshotDate=dataset.updated;snapshotVersion='audit';sourceVerifiedAt=null;", context);
    // These inputs are an explicitly prepared source-render fixture, not a
    // discovery result or an authorization shortcut. Exercise the real atomic
    // directory/display adoption before testing the language readiness gate.
    assert.equal(vm.runInContext('managedContentReady()', context), false, 'Unadopted bilingual fixture must remain unavailable');
    vm.runInContext(`{
      const raw=scheduleDraftContext().base,entry={data:raw,revision:null,version:null,stale:false,authority:'legacy',directory:dataset,registryAuthority:'legacy',registryRevision:null,registryIdentity:JSON.stringify(dataset.registry),registryStale:false};
      managedContentState(slug).views.set(raw,entry);
      managedContentPending={raw,tripKey:slug,entry};flushManagedContent();
    }`, context);
    assert.equal(vm.runInContext('registryAuthorityReady()&&managedContentReady()', context), true, 'Bilingual fixture requires real adopted directory and content');
    assert.equal(vm.runInContext('scheduleDraftContext().base===dataset.trips[slug]&&managedContentAdoptedBase(scheduleDraftContext().base)===dataset.trips[slug]', context), true, 'Bilingual adoption must preserve the exact raw source base');
    vm.runInContext("localDate='2099-01-01';", context);
    const trip = data.trips[slug];
    const cases = [{ name: 'overview', run: 'overview()' }, { name: 'bookings', run: 'bookings()' },
      ...trip.days.map((day, index) => ({ name: day.date, run: 'show(' + index + ')', day, index }))];
    for (const theme of ['light', 'dark']) for (const item of cases) {
      saved.set('travel-theme', theme); document.documentElement.lang = 'en';
      vm.runInContext('theme(preferences("travel-theme"));' + item.run, context);
      const markup = () => item.name === 'overview' ? element('today').innerHTML : element('day-heading').innerHTML + element('itinerary').innerHTML;
      const checkTitles = language => {
        if (trip.sections.overview?.quiz) {
          const expected = item.name === 'overview' || item.day && ((item.day.dayNumber ?? item.index + 1) === 1 || item.index === trip.days.length-1) ? 1 : 0;
          assert.equal((markup().match(/data-launch-quiz/g) ?? []).length, expected, 'Quiz launcher belongs only to Overview and the first/last day: ' + slug + '/' + item.name);
          if (item.name === 'overview') assert.ok(markup().indexOf('overview-weather') < markup().indexOf('data-launch-quiz'), 'Quiz launcher must follow overview weather');
        }
        const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
        for (const day of item.day ? [item.day] : item.name === 'overview' ? trip.days : []) {
          const config = trip.sections.arrival?.[day.date] ?? trip.sections.route?.[day.date];
          const pair = (item.name === 'overview' ? config?.overviewTitle : undefined) ?? config?.title ?? [day.title, day.titleZh];
          const expected = escape(pair[language]);
          // Attributes such as the one-line heading tooltip are not visible
          // title content. Scope overview checks to the corresponding day row
          // so another day's text or a correct tooltip cannot hide a bad title.
          const titleMarkup = item.day ? element('day-heading').innerHTML :
            markup().match(new RegExp('<button\\b[^>]*\\sdata-index="' + trip.days.indexOf(day) + '"[^>]*>([\\s\\S]*?)<\\/button>'))?.[1] ?? '';
          const visible = titleMarkup.match(item.day ? /<h2\b[^>]*>([\s\S]*?)<\/h2>/ : /<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1].replace(/<[^>]*>/g, '');
          assert.ok(visible === expected || !item.day && visible === expected + (language ? ' · 今天' : ' · Today'),
            'Configured title absent from rendered ' + item.name + ': ' + slug);
          if (item.day) {
            const guides = [config?.cityGuide, config?.regionGuide, ...(config?.topicGuides ?? [])].filter(Boolean);
            const quizTopic=trip.sections.overview?.quiz&&((day.dayNumber??item.index+1)===1||item.index===trip.days.length-1);
            const controlLimit=quizTopic?2:3;
            for (const [index,guide] of guides.entries()) {
              // Extra source articles remain nested under the final visible
              // topic; on boundary days the quiz takes one of three controls.
              if(index<controlLimit){
              assert.ok(markup().includes('aria-controls="place-guide-panel-' + escape(guide.id) + '"'), 'Daily topic control absent: ' + slug + '/' + day.date);
              assert.ok(markup().includes('data-topic-icon="' + escape(guide.icon ?? 'book') + '"'), 'Daily topic icon absent: ' + slug + '/' + day.date);
              assert.ok(markup().includes('data-short-label="' + escape((guide.shortName ?? guide.name)[language]) + '"'), 'Daily topic translation absent: ' + slug + '/' + day.date);
              }else assert.ok(!markup().includes('aria-controls="place-guide-panel-'+escape(guide.id)+'"'),'Extra daily topic control: '+slug+'/'+day.date);
              assert.ok(markup().includes('id="place-guide-panel-' + escape(guide.id) + '" role="region"'), 'Daily topic panel absent: ' + slug + '/' + day.date);
            }
          }
        }
      };
      checkTitles(0);
      const original = markup(), english = signature(original, 'en');
      const quizEnglish = trip.sections.overview?.quiz ? ['quizMarkup()', 'quizChooserMarkup()'].map(code=>signature(vm.runInContext(code, context))) : null;
      const state = vm.runInContext('JSON.stringify({selectedDay,view})', context);
      vm.runInContext('changeLanguage()', context);
      checkTitles(1);
      const chinese = signature(markup(), 'zh');
      if (quizEnglish) assert.deepEqual(['quizMarkup()', 'quizChooserMarkup()'].map(code=>signature(vm.runInContext(code, context))), quizEnglish, 'Quiz/chooser structure changes with language: ' + slug);
      for (const field of Object.keys(english)) if (JSON.stringify(english[field]) !== JSON.stringify(chinese[field])) {
        findings.push({ trip: slug, view: item.name, theme, field });
      }
      // Configured bilingual titles must reach both heading entry points.
      if (item.day) {
        const config = trip.sections.arrival?.[item.day.date] ?? trip.sections.route?.[item.day.date];
        const title = config?.title ?? [item.day.title, item.day.titleZh];
        context.expectedTitle = title;
        assert.equal(vm.runInContext('dayTitle(trip[selectedDay])', context), title[1], 'Chinese heading resolver: ' + slug + '/' + item.name);
        const overviewTitle = config?.overviewTitle ?? title;
        assert.equal(vm.runInContext('dayTitle(trip[selectedDay],true)', context), overviewTitle[1], 'Chinese overview resolver: ' + slug + '/' + item.name);
      }
      assert.equal(document.documentElement.lang, 'zh-Hans');
      assert.equal(document.documentElement.dataset.theme, theme, 'Language toggle changed theme');
      assert.equal(vm.runInContext('JSON.stringify({selectedDay,view})', context), state, 'Language toggle changed selected day/view');
      vm.runInContext('changeLanguage()', context);
      assert.equal(document.documentElement.lang, 'en');
      assert.equal(markup(), original, 'English → Chinese → English changed rendered content: ' + slug + '/' + item.name);
      checks++;
    }
  }
  return { checks, findings };
}

if (require.main === module) {
  try {
    const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    const result = auditBilingual(data, fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8'));
    // Diagnostics contain paths/structural field names only, never booking data.
    assert.equal(result.findings.length, 0, 'Bilingual structural mismatch: ' + JSON.stringify(result.findings));
    console.log('Bilingual source-render parity passed: ' + result.checks + ' view/theme toggle round trips. Browser layout and semantic translation review remain separate.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { auditBilingual, signature };
