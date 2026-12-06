// Source-level design contracts. This does not compute browser layout or certify aesthetics.
const fs = require('node:fs');
const path = require('node:path');

function stripComments(text) {
  let result = '', quote = '';
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '\\') { result += char + (text[++index] || ''); continue; }
    if (quote) { result += char; if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; result += char; continue; }
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      if (end < 0) throw Error('Unclosed CSS comment');
      result += ' '; index = end + 1;
    } else result += char;
  }
  return result;
}

// Split CSS only outside quoted strings, comments and functions.
function splitCSS(text, separator) {
  const parts = [];
  let start = 0, quote = '', depth = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '\\') { index++; continue; }
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      if (end < 0) throw Error('Unclosed CSS comment');
      index = end + 1; continue;
    }
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (char === separator && depth === 0) { parts.push(text.slice(start, index)); start = index + 1; }
  }
  if (quote || depth !== 0) throw Error('Unbalanced CSS string or function');
  parts.push(text.slice(start));
  return parts;
}

function parseCSS(css, conditions = []) {
  css = stripComments(css);
  const rules = [];
  let cursor = 0;
  while (cursor < css.length) {
    const rest = css.slice(cursor);
    let open = -1, preludeQuote = '';
    for (let index = 0; index < rest.length; index++) {
      if (rest[index] === '\\') { index++; continue; }
      if (preludeQuote) { if (rest[index] === preludeQuote) preludeQuote = ''; continue; }
      if (rest[index] === '"' || rest[index] === "'") { preludeQuote = rest[index]; continue; }
      if (rest[index] === '/' && rest[index + 1] === '*') {
        const end = rest.indexOf('*/', index + 2);
        if (end < 0) throw Error('Unclosed CSS comment');
        index = end + 1; continue;
      }
      if (rest[index] === '{') { open = index; break; }
    }
    if (open < 0) { if (rest.trim()) throw Error('CSS rule missing a block'); break; }
    const selector = rest.slice(0, open).replace(/\/\*[\s\S]*?\*\//g, '').trim();
    let end = cursor + open + 1, depth = 1, quote = '';
    for (; end < css.length; end++) {
      const char = css[end];
      if (char === '\\') { end++; continue; }
      if (quote) { if (char === quote) quote = ''; continue; }
      if (char === '"' || char === "'") { quote = char; continue; }
      if (char === '/' && css[end + 1] === '*') {
        const close = css.indexOf('*/', end + 2);
        if (close < 0) throw Error('Unclosed CSS comment');
        end = close + 1; continue;
      }
      if (char === '{') depth++;
      else if (char === '}') { depth--; if (depth === 0) break; }
    }
    if (depth !== 0) throw Error('Unclosed CSS block');
    const body = css.slice(cursor + open + 1, end);
    if (/^@(media|supports|layer|container)\b/.test(selector)) rules.push(...parseCSS(body, [...conditions, selector]));
    else if (/^@(?:-\w+-)?keyframes\b/.test(selector)) rules.push(...parseCSS(body, [...conditions, selector]));
    else {
      const declarations = splitCSS(body, ';').filter(value => value.trim()).map(part => {
        const colon = part.indexOf(':');
        if (colon < 1) throw Error('Invalid CSS declaration');
        return { property: part.slice(0, colon).replace(/\/\*[\s\S]*?\*\//g, '').trim().toLowerCase(),
          value: part.slice(colon + 1).trim().replace(/\s*!important\s*$/, '') };
      });
      rules.push({ selector, selectors: splitCSS(selector, ',').map(value => value.trim()), declarations, conditions });
    }
    cursor = end + 1;
  }
  return rules;
}

function resolve(value, tokens, seen = new Set()) {
  return value?.replace(/var\((--[\w-]+)\)/g, (_, key) => {
    if (seen.has(key) || !Object.hasOwn(tokens, key)) throw Error('Missing or circular design token ' + key);
    return resolve(tokens[key], tokens, new Set([...seen, key]));
  });
}

function luminance(hex) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw Error('Contrast contract needs a solid six-digit palette color');
  const components = hex.slice(1).match(/../g).map(part => parseInt(part, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return components[0] * 0.2126 + components[1] * 0.7152 + components[2] * 0.0722;
}

function contrast(a, b) {
  const first = luminance(a), second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function auditSource(html) {
  const failures = [], observations = [];
  const fail = (id, message) => failures.push({ id, message });
  const styles = [...html.matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/g)];
  const css = styles[0]?.[1];
  if (!css) return { failures: [{ id: 'css', message: 'Shared stylesheet missing' }], observations };
  if (styles.length !== 1) fail('shared-stylesheet', 'Keep application rules in the single audited shared stylesheet');
  let rules;
  try { rules = parseCSS(css); } catch (error) { fail('css', error.message); return { failures, observations }; }
  const palette = dark => {
    const values = {};
    // Root specificity exceeds html; the explicit theme attribute exceeds both.
    for (const selector of ['html', ':root', ...(dark ? ['html[data-theme=dark]', '[data-theme=dark]'] : [])]) {
      for (const rule of rules.filter(rule => !rule.conditions.length && rule.selectors.includes(selector))) {
        for (const { property, value } of rule.declarations) if (property.startsWith('--')) values[property] = value;
      }
    }
    return values;
  };
  const tokens = palette(false);
  const valueOf = value => {
    try { return resolve(value, tokens); } catch (error) { fail('token-reference', error.message); return ''; }
  };
  const bounds = {
    '--compact-action-pad-block': [4, 8], '--compact-action-pad-inline': [8, 12], '--compact-action-gap': [4, 8],
    '--flight-action-pad-block': [2, 4], '--flight-action-pad-inline': [5, 7], '--flight-action-gap': [3, 5],
    '--card-action-inset': [8, 16], '--card-action-space-before': [6, 12], '--card-action-space-after': [6, 12],
    '--action-size-compact': [32, 36], '--action-size-dense': [24, 32], '--action-size-nav': [40, 48],
    '--focus-width': [2, 3], '--focus-offset': [2, 4]
  };
  for (const [key, [low, high]] of Object.entries(bounds)) {
    const value = valueOf(tokens[key]);
    const match = value?.match(/^([\d.]+)px$/);
    if (!match || Number(match[1]) < low || Number(match[1]) > high) fail('token-bounds', key + ' must stay within the reviewed compact range ' + low + '–' + high + 'px');
  }
  const roleSizes = {};
  for (const [key, low, high] of [['--text-main', 16, 18], ['--text-support', 14, 16], ['--text-label', 12, 14], ['--text-micro', 12, 13], ['--text-stop', 17, 20]]) {
    const value = valueOf(tokens[key]), match = value?.match(/^([\d.]+)rem$/);
    const size = match ? Number(match[1]) * 16 : NaN;
    roleSizes[key] = size;
    if (!Number.isFinite(size) || size < low || size > high) fail('type-scale', key + ' must use the reviewed readable rem scale');
  }
  if (!(roleSizes['--text-stop'] > roleSizes['--text-main'] && roleSizes['--text-main'] > roleSizes['--text-support'] && roleSizes['--text-support'] >= roleSizes['--text-label'])) fail('type-hierarchy', 'Heading, body and supporting roles must keep their hierarchy');
  if (valueOf(tokens['--text-caption']) !== '.8125rem') fail('type-caption', 'Photo captions must keep the shared 13px role');
  const title = valueOf(tokens['--text-title'])?.match(/^clamp\(([\d.]+)rem,\s*[\d.]+vw,\s*([\d.]+)rem\)$/);
  if (!title || Number(title[1]) * 16 <= roleSizes['--text-stop'] || Number(title[2]) < Number(title[1])) fail('type-title', 'Page title must scale above card headings');
  for (const [role, expected] of Object.entries({section:'1.125rem',stat:'1.5rem',brand:'1rem',weather:'clamp(.8125rem,2.65cqw,1.125rem)','weather-action':'.8125rem',seat:'clamp(1.0625rem,5vw,2rem)'})) {
    if (tokens['--text-'+role] !== expected) fail('type-scale', 'Keep the reviewed ' + role + ' scale consistent');
  }
  for (const [role, expected] of Object.entries({heading:'650',medium:'600',label:'500',normal:'400'})) {
    if (tokens['--weight-'+role] !== expected) fail('type-weight', 'Keep the reviewed ' + role + ' weight consistent');
  }
  const definitions = rules.flatMap(rule => rule.declarations).filter(item => item.property === '--font-family');
  if (definitions.length !== 1) fail('font-stack', 'Define one shared system font stack');
  for (const rule of rules) for (const { property, value } of rule.declarations) {
    if (/^--(?:text-|weight-|leading-|icon-|font-family$)/.test(property) && rule.selector !== ':root') fail('type-local-override', 'Define typography roles once at :root, not per component: ' + rule.selector);
    if (property === 'font-family' && value !== 'var(--font-family)') fail('font-stack', 'Use the shared font stack: ' + rule.selector);
    if (property === 'font' && value !== 'inherit') fail('font-stack', 'Font shorthand must preserve inheritance: ' + rule.selector);
    if (property === 'text-transform' && value === 'uppercase') fail('sentence-case', 'Do not force ordinary UI text to uppercase');
    if (property === 'outline' && /^(?:none|0(?:px)?)\b/.test(value)) fail('focus', 'Do not remove keyboard focus outlines');
    if (/^overflow(?:-x)?$/.test(property) && /^(hidden|clip)$/.test(value) && rule.selectors.some(selector => ['html', 'body', 'main', '#itinerary'].includes(selector))) fail('page-overflow', 'Do not hide page overflow to conceal layout defects');
    if (property === 'font-size') {
      const approved = new Set(['main','support','label','caption','micro','stop','title','section','stat','brand','weather','weather-action','seat']);
      const iconRoles = new Set(['control','weather','flag']);
      const textRole = value.match(/^var\(--text-([a-z-]+)\)$/);
      const iconRole = value.match(/^var\(--icon-([a-z-]+)\)$/);
      const replacementGlyph = value === '0' && rule.selector === '#trip-menu[open]>summary';
      if (!(value === 'inherit' || replacementGlyph || textRole && approved.has(textRole[1]) || iconRole && iconRoles.has(iconRole[1]))) {
        fail('type-role', 'Use a named shared typography role, not a component-specific size: ' + rule.selector);
      } else if (value !== 'inherit' && !replacementGlyph) valueOf(value);
    }
    if (property === 'font-weight' && !/^var\(--weight-(?:heading|medium|label|normal)\)$/.test(value)) {
      fail('type-weight', 'Use a shared semantic weight: ' + rule.selector);
    }
    if (property === 'font-size') {
      const size = value.match(/^([\d.]+)(rem|px)$/);
      if (size && Number(size[1]) * (size[2] === 'rem' ? 16 : 1) < 12) observations.push({ id: 'legacy-small-type', selector: rule.selector, message: 'Sub-12px declaration needs rendered review; later cascade may override it' });
    }
  }
  if (/user-scalable\s*=\s*(?:no|0)\b/i.test(html) || /maximum-scale\s*=\s*(?:0(?:\.\d+)?|1(?:\.\d+)?)\b/i.test(html)) fail('zoom', 'Do not restrict browser zoom below 200%');
  const binding = (selector, property, expected) => {
    const declarations = rules.filter(rule => rule.selectors.includes(selector)).flatMap(rule => rule.declarations).filter(item => item.property === property);
    if (!declarations.length || declarations.some(item => item.value !== expected)) fail('component-binding', selector + ' must use shared ' + property + ' = ' + expected);
  };
  // Portraits are fixed square controls even inside full-width dropdown rows.
  for (const property of ['inline-size','block-size','min-inline-size','max-inline-size','min-block-size','max-block-size']) binding('.trip-avatar', property, 'var(--avatar-size,24px)');
  binding('.trip-avatar', 'aspect-ratio', '1');
  binding('.trip-avatar', 'flex', '0 0 var(--avatar-size,24px)');
  binding('.trip-avatar', 'overflow', 'hidden');
  binding('.trip-avatar img', 'object-fit', 'cover');
  binding('.trip-avatar img', 'transform', 'scale(1.04)');
  binding('.trip-avatar img', 'border', '0');
  binding('.trip-avatar:not(.is-empty):not(.is-more)::before', 'border', '1px solid #000');
  binding('.trip-avatar:not(.is-empty):not(.is-more)::before', 'pointer-events', 'none');
  binding('.trip-avatar+.trip-avatar', 'margin-inline-start', '-6px');
  binding('.trip-participants.is-interactive', 'gap', '0');
  binding('.trip-participants.is-interactive .trip-avatar+.trip-avatar', 'margin-inline-start', '-6px');
  for (const rule of rules) if (rule.selectors.includes('.popup button') && rule.declarations.some(item => ['width','inline-size'].includes(item.property) && item.value === '100%')) fail('avatar-layout', 'Full-width popup actions must not target nested portrait buttons');
  binding('.attraction-guide .guide-section>summary', 'font-size', 'var(--text-main)');
  binding('.attraction-guide .guide-section>summary', 'font-weight', 'var(--weight-medium)');
  binding('.attraction-guide .guide-section-body p', 'font-size', 'var(--text-main)');
  binding('.attraction-guide .guide-section-body p', 'line-height', 'var(--leading-body)');
  binding('button.flight-seat', 'padding', 'var(--compact-action-pad-block) var(--compact-action-pad-inline)');
  binding('button.flight-seat', 'gap', 'var(--compact-action-gap)');
  binding('button.flight-seat', 'min-height', 'var(--action-size-dense)');
  binding('button.flight-seat', 'font-size', 'var(--text-support)');
  binding('button.flight-seat', 'font-weight', 'var(--weight-label)');
  binding('.flight-passenger button.flight-seat', 'padding', 'var(--flight-action-pad-block) var(--flight-action-pad-inline)');
  binding('.flight-passenger button.flight-seat', 'gap', 'var(--flight-action-gap)');
  binding('.flight-passenger button.flight-seat', 'font-size', 'var(--text-label)');
  binding('.flight-actions', 'display', 'contents');
  binding('.flight-passenger .action', 'min-height', 'var(--action-size-dense)');
  binding('.flight-passenger .action', 'justify-self', 'stretch');
  binding('.booking-secondary>summary', 'min-height', 'var(--action-size-dense)');
  binding('#photo-credits a', 'min-height', 'var(--action-size-dense)');
  if (html.includes('guide-photo-sources')) fail('photo-credit-placement', 'Photo source rows belong only in the About credits disclosure');
  binding('.journey-map-references>summary', 'min-height', 'var(--action-size-dense)');
  binding('.agent-suggestion>summary', 'min-height', 'var(--action-size-dense)');
  binding('.dinner-restaurant-body>a', 'min-height', 'var(--action-size-dense)');
  binding('button', 'min-height', 'var(--action-size-nav)');
  binding('.flight-card .flight-party', 'margin', '0 var(--card-action-inset) 8px');
  binding('.flight-passengers', 'margin', '0 var(--card-action-inset) 8px');
  binding(':focus-visible', 'outline', 'var(--focus-width) solid var(--focus-color)');
  binding(':focus-visible', 'outline-offset', 'var(--focus-offset)');
  const reduced = rules.filter(rule => rule.conditions.some(condition => /prefers-reduced-motion\s*:\s*reduce/.test(condition)));
  if (!reduced.some(rule => rule.declarations.some(item => item.property === 'animation-duration' && item.value === '0.01ms')) ||
    !reduced.some(rule => rule.declarations.some(item => item.property === 'scroll-behavior' && item.value === 'auto'))) fail('reduced-motion', 'Respect reduced-motion preferences for animation and scrolling');
  for (const dark of [false, true]) {
    const values = palette(dark), theme = dark ? 'dark' : 'light';
    for (const background of ['--paper', '--card']) for (const [foreground, minimum] of [['--ink', 4.5], ['--muted', 4.5], ['--accent', 4.5], ['--focus-color', 3]]) {
      try {
        const ratio = contrast(resolve(values[foreground], values), resolve(values[background], values));
        if (ratio < minimum) fail('palette-contrast', theme + ' ' + foreground + ' on ' + background + ' is below ' + minimum + ':1');
      } catch (error) { fail('palette-contrast', theme + ': ' + error.message); }
    }
    try {
      if (contrast('#ffffff', resolve(values['--primary'], values)) < 4.5) fail('palette-contrast', theme + ' white action text on --primary is below 4.5:1');
    } catch (error) { fail('palette-contrast', error.message); }
  }
  return { failures, observations, ruleCount: rules.length, scope: 'source contracts only; browser layout, full accessibility and visual review still required' };
}

if (require.main === module) {
  const report = auditSource(fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8'));
  for (const failure of report.failures) console.error(failure.id + ': ' + failure.message);
  console.log(JSON.stringify({ sourceDesignContracts: report.failures.length ? 'failed' : 'passed', failures: report.failures.length,
    legacySmallTypeDeclarations: report.observations.length, browserReview: 'separate; not established by this command' }));
  process.exitCode = report.failures.length ? 1 : 0;
}

module.exports = { auditSource, parseCSS, contrast, resolve };
