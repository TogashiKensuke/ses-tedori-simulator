/**
 * 画面の入出力。入力が変わるたびに再計算して表示を更新する（送信ボタンなし）。
 * 入力値はこのブラウザの中だけで扱い、送信も保存もしない。
 * 入力の解釈と検証は inputs.js、結果の文は messages.js（どちらも DOM 非依存）に置いている。
 */
import { calcEmployee, calcFreelance, findBreakeven, calcReformComparison } from './calc.js';
import { KOKUHO_DEFAULT, SHAHO_CAP_NOTICE_SALARY } from './constants.js';
import { formatYen, formatMan, toMonthly } from './format.js';
import { diffText, breakevenText } from './messages.js';
import {
  EXPENSE_MODES,
  KOKUHO_FIELDS,
  kokuhoFieldName,
  parseInputs,
  parseNumber,
  convertExpenseValue,
  resolveExpenseMode,
  stepOf,
} from './inputs.js';

const form = document.getElementById('inputs');
const errorEl = document.getElementById('input-error');
const resultsEl = document.getElementById('results');

function fieldValue(name) {
  return form.elements[name]?.value ?? '';
}

/** data-out="employee.shaho.kenpo" のようなパスで表示用の値を引く */
function lookup(view, path) {
  return path.split('.').reduce((obj, key) => obj?.[key], view);
}

/** 計算結果を、テンプレートの data-out が参照する形に整える */
function toView(employee, freelance) {
  const kokuhoByKey = Object.fromEntries(
    freelance.kokuho.items.map((item) => [
      item.key,
      item.capped ? `${formatYen(item.amount)}（上限。計算値 ${formatYen(item.uncapped)}）` : formatYen(item.amount),
    ]),
  );
  return {
    employee: { ...employee, takeHomeMonthly: toMonthly(employee.takeHome) },
    freelance: {
      ...freelance,
      takeHomeMonthly: toMonthly(freelance.takeHome),
      kokuho: { ...kokuhoByKey, total: freelance.kokuho.total },
    },
  };
}

function renderValues(view) {
  for (const el of document.querySelectorAll('[data-out]')) {
    const value = lookup(view, el.dataset.out);
    if (typeof value === 'number') {
      el.textContent = (el.dataset.sign === 'minus' && value > 0 ? '−' : '') + formatYen(value);
    } else {
      el.textContent = value ?? '—';
    }
  }
}

/** 改正前後の差分表。差は増えるとき「＋」、減るとき「−」を付ける */
function renderReformRows(age) {
  const yen = (value) => `${formatYen(value)}／${formatYen(toMonthly(value))}`;
  const sign = (value) => (value > 0 ? '＋' : value < 0 ? '−' : '');
  const signedYen = (value) => `${sign(value)}${formatYen(Math.abs(value))}`;
  const signed = (value, monthly) => `${signedYen(value)}／${signedYen(monthly)}`;
  const rows = calcReformComparison({ age }).map((r) => {
    const tr = document.createElement('tr');
    const cells = [formatMan(r.salary), yen(r.preTakeHome), yen(r.postTakeHome), signed(r.diff, r.diffMonthly)];
    cells.forEach((text, i) => {
      const cell = document.createElement(i === 0 ? 'th' : 'td');
      if (i === 0) cell.scope = 'row';
      cell.textContent = text;
      tr.append(cell);
    });
    return tr;
  });
  document.getElementById('reform-rows').replaceChildren(...rows);
}

function update() {
  const result = parseInputs(fieldValue);
  const { error } = result;
  errorEl.hidden = !error;
  resultsEl.hidden = Boolean(error);
  if (error) {
    errorEl.textContent = error;
    renderValues({});
    return;
  }

  const { input } = result;
  const employee = calcEmployee({ salary: input.salary, age: input.age });
  const freelance = calcFreelance(input);
  const breakeven = findBreakeven(employee.takeHome, input);

  renderValues(toView(employee, freelance));
  renderReformRows(input.age);
  document.getElementById('diff').textContent = diffText(employee.takeHome, freelance.takeHome);
  document.getElementById('breakeven').textContent = breakevenText(breakeven);
  document.getElementById('breakeven-expense-note').hidden = input.expense.mode !== 'yen';
  document.getElementById('shaho-cap-note').hidden = input.salary <= SHAHO_CAP_NOTICE_SALARY;
}

/** 経費欄の単位・説明・入力範囲を、選ばれている入力方法に合わせる */
function syncExpenseUi() {
  const mode = EXPENSE_MODES[resolveExpenseMode(fieldValue('expenseMode'))];
  const valueEl = form.elements.expenseValue;
  valueEl.min = String(mode.min);
  valueEl.max = String(mode.max);
  valueEl.step = String(stepOf(mode));
  valueEl.setAttribute('aria-label', mode.label);
  document.getElementById('expense-unit').textContent = mode.unit;
  document.getElementById('expense-hint').textContent = mode.hint;
}

/** 入力方法を切り替えたら、入っていた値を新しい単位に換算する。換算できなければ値はそのまま残す（検証エラーで気づける） */
function onExpenseModeChange() {
  const converted = convertExpenseValue(
    parseNumber(fieldValue('expenseValue')),
    resolveExpenseMode(fieldValue('expenseMode')),
    parseNumber(fieldValue('monthlyPrice')),
  );
  if (converted !== null) form.elements.expenseValue.value = String(converted);
  syncExpenseUi();
  update();
}

function resetKokuho() {
  for (const r of KOKUHO_DEFAULT) {
    for (const { field } of KOKUHO_FIELDS) {
      form.elements[kokuhoFieldName(r.key, field)].value = String(r[field]);
    }
  }
  update();
}

form.addEventListener('input', (event) => {
  // 経費の入力方法の切替は、値を換算してから再計算する（change で処理）
  if (event.target.name !== 'expenseMode') update();
});
form.addEventListener('change', (event) => {
  if (event.target.name === 'expenseMode') onExpenseModeChange();
});
form.addEventListener('submit', (event) => event.preventDefault());
document.getElementById('kokuho-reset').addEventListener('click', resetKokuho);

// 戻る操作などでブラウザが入力値を復元した場合も、経費の単位表示をそれに合わせる
syncExpenseUi();
update();
