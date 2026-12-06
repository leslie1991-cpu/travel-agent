const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { auditSource, parseCSS, contrast, resolve } = require('../scripts/check-design.cjs');
const { auditRenderedUI } = require('../scripts/audit-rendered-ui.cjs');
const { previewDesignStandard } = require('../scripts/preview-design-standard.cjs');
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
assert.deepEqual(auditSource(html).failures, [], 'Shared source design contracts must pass');
assert.equal(contrast('#000000', '#ffffff'), 21);
assert.equal(contrast('#808080', '#808080'), 1);
assert.equal(resolve('var(--a)', { '--a': 'var(--b)', '--b': '6px' }), '6px');
assert.throws(() => resolve('var(--a)', { '--a': 'var(--a)' }), /circular/);
const parsed = parseCSS('/* { ignored } */ @media(max-width:400px){@supports(display:grid){.one,.two{content:"; } /* literal */";padding:var(--a, 6px) /* note */}}} /* trailing */');
assert.equal(parsed.length, 1);
assert.equal(parsed[0].conditions.length, 2);
assert.deepEqual(parsed[0].selectors, ['.one', '.two']);
assert.equal(parsed[0].declarations[0].value, '"; } /* literal */"');
assert.throws(() => parseCSS('.broken{padding:0'), /Unclosed/);
function appended(rule) { return html.replace('</style>', rule + '</style>'); }
for (const [changed, id] of [
  [html.replace('--compact-action-pad-block:6px', '--compact-action-pad-block:0px'), 'token-bounds'],
  [html.replace('--compact-action-pad-inline:10px', '--compact-action-pad-inline:30px'), 'token-bounds'],
  [html.replace('--flight-action-pad-block:3px', '--flight-action-pad-block:0px'), 'token-bounds'],
  [html.replace('--flight-action-pad-inline:6px', '--flight-action-pad-inline:20px'), 'token-bounds'],
  [appended('.flight-passenger button.flight-seat{padding:0}'), 'component-binding'],
  [appended('.flight-actions{display:flex}'), 'component-binding'],
  [appended('.popup button{width:100%}'), 'avatar-layout'],
  [appended('.guide-photo-sources{margin-top:5px}'), 'photo-credit-placement'],
  [appended('.popup button{inline-size:100%}'), 'avatar-layout'],
  [appended('.trip-avatar{max-inline-size:none}'), 'component-binding'],
  [appended('.trip-avatar{block-size:auto}'), 'component-binding'],
  [appended('.trip-avatar img{transform:none}'), 'component-binding'],
  [appended('.trip-avatar img{border:1px solid white}'), 'component-binding'],
  [appended('.trip-participants.is-interactive{gap:4px}'), 'component-binding'],
  [appended('.trip-participants.is-interactive .trip-avatar+.trip-avatar{margin-inline-start:0}'), 'component-binding'],
  [html.replace('--card-action-inset:12px', '--card-action-inset:40px'), 'token-bounds'],
  [html.replace('--text-label:.8125rem', '--text-label:.5rem'), 'type-scale'],
  [html.replace('--text-caption:var(--text-label)', '--text-caption:var(--text-micro)'), 'type-caption'],
  [html.replace('--text-caption:var(--text-label)', '--text-caption:1rem'), 'type-caption'],
  [html.replace('--text-main:1rem', '--text-main:1.25rem'), 'type-hierarchy'],
  [html.replace('--muted:#4c6053', '--muted:#bbbbbb'), 'palette-contrast'],
  [html.replace('--ink:#f4eee3', '--ink:#4e6255'), 'palette-contrast'],
  [html.replace('--focus-color:var(--ink)', '--focus-color:var(--absent)'), 'palette-contrast'],
  [appended('.new-component{font-family:serif}'), 'font-stack'],
  [appended('.new-component{font-size:.91rem}'), 'type-role'],
  [appended('.new-component{font-size:var(--text-invented)}'), 'type-role'],
  [appended('.new-component{font-weight:560}'), 'type-weight'],
  [appended('.attraction-guide .guide-section-body p{font-size:var(--text-micro)}'), 'component-binding'],
  [appended('.new-component{--text-main:.5rem}'), 'type-local-override'],
  [html.replace('--weight-heading:650','--weight-heading:300'), 'type-weight'],
  [appended('.new-component{text-transform:uppercase}'), 'sentence-case'],
  [appended('button:focus{outline:none}'), 'focus'],
  [appended('body{overflow-x:hidden}'), 'page-overflow'],
  [appended('@media(max-width:400px){button.flight-seat{padding:0}}'), 'component-binding'],
  [appended('button.flight-seat{gap:0}'), 'component-binding'],
  [appended('button.flight-seat{min-height:var(--action-size-nav)}'), 'component-binding'],
  [appended('button.flight-seat{font-size:var(--text-label)}'), 'component-binding'],
  [appended('.flight-passengers{margin:0}'), 'component-binding'],
  [html.replace('prefers-reduced-motion:reduce', 'prefers-reduced-motion:no-preference'), 'reduced-motion'],
  [html.replace('initial-scale=1', 'initial-scale=1,user-scalable=no'), 'zoom'],
  [html.replace('initial-scale=1', 'initial-scale=1,maximum-scale=1.5'), 'zoom'],
  [html.replace('</style>', '</style><style>button{padding:0}</style>'), 'shared-stylesheet']
]) assert.ok(auditSource(changed).failures.some(failure => failure.id === id), 'Regression must fail contract: ' + id);

