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
  changedKokuhoNames,
  kokuhoFieldName,
  namesShowingError,
  parseInputs,
  parseNumber,
  convertExpenseValue,
  resolveExpenseMode,
  stepOf,
} from './inputs.js';

const form = document.getElementById('inputs');
const errorEl = document.getElementById('input-error');
const resultsEl = document.getElementById('results');
const kokuhoDetailsEl = document.getElementById('kokuho-override');

/** 今の入力の間違い（name → エラー文）と、そのうち欄のすぐ下に文を出している欄の name */
let fieldErrors = new Map();
let shownErrorNames = new Set();

/** 直近の update() が使った欄の値（name → 文字列） */
const usedValues = new Map();

function fieldValue(name) {
  return form.elements[name]?.value ?? '';
}

/** 直近の update() の後に、欄の値が変わったか。初回の update() の前は、どの欄も変わった扱いになる */
function changedSinceUpdate(name) {
  return fieldValue(name) !== usedValues.get(name);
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

/**
 * 改正前後の差分表。差は増えるとき「＋」、減るとき「−」を付ける。
 * data-label は、狭い幅で縦に積んだときに見出しの代わりに出す。role が要る理由は index.njk の国保の表のコメントを参照。
 */
function renderReformRows(age) {
  const yen = (value) => `${formatYen(value)}／${formatYen(toMonthly(value))}`;
  const sign = (value) => (value > 0 ? '＋' : value < 0 ? '−' : '');
  const signedYen = (value) => `${sign(value)}${formatYen(Math.abs(value))}`;
  const signed = (value, monthly) => `${signedYen(value)}／${signedYen(monthly)}`;
  const createCell = (tag, label, text) => {
    const cell = document.createElement(tag);
    if (tag === 'th') cell.scope = 'row';
    cell.setAttribute('role', tag === 'th' ? 'rowheader' : 'cell');
    cell.dataset.label = label;
    cell.textContent = text;
    return cell;
  };
  const rows = calcReformComparison({ age }).map((r) => {
    const diffCell = createCell('td', '差（年額／月額）', signed(r.diff, r.diffMonthly));
    diffCell.className = 'reform-table__diff';
    const tr = document.createElement('tr');
    tr.setAttribute('role', 'row');
    tr.append(
      createCell('th', '年収', formatMan(r.salary)),
      createCell('td', '改正前', yen(r.preTakeHome)),
      createCell('td', '改正後', yen(r.postTakeHome)),
      diffCell,
    );
    return tr;
  });
  document.getElementById('reform-rows').replaceChildren(...rows);
}

/**
 * 直近の update() の検証結果で、欄のすぐ下のエラー文と印を更新する。
 * candidateNames は新しく文を出してよい欄。そのうち、まだ入力中の（フォーカスがある）欄には出さない。
 * 別のウィンドウに切り替えたときや、押している間に欄へ戻ったときは、focusout の後もフォーカスが残っている。
 */
function renderFieldErrors(candidateNames = []) {
  const revealNames = [...candidateNames].filter((name) => form.elements[name] !== document.activeElement);
  shownErrorNames = namesShowingError(fieldErrors, shownErrorNames, revealNames);
  for (const el of form.querySelectorAll('[data-error-for]')) {
    const name = el.dataset.errorFor;
    const shown = shownErrorNames.has(name);
    el.textContent = shown ? fieldErrors.get(name) : '';
    el.hidden = !shown;
    if (shown) form.elements[name].setAttribute('aria-invalid', 'true');
    else form.elements[name].removeAttribute('aria-invalid');
  }
}

/** 欄の値を返し、計算に使った値として usedValues に残す */
function readAndRecord(name) {
  const value = fieldValue(name);
  usedValues.set(name, value);
  return value;
}

/**
 * ブラウザが復元した国保の料率が初期値と違えば、詳細設定を開く。usedValues を書き換える前に呼ぶ。
 * 直近の計算から変わった欄だけを見るので、利用者が閉じた後にほかの欄へ入力しても開かない
 * （国保の欄に入力している間は、もともと開いている）。
 * 初回はすべての欄を見るので、このファイルの実行より前に復元されていた場合も開く。
 */
function openKokuhoIfRestored() {
  if (changedKokuhoNames(fieldValue).some(changedSinceUpdate)) kokuhoDetailsEl.open = true;
}

/**
 * 国保の料率が初期値と違えば詳細設定を開き、初期値のままなら閉じる。
 * ページが丸ごと残っていた（bfcache）ときは、開閉も離れたときのままなので、読み込み直されたときとそろえるために使う。
 */
function syncKokuhoDetails() {
  const open = changedKokuhoNames(fieldValue).length > 0;
  if (kokuhoDetailsEl.open === open) return;
  kokuhoDetailsEl.open = open;
  // Firefox では、戻った直後に高さが変わると、少し後にページの先頭近くまで飛ぶことがある（2026-12 に Firefox 140 で確認）。
  // 今の位置を指定し直すと防げるが、同じ位置への指定だけでは効かないため、1px 動かしてから戻す。
  const { scrollX, scrollY } = window;
  window.scrollTo(scrollX, scrollY - 1);
  window.scrollTo(scrollX, scrollY);
}

function update() {
  openKokuhoIfRestored();
  syncExpenseUi(); // 復元された直後に別の欄へ入力されても単位が合うよう、切り替えのときだけでなく毎回合わせる
  const result = parseInputs(readAndRecord);
  const { error } = result;
  fieldErrors = result.errors;
  renderFieldErrors();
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
  update();
  renderFieldErrors(['expenseValue']);
}

function resetKokuho() {
  for (const r of KOKUHO_DEFAULT) {
    for (const { field } of KOKUHO_FIELDS) {
      form.elements[kokuhoFieldName(r.key, field)].value = String(r[field]);
    }
  }
  update();
}

/**
 * 欄を離れたら、その欄の間違いを出す。
 * マウスを押した時点で出すと、下にあるボタンなどの位置がずれてクリックが効かなくなるため、押している間は離すまで待つ。
 */
function setupRevealOnLeave() {
  let mousePressed = false;
  const pendingNames = new Set();
  const revealPending = () => {
    if (pendingNames.size === 0) return;
    renderFieldErrors(pendingNames);
    pendingNames.clear();
  };
  form.addEventListener('focusout', (event) => {
    pendingNames.add(event.target.name);
    if (!mousePressed) revealPending();
  });
  document.addEventListener('mousedown', () => {
    mousePressed = true;
  });
  // 右クリックのメニューやドラッグでは mouseup が届かないことがあるため、dragend とキー操作でも待つのをやめる
  for (const type of ['mouseup', 'dragend', 'keydown']) {
    document.addEventListener(type, () => {
      mousePressed = false;
      setTimeout(revealPending); // mouseup の直後に届く click より後に出す（ほかの2つも処理をそろえている）
    });
  }
}

/** 欄に今入っている値（初期値や、ブラウザが復元した値）に、結果とエラー文を合わせる */
function syncWithFields() {
  update();
  renderFieldErrors(fieldErrors.keys());
}

/**
 * ほかのページから戻ったとき、ブラウザは input も change も出さずに欄の値を復元する。
 * Chromium ではこのファイルの実行より後になるため、復元されていたら計算し直す。
 * 復元は遅くても pageshow までに済むが、pageshow は広告などの読み込みが終わるまで来ない。
 * 最初の描画より後に復元されることも多く、1回の確認では足りないので、読み込みが終わるまで描画のたびに確かめる。
 * ページが丸ごと残っていた（bfcache）ときは、詳細設定の開閉も合わせる。
 */
function setupSyncOnRestore() {
  const syncIfRestored = () => {
    if ([...usedValues.keys()].some(changedSinceUpdate)) syncWithFields();
  };
  const checkEachFrame = () => {
    syncIfRestored();
    if (document.readyState !== 'complete') requestAnimationFrame(checkEachFrame);
  };
  requestAnimationFrame(checkEachFrame);
  window.addEventListener('pageshow', (event) => {
    syncIfRestored();
    if (event.persisted) syncKokuhoDetails();
  });
}

form.addEventListener('input', (event) => {
  // 経費の入力方法の切替は、値を換算してから再計算する（change で処理）
  if (event.target.name !== 'expenseMode') update();
});
form.addEventListener('change', (event) => {
  if (event.target.name === 'expenseMode') onExpenseModeChange();
});

setupRevealOnLeave();
form.addEventListener('submit', (event) => event.preventDefault());
document.getElementById('kokuho-reset').addEventListener('click', resetKokuho);

syncWithFields();
setupSyncOnRestore();
