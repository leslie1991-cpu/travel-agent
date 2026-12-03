// Pass this read-only function to an approved browser's page.evaluate().
// It has no Node dependencies and deliberately returns no page text, URLs or booking values.
// It audits the current rendered state only, not an entire trip or WCAG conformance.
function auditRenderedUI() {
  const failures = [], warnings = [];
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const describe = (element, index) => ({ index, tag: element.tagName.toLowerCase(),
    component: [...element.classList].filter(name => /^[a-z][a-z-]+$/.test(name)).slice(0, 3).join('.') });
  const add = (list, code, element, index, metrics = {}) => list.push({ code, ...describe(element, index), ...metrics });
  const visible = element => {
    const style = getComputedStyle(element);
    return element.getClientRects().length > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const modal = document.querySelector('dialog[open]');
  const inScope = element => !modal || modal.contains(element);
  const controls = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary')]
    .filter(element => visible(element) && inScope(element));
  const rect = element => element.getBoundingClientRect();
  const root = document.documentElement;
  if (root.scrollWidth > viewport.width + 1) failures.push({ code: 'page-overflow', width: viewport.width, scrollWidth: root.scrollWidth });
  const disabled = element => Boolean(element.disabled || element.closest('[aria-disabled="true"]'));
  const name = element => {
    const labelled = element.getAttribute('aria-labelledby');
    return element.getAttribute('aria-label')?.trim() ||
      (labelled && labelled.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim()) ||
      [...(element.labels || [])].map(label => label.textContent).join(' ').trim() ||
      (element.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(element.type) ? element.value?.trim() : '') ||
      element.textContent.trim() || element.querySelector('img[alt]')?.alt.trim() || element.getAttribute('title')?.trim();
  };
  const center = box => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  const circleHits = (point, box) => {
    const dx = Math.max(box.left - point.x, 0, point.x - box.right);
    const dy = Math.max(box.top - point.y, 0, point.y - box.bottom);
    return dx * dx + dy * dy < 12 * 12 - 0.01;
  };
  let inlineExceptions = 0, spacingExceptions = 0;
  controls.forEach((element, index) => {
    if (!name(element)) add(failures, 'control-name', element, index);
    if (disabled(element)) return; // WCAG inactive-control exceptions; name is still required.
    const box = rect(element), style = getComputedStyle(element);
    if (box.width >= 24 && box.height >= 24) return;
    if (element.tagName === 'A' && style.display === 'inline' && element.closest('p,li,dd')) { inlineExceptions++; return; }
    const point = center(box);
    const collision = controls.some(other => {
      if (other === element || disabled(other) || element.contains(other) || other.contains(element)) return false;
      const otherBox = rect(other);
      if (otherBox.width < 24 || otherBox.height < 24) {
        const otherCenter = center(otherBox);
        return (point.x - otherCenter.x) ** 2 + (point.y - otherCenter.y) ** 2 < 24 ** 2 - 0.01;
      }
      return circleHits(point, otherBox);
    });
    if (collision) add(failures, 'target-size-or-spacing', element, index, { width: box.width, height: box.height });
    else { spacingExceptions++; add(warnings, 'target-spacing-exception-review', element, index); }
  });
  // The spacing exception above is a geometric screen, not an accessibility certification.
  // An inline exception applies only to links in prose, not compact action buttons.
  [...document.querySelectorAll('button.flight-seat')].filter(element => visible(element) && inScope(element)).forEach((button, index) => {
    const style = getComputedStyle(button), outer = button.closest('.flight-card');
    const vertical = [style.paddingTop, style.paddingBottom].map(parseFloat);
    const horizontal = [style.paddingLeft, style.paddingRight].map(parseFloat);
    const gap = parseFloat(style.columnGap || style.gap);
    const compact = !!button.closest('.flight-passenger');
    const [blockMin, blockMax, inlineMin, inlineMax, gapMin, gapMax] = compact ? [2, 4, 5, 7, 3, 5] : [4, 8, 8, 12, 4, 8];
    if (vertical.some(value => !Number.isFinite(value) || value < blockMin || value > blockMax) || horizontal.some(value => !Number.isFinite(value) || value < inlineMin || value > inlineMax) || !Number.isFinite(gap) || gap < gapMin || gap > gapMax) add(failures, 'compact-action-spacing', button, index);
    if (rect(button).height < 28 || rect(button).width < 24) add(failures, 'compact-seat-target', button, index);
    if (outer) {
      const cardBox = rect(outer), buttonBox = rect(button), outerStyle = getComputedStyle(outer);
      const leftInset = buttonBox.left - cardBox.left - parseFloat(outerStyle.borderLeftWidth || 0);
      const rightInset = cardBox.right - buttonBox.right - parseFloat(outerStyle.borderRightWidth || 0);
      if (leftInset < 8 || rightInset < 8) add(failures, 'card-control-inset', button, index, { leftInset, rightInset });
    }
  });
  [...document.querySelectorAll('.flight-card')].filter(visible).forEach((card, index) => {
    const rows = [...card.querySelectorAll('.flight-passenger')].filter(visible);
    const selectors = ['.flight-seat', '.flight-cabin', '.flight-actions>.action', '.flight-checkin-control'];
    const fields = rows.map(row => selectors.map(selector => row.querySelector(selector)).filter(Boolean));
    fields.forEach((items, rowIndex) => {
      if (items.length !== 4) { add(failures, 'passenger-fields-missing', card, index, { row: rowIndex }); return; }
      const boxes = items.map(rect), centers = boxes.map(box => box.top + box.height / 2);
      if (Math.max(...centers) - Math.min(...centers) > 2) add(failures, 'passenger-actions-one-line', card, index, { row: rowIndex });
      if (boxes.some((box, column) => column && box.left < boxes[column - 1].right - 1)) add(failures, 'passenger-actions-overlap', card, index, { row: rowIndex });
    });
    if (rows.length < 2 || !CSS.supports('grid-template-columns', 'subgrid')) return;
    for (let column = 0; column < selectors.length; column++) {
      const positions = fields.map(items => items[column]?.getBoundingClientRect().left).filter(Number.isFinite);
      if (positions.length === rows.length && Math.max(...positions) - Math.min(...positions) > 2) add(failures, 'passenger-column-alignment', card, index, { column });
    }
  });

  const color = value => {
    if (!value) return null;
    if (/^#[\da-f]{6}$/i.test(value)) return [...value.slice(1).match(/../g).map(part => parseInt(part, 16) / 255), 1];
    const match = value.match(/^rgba?\((.*)\)$/);
    if (!match) return null; // Modern color spaces and image/gradient sampling require separate review.
    const parts = match[1].replace(/,/g, ' ').replace(/\//g, ' ').trim().split(/\s+/);
    if (parts.length < 3 || parts.length > 4) return null;
    const result = parts.slice(0, 3).map(part => parseFloat(part) / (part.endsWith('%') ? 100 : 255));
    const alpha = parts[3] === undefined ? 1 : parseFloat(parts[3]) / (parts[3].endsWith('%') ? 100 : 1);
    return result.every(Number.isFinite) && Number.isFinite(alpha) ? [...result, alpha] : null;
  };
  const blend = (foreground, background) => foreground.slice(0, 3).map((value, index) => value * foreground[3] + background[index] * (1 - foreground[3])).concat(1);
  const luminance = value => value.slice(0, 3).map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const elements = [...document.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,small,span,strong,a,button,summary,time,label,dt,dd')]
    .filter(element => visible(element) && inScope(element) && [...element.childNodes].some(node => node.nodeType === 3 && node.textContent.trim()));
  let contrastChecked = 0, contrastUnverified = 0;
  elements.forEach((element, index) => {
    const style = getComputedStyle(element), box = rect(element);
    const clipped = element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1;
    if (clipped && /hidden|clip/.test(style.overflowX + ' ' + style.overflowY)) {
      if (style.textOverflow === 'ellipsis' && element.getAttribute('title')) add(warnings, 'ellipsis-full-name-review', element, index);
      else add(failures, 'text-clipping', element, index, { width: box.width, height: box.height });
    }
    if (parseFloat(style.fontSize) < 12) add(warnings, 'small-type-review', element, index, { fontSize: parseFloat(style.fontSize) });
    if (disabled(element) || element.closest('button:disabled')) return;
    const chain = [];
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) chain.unshift(ancestor);
    let background = [1, 1, 1, 1], uncertain = false;
    for (const ancestor of chain) {
      const current = getComputedStyle(ancestor), fill = color(current.backgroundColor);
      if (!fill || current.backgroundImage && current.backgroundImage !== 'none' || ancestor !== element && Number(current.opacity) < 1 ||
        ancestor.matches('.day-banner,.illustrated-header,.booking-intro') && ancestor.querySelector('img')) { uncertain = true; break; }
      background = blend(fill, background);
    }
    const foreground = color(style.color);
    if (uncertain || !foreground) { contrastUnverified++; add(warnings, 'contrast-needs-rendered-review', element, index); return; }
    foreground[3] *= Number(style.opacity || 1);
    const ink = luminance(blend(foreground, background)), paper = luminance(background);
    const ratio = (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
    const large = parseFloat(style.fontSize) >= 24 || parseFloat(style.fontSize) >= 18.6666667 && Number(style.fontWeight) >= 700;
    contrastChecked++;
    if (ratio < (large ? 3 : 4.5)) add(failures, 'text-contrast', element, index, { ratio, minimum: large ? 3 : 4.5 });
  });
  let focusCheck = 'not-exercised';
  const active = document.activeElement;
  if (active && active.matches(':focus-visible') && controls.includes(active)) {
    focusCheck = 'checked-current-keyboard-focus';
    const style = getComputedStyle(active), box = rect(active);
    if (style.outlineStyle === 'none' || parseFloat(style.outlineWidth) < 2) add(failures, 'focus-indicator', active, controls.indexOf(active));
    const samples = [[box.left + box.width / 2, box.top + box.height / 2], [box.left + 2, box.top + 2], [box.right - 2, box.bottom - 2]];
    if (!samples.some(([x, y]) => {
      const top = document.elementFromPoint(x, y);
      return top && (top === active || active.contains(top));
    })) add(failures, 'focus-obscured', active, controls.indexOf(active));
  }
  return { viewport, language: root.lang, theme: root.dataset.theme || 'light', surface: modal ? 'dialog' : 'page',
    controlsChecked: controls.length, textContrastChecked: contrastChecked, textContrastUnverified: contrastUnverified,
    inlineTargetExceptions: inlineExceptions, spacingTargetExceptions: spacingExceptions, focusCheck,
    failures, warnings, scope: 'Current rendered state only. No page text or URLs retained. Keyboard sequence, resize/reflow matrix, assistive technology and visual judgment remain separate.' };
}

module.exports = { auditRenderedUI };