// These fake geometries test the audit algorithm only. No browser QA is claimed.
function element(tag, { text = '', box = {}, style = {}, attributes = {}, classes = [], parent = null } = {}) {
  const bounds = { left: 0, top: 0, width: 40, height: 32, ...box };
  bounds.right = bounds.left + bounds.width; bounds.bottom = bounds.top + bounds.height;
  const node = { tagName: tag.toUpperCase(), classList: new Set(classes), parentElement: parent, textContent: text,
    childNodes: text ? [{ nodeType: 3, textContent: text }] : [], children: [], labels: [],
    clientWidth: bounds.width, clientHeight: bounds.height, scrollWidth: bounds.width, scrollHeight: bounds.height,
    getAttribute: key => attributes[key] ?? null, querySelector: () => null,
    getBoundingClientRect: () => bounds, getClientRects: () => [bounds], contains: other => other === node,
    closest: () => null, matches: () => false,
    style: { visibility: 'visible', display: 'inline-flex', color: 'rgb(20, 30, 20)', backgroundColor: 'rgba(0, 0, 0, 0)',
      backgroundImage: 'none', opacity: '1', fontSize: '14px', fontWeight: '400', overflowX: 'visible', overflowY: 'visible',
      textOverflow: 'clip', outlineStyle: 'solid', outlineWidth: '2px', paddingTop: '6px', paddingBottom: '6px',
      paddingLeft: '10px', paddingRight: '10px', columnGap: '6px', borderLeftWidth: '1px', ...style } };
  return node;
}
function renderAudit({ controls = [], text = [], actions = [], cards = [], subgrid = false, width = 320, scrollWidth = width, focus = null, top = focus } = {}) {
  const root = element('html', { style: { backgroundColor: 'rgb(250, 248, 240)' } });
  root.scrollWidth = scrollWidth; root.lang = 'en'; root.dataset = { theme: 'light' };
  for (const node of [...controls, ...text]) if (!node.parentElement) node.parentElement = root;
  const document = { documentElement: root, activeElement: focus, elementFromPoint: () => top, querySelector: () => null,
    getElementById: () => null, querySelectorAll: selector => selector.startsWith('a[href]') ? controls : selector === 'button.flight-seat' ? actions : selector === '.flight-card' ? cards : text };
  const ctx = vm.createContext({ window: { innerWidth: width, innerHeight: 800 }, document, getComputedStyle: node => node.style, CSS: { supports: () => subgrid } });
  return JSON.parse(JSON.stringify(vm.runInContext('(' + auditRenderedUI.toString() + ')()', ctx)));
}
let report = renderAudit({ controls: [element('button', { text: 'Example action' })], text: [element('p', { text: 'Synthetic explanatory text' })] });
assert.deepEqual(report.failures, []);
assert.equal(report.textContrastChecked, 1);
assert.equal(report.focusCheck, 'not-exercised');
assert.ok(renderAudit({ scrollWidth: 400 }).failures.some(item => item.code === 'page-overflow'));
assert.ok(renderAudit({ controls: [element('button')] }).failures.some(item => item.code === 'control-name'));
const small = element('button', { text: 'Small', box: { width: 16, height: 16 } });
const neighbor = element('button', { text: 'Near', box: { left: 19, width: 24, height: 24 } });
assert.ok(renderAudit({ controls: [small, neighbor] }).failures.some(item => item.code === 'target-size-or-spacing'));
assert.equal(renderAudit({ controls: [small] }).spacingTargetExceptions, 1);
assert.equal(renderAudit({ controls: [small] }).warnings[0].code, 'target-spacing-exception-review');
const inline = element('a', { text: 'Inline', box: { width: 22, height: 16 }, style: { display: 'inline' } });
inline.closest = selector => selector === 'p,li,dd' ? {} : null;
assert.equal(renderAudit({ controls: [inline] }).inlineTargetExceptions, 1);
const weak = element('p', { text: 'Synthetic weak contrast', style: { color: 'rgb(190, 190, 190)' } });
assert.ok(renderAudit({ text: [weak] }).failures.some(item => item.code === 'text-contrast'));
const translucent = element('p', { text: 'Synthetic opacity', style: { opacity: '0.1' } });
assert.ok(renderAudit({ text: [translucent] }).failures.some(item => item.code === 'text-contrast'));
const gradient = element('p', { text: 'Needs sampling', style: { backgroundImage: 'linear-gradient(white, black)' } });
assert.equal(renderAudit({ text: [gradient] }).textContrastUnverified, 1);
const clipped = element('span', { text: 'Synthetic long label', style: { overflowX: 'hidden' } });
clipped.scrollWidth = 200;
assert.ok(renderAudit({ text: [clipped] }).failures.some(item => item.code === 'text-clipping'));
const action = element('button', { text: 'Example seats', style: { paddingLeft: '0px' } });
assert.ok(renderAudit({ controls: [action], actions: [action] }).failures.some(item => item.code === 'compact-action-spacing'));
const card = element('details', { box: { left: 10, width: 300 } });
const insetAction = element('button', { text: 'Example seat', box: { left: 90 } });
insetAction.closest = selector => selector === '.flight-card' ? card : null;
assert.deepEqual(renderAudit({ controls: [insetAction], actions: [insetAction] }).failures, [], 'Seat-column buttons need not align to the card left inset');
const flushAction = element('button', { text: 'Example seats', box: { left: 11 } });
flushAction.closest = insetAction.closest;
assert.ok(renderAudit({ controls: [flushAction], actions: [flushAction] }).failures.some(item => item.code === 'card-control-inset'));
const overflowAction = element('button', { text: 'Example seat', box: { left: 285 } });
overflowAction.closest = insetAction.closest;
assert.ok(renderAudit({ controls: [overflowAction], actions: [overflowAction] }).failures.some(item => item.code === 'card-control-inset'));
const shortSeat = element('button', { text: 'Example seat', box: { height: 24 } });
assert.ok(renderAudit({ controls: [shortSeat], actions: [shortSeat] }).failures.some(item => item.code === 'compact-seat-target'));
const rows = [0, 1].map(() => {
  const row = element('div');
  row.children = [0, 80, 150, 220, 290].map(left => element('span', { box: { left } }));
  row.querySelector = selector => row.children[['.flight-seat', '.flight-cabin', '.flight-actions>.action', '.flight-checkin-control'].indexOf(selector) + 1];
  return row;
});
card.querySelectorAll = () => rows;
assert.deepEqual(renderAudit({ cards: [card], subgrid: true }).failures, []);
rows[1].children[2] = element('span', { box: { left: 160 } });
assert.ok(renderAudit({ cards: [card], subgrid: true }).failures.some(item => item.code === 'passenger-column-alignment'));
assert.deepEqual(renderAudit({ cards: [card], subgrid: false }).failures, [], 'Fallback wrapping layout must not be judged as a subgrid');
rows[1].children[4] = element('span', { box: { left: 290, top: 36 } });
assert.ok(renderAudit({ cards: [card], subgrid: true }).failures.some(item => item.code === 'passenger-actions-one-line'), 'Stacked check-in must fail');
rows[1].children[4] = element('span', { box: { left: 230 } });
assert.ok(renderAudit({ cards: [card] }).failures.some(item => item.code === 'passenger-actions-overlap'));
const compactSeat = element('button', { text: 'Seat', style: { paddingTop: '3px', paddingBottom: '3px', paddingLeft: '6px', paddingRight: '6px', columnGap: '4px' } });
compactSeat.closest = selector => selector === '.flight-passenger' ? rows[0] : null;
assert.deepEqual(renderAudit({ actions: [compactSeat] }).failures, []);
compactSeat.style.paddingLeft = '0px';
assert.ok(renderAudit({ actions: [compactSeat] }).failures.some(item => item.code === 'compact-action-spacing'));
const focused = element('button', { text: 'Keyboard action', style: { outlineStyle: 'none' } });
focused.matches = selector => selector === ':focus-visible';
assert.ok(renderAudit({ controls: [focused], focus: focused }).failures.some(item => item.code === 'focus-indicator'));
focused.style.outlineStyle = 'solid';
assert.ok(renderAudit({ controls: [focused], focus: focused, top: element('nav') }).failures.some(item => item.code === 'focus-obscured'));
assert.doesNotMatch(JSON.stringify(report), /Synthetic explanatory text|Example action/, 'Reports must omit page content');
console.log('Design contracts passed; mutation tests catch spacing, typography, palette, focus, zoom and component regressions. Browser-audit algorithms passed synthetic geometry tests; actual browser verification remains separate.');

const preview=previewDesignStandard(html);
const variants=JSON.parse(preview.match(/const variants=([\s\S]*?);let language=/)[1]);
for(const lang of ['en','zh-Hans']){
 assert.equal((variants[lang].attraction.match(/class="guide-section"/g)||[]).length,4,'Review reuses all actual guide sections');
 assert.match(variants[lang].flights,/flight-passenger/);assert.match(variants[lang].hotel,/stay-cost/);
}
assert.match(preview,/review-language/);assert.match(preview,/review-theme/);
assert.match(preview,/SYNTHETIC/);assert.doesNotMatch(preview,/trips\.json|docs\.google\.com/,'Review has no dependency on real trip data');
assert.deepEqual(auditSource(preview).failures,[],'Review uses the same audited shared stylesheet');
