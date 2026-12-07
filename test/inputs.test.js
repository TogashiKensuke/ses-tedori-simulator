/**
 * 入力の解釈・検証（src/js/inputs.js）のテスト。
 * 実行：npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_LIMITS,
  INPUT_DEFAULTS,
  EXPENSE_MODES,
  KOKUHO_FIELDS,
  parseInputs,
  convertExpenseValue,
  kokuhoFieldName,
  resolveExpenseMode,
  stepOf,
} from '../src/js/inputs.js';
import { KOKUHO_DEFAULT, BREAKEVEN_SEARCH } from '../src/js/constants.js';
import { YEN_PER_MAN } from '../src/js/format.js';

/** 画面の初期値どおりのフォーム。overrides で一部を差し替える */
function formWith(overrides = {}) {
  const values = Object.fromEntries(Object.entries(INPUT_DEFAULTS).map(([k, v]) => [k, String(v)]));
  for (const r of KOKUHO_DEFAULT) {
    for (const { field } of KOKUHO_FIELDS) values[kokuhoFieldName(r.key, field)] = String(r[field]);
  }
  Object.assign(values, overrides);
  return (name) => values[name] ?? '';
}

test('初期値を円単位の計算入力に直す', () => {
  const { input, error } = parseInputs(formWith());
  assert.equal(error, undefined);
  assert.equal(input.monthlyPrice, 700_000);
  assert.equal(input.salary, 5_000_000);
  assert.equal(input.age, 39);
  assert.deepEqual(input.expense, { mode: 'rate', value: 10 });
  assert.deepEqual(input.kokuhoRates, KOKUHO_DEFAULT);
});

test('月単価の0.1万円単位を円に直す', () => {
  assert.equal(parseInputs(formWith({ monthlyPrice: '49.8' })).input.monthlyPrice, 498_000);
  assert.equal(parseInputs(formWith({ monthlyPrice: '0.1' })).input.monthlyPrice, 1_000);
});

test('月単価の上限は分岐点の探索範囲の上限と同じ', () => {
  assert.equal(INPUT_LIMITS.monthlyPrice.max * YEN_PER_MAN, BREAKEVEN_SEARCH.max);
});

test('範囲の両端ちょうどは受け付ける', () => {
  const kokuhoRate = kokuhoFieldName('iryo', 'rate');
  const kokuhoCap = kokuhoFieldName('iryo', 'cap');
  for (const overrides of [
    { monthlyPrice: String(INPUT_LIMITS.monthlyPrice.min) },
    { monthlyPrice: String(INPUT_LIMITS.monthlyPrice.max) },
    { salary: String(INPUT_LIMITS.salary.min) },
    { salary: String(INPUT_LIMITS.salary.max) },
    { age: String(INPUT_LIMITS.age.min) },
    { age: String(INPUT_LIMITS.age.max) },
    { expenseValue: '0' },
    { expenseValue: '100' },
    { expenseMode: 'yen', expenseValue: String(EXPENSE_MODES.yen.max) },
    { [kokuhoRate]: '0' },
    { [kokuhoRate]: '8.333' },
    { [kokuhoCap]: String(INPUT_LIMITS.kokuhoYen.max) },
  ]) {
    assert.equal(parseInputs(formWith(overrides)).error, undefined, JSON.stringify(overrides));
  }
});

test('範囲外・空欄・桁数の多すぎる値はエラー', () => {
  for (const overrides of [
    { monthlyPrice: '' },
    { monthlyPrice: '0' },
    { monthlyPrice: '300.1' },
    { monthlyPrice: '70.15' },
    { salary: '99' },
    { salary: '500.4' },
    { salary: '5001' },
    { age: '19' },
    { age: '65' },
    { age: '39.5' },
    { expenseValue: '100.1' },
    { expenseValue: '10.05' },
    { expenseMode: 'yen', expenseValue: '1000.5' },
    { [kokuhoFieldName('iryo', 'rate')]: '8.3333' },
    { [kokuhoFieldName('iryo', 'cap')]: '-1' },
    { [kokuhoFieldName('iryo', 'perCapita')]: '100.5' },
  ]) {
    assert.ok(parseInputs(formWith(overrides)).error, JSON.stringify(overrides));
  }
});

test('エラー文は範囲を含む', () => {
  assert.equal(parseInputs(formWith({ age: '70' })).error, '年齢は 20〜64歳の整数で入力してください。');
  assert.equal(
    parseInputs(formWith({ monthlyPrice: '301' })).error,
    'SES 月単価は 0.1〜300万円の小数第1位までの数値で入力してください。',
  );
});

test('誤差程度の小数は丸めてから計算に渡す', () => {
  const { input } = parseInputs(formWith({ age: '39.9999999', expenseMode: 'yen', expenseValue: '1000000.0000001' }));
  assert.equal(input.age, 40);
  assert.equal(input.expense.value, 1_000_000);
});

test('経費の入力方法が想定外なら初期値の方法として扱う', () => {
  assert.equal(resolveExpenseMode(''), 'rate');
  assert.equal(resolveExpenseMode('toString'), 'rate');
  assert.equal(resolveExpenseMode('yen'), 'yen');
});

test('経費の入力方法の切替で値を換算する', () => {
  assert.equal(convertExpenseValue(10, 'yen', 70), 840_000);
  assert.equal(convertExpenseValue(840_000, 'rate', 70), 10);
  assert.equal(convertExpenseValue(1_000_000, 'rate', 70), 11.9); // 0.1%単位に四捨五入
  assert.equal(convertExpenseValue(10, 'yen', NaN), null);
  assert.equal(convertExpenseValue(10, 'yen', 0), null); // 売上0円では換算できない
});

test('入力欄の step', () => {
  assert.equal(stepOf(INPUT_LIMITS.monthlyPrice), 0.1);
  assert.equal(stepOf(INPUT_LIMITS.salary), 1);
  assert.equal(stepOf(INPUT_LIMITS.kokuhoRate), 0.001);
});
