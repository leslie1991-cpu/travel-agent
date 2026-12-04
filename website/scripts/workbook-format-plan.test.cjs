'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { plan } = require('./workbook-format-plan.cjs');

test('shared English columns stay visible while Mandarin-only columns group', () => {
  const rows = [
    ['Workbook section', 'Example'], ['Instructions'], [],
    ['Section', 'One'], ['ID', 'Name', '名称', '备注'], ['a', 'A', '甲', '注'],
    ['End section', 'One'], [], ['Section', 'Two'],
    ['ID', 'Value', 'URL', '说明'], ['b', 'B', 'https://example.test', '注'],
    ['End section', 'Two'],
  ];
  const before = JSON.stringify(rows);
  const result = plan('Example', rows);
  assert.deepEqual(result.mixed, [2]);
  assert.deepEqual(result.groups.map(g => [g.start_index, g.end_index]), [[3, 4]]);
  assert.equal(JSON.stringify(rows), before);
  assert.ok(result.operations.every(op => ['format_cells', 'freeze', 'resize_dimension'].includes(op.type)));
  assert.ok(result.operations.every(op => !('number_format' in op)));
});

test('contiguous Mandarin columns use one outline group', () => {
  const result = plan('Example', [['ID', '名称', '备注', 'Value']]);
  assert.deepEqual(result.groups.map(g => [g.start_index, g.end_index]), [[1, 3]]);
});

test('linked review headings and financial number formats are preserved', () => {
  const review = plan('Website Days', [['Title'], ['Instructions'], [], ['Date', '标题']]);
  assert.deepEqual(review.groups.map(g => [g.start_index, g.end_index]), [[1, 2]]);
  const finance = plan('Finance Summary', [['', '=SUM(D4:D)'], ['Import'], ['', '=QUERY(A1:Z)']]);
  assert.deepEqual(finance.groups, []);
  assert.ok(finance.operations.every(op => op.type === 'format_cells' && !('number_format' in op)));
});
