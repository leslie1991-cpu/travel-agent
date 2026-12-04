'use strict';

// Formatting only: never change table positions, source values or number formats.
const isMandarin = value => /[\u3400-\u9fff]/u.test(String(value || ''));
function headers(rows, title) {
  const sections = rows.flatMap((row, i) => row[0] === 'Section' && rows[i + 1] ? [i + 1] : []);
  if (sections.length) return sections;
  if (['Website Days', 'Website Stops'].includes(title)) return [3];
  return [0];
}
function plan(title, rows) {
  if (!rows.length) return { operations: [], groups: [], mixed: [] };
  const headRows = headers(rows, title);
  const width = Math.max(...rows.map(row => row.length), 1);
  const operations = [];
  const add = (type, fields) => operations.push({ type, sheet_title: title, ...fields });
  add('format_cells', { start_row: 0, end_row: rows.length, start_col: 0, end_col: width,
    font_family: 'Arial', font_size: 10, vertical_alignment: 'TOP' });
  const finance = ['💰 Finance', 'Finance Summary'].includes(title);
  if (finance) {
    add('format_cells', { start_row: 0, end_row: 1, start_col: 0, end_col: width,
      bold: true, background_color: '#E8F0EC', foreground_color: '#263B35' });
    return { operations, groups: [], mixed: [] };
  }
  const compact = rows[0][0] === 'Workbook section';
  add('format_cells', { start_row: 0, end_row: rows.length, start_col: 0, end_col: width,
    wrap_strategy: 'WRAP' });
  add('freeze', { frozen_row_count: compact ? 5 : headRows[0] + 1, frozen_column_count: 0 });
  for (const i of [...new Set([0, ...headRows])]) {
    add('format_cells', { start_row: i, end_row: i + 1, start_col: 0, end_col: width,
      bold: true, font_size: i === 0 && compact ? 12 : 10,
      background_color: '#365D50', foreground_color: '#FFFFFF' });
    add('resize_dimension', { dimension: 'ROWS', start_index: i, end_index: i + 1, pixel_size: 38 });
  }
  rows.forEach((row, i) => {
    if (row[0] === 'Section' || row[0] === 'End section') {
      add('format_cells', { start_row: i, end_row: i + 1, start_col: 0, end_col: width,
        background_color: row[0] === 'Section' ? '#E8F0EC' : '#F4F6F5',
        foreground_color: '#52665D', bold: row[0] === 'Section' });
    }
  });
  const safe = [], mixed = [];
  for (let c = 0; c < width; c++) {
    const labels = headRows.map(i => rows[i]?.[c]).filter(Boolean);
    const chinese = labels.some(isMandarin);
    if (chinese) (labels.every(isMandarin) ? safe : mixed).push(c);
    const descriptive = labels.some(x => /note|summary|about|detail|description|body|explanation|address|reason|正文|概览|备注/i.test(x));
    const url = labels.some(x => /URL|endpoint/i.test(x));
    const name = labels.some(x => /name|title|label|hotel|名称|标题/i.test(x));
    add('resize_dimension', { dimension: 'COLUMNS', start_index: c, end_index: c + 1,
      pixel_size: descriptive ? 300 : url ? 220 : name ? 210 : 140 });
  }
  const groups = [];
  for (const c of safe) {
    const last = groups.at(-1);
    if (last && last.end_index === c) last.end_index++;
    else groups.push({ sheet_title: title, dimension: 'COLUMNS', start_index: c, end_index: c + 1 });
  }
  return { operations, groups, mixed };
}
module.exports = { plan, headers, isMandarin };
