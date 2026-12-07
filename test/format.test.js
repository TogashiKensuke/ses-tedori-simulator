/**
 * 表示の整形（src/js/format.js）のテスト。
 * 実行：npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatNumber, formatYen, formatMan, toMonthly } from '../src/js/format.js';

test('金額の表示', () => {
  assert.equal(formatNumber(1_000_000_000), '1,000,000,000');
  assert.equal(formatNumber(0.001), '0.001');
  assert.equal(formatYen(3_898_550), '3,898,550円');
  assert.equal(formatYen(-6_200), '-6,200円');
  assert.equal(formatMan(498_000), '49.8万円');
  assert.equal(formatMan(3_000_000), '300万円');
});

test('年額から月額（四捨五入）', () => {
  assert.equal(toMonthly(3_898_550), 324_879); // 324,879.17
  assert.equal(toMonthly(5_117_950), 426_496); // 426,495.83
});
