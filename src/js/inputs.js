/**
 * 入力欄の範囲・初期値と、フォームの値（文字列）から計算用の入力を組み立てる処理。
 * DOM に触れないので、テストからもテンプレート（eleventy.config.js 経由）からも使える。
 * 入力欄の min / max / step / value 属性とエラー文もここの値から出している。
 */
import {
  KOKUHO_DEFAULT,
  MONTHS_PER_YEAR,
  BREAKEVEN_SEARCH,
  RATE_DECIMALS,
  KOKUNEN_AGE,
  KAIGO_AGE,
} from './constants.js';
import { YEN_PER_MAN, formatNumber } from './format.js';

/**
 * 入力欄の範囲。decimals は小数第何位まで受け付けるか（入力欄の step もここから出す）。
 * - 月単価の上限は分岐点の探索範囲の上限に合わせる（それより高い単価では分岐点の表示と矛盾するため）
 * - 年齢は国民年金（20歳〜）から介護保険の第2号被保険者（〜64歳）まで
 *   （65歳以上は介護保険料の徴収方法が変わり、本ツールの計算の前提から外れるため入力させない）
 * - 国保の2つは複数の欄で使うため label を持たない（欄の名前は区分と KOKUHO_FIELDS から組み立てる）
 */
export const INPUT_LIMITS = {
  monthlyPrice: { label: 'SES 月単価', min: 0.1, max: BREAKEVEN_SEARCH.max / YEN_PER_MAN, decimals: 1, unit: '万円' },
  salary: { label: '会社員年収', min: 100, max: 5_000, decimals: 0, unit: '万円' },
  age: { label: '年齢', min: KOKUNEN_AGE.min, max: KAIGO_AGE.max, decimals: 0, unit: '歳' },
  kokuhoRate: { min: 0, max: 100, decimals: RATE_DECIMALS, unit: '%' },
  kokuhoYen: { min: 0, max: 100_000_000, decimals: 0, unit: '円' },
};

/** 経費の入力方法ごとの表示と範囲（範囲の書き方は INPUT_LIMITS と同じ） */
export const EXPENSE_MODES = {
  rate: {
    label: '経費（売上比）',
    choiceLabel: '売上比（%）',
    hint: '売上（月単価×12か月）に対する割合',
    min: 0,
    max: 100,
    decimals: 1,
    unit: '%',
  },
  yen: {
    label: '経費（年額）',
    choiceLabel: '年額（円）',
    hint: '1年間の経費の合計額',
    min: 0,
    max: 1_000_000_000,
    decimals: 0,
    unit: '円',
  },
};

export const DEFAULT_EXPENSE_MODE = 'rate';

/** 画面の初期値（サンプル値。実在の個人の数値ではない） */
export const INPUT_DEFAULTS = {
  monthlyPrice: 70,
  expenseMode: DEFAULT_EXPENSE_MODE,
  expenseValue: 10,
  salary: 500,
  age: 39,
};

/** 国保料率の上書き欄で、区分ごとに持つ入力項目 */
export const KOKUHO_FIELDS = [
  { field: 'rate', label: '所得割率', limits: INPUT_LIMITS.kokuhoRate },
  { field: 'perCapita', label: '均等割', limits: INPUT_LIMITS.kokuhoYen },
  { field: 'cap', label: '賦課限度額', limits: INPUT_LIMITS.kokuhoYen },
];

/** 国保料率の上書き欄の name 属性（例：kokuho-iryo-rate） */
export function kokuhoFieldName(key, field) {
  return `kokuho-${key}-${field}`;
}

/** 入力欄の step 属性（decimals: 1 → 0.1） */
export function stepOf(limits) {
  return 10 ** -limits.decimals;
}

/** 範囲の文言（例：「0.1〜300万円」） */
function rangeText({ min, max, unit }) {
  return `${formatNumber(min)}〜${formatNumber(max)}${unit}`;
}

/** 年齢の範囲の文言。単位を持たない年齢の定数（KAIGO_AGE など）用（例：「40〜64歳」） */
export function ageRangeText(range) {
  return rangeText({ ...range, unit: '歳' });
}

/** エラー文（例：「年齢は 20〜64歳の整数で入力してください。」） */
function limitError(label, limits) {
  const precision = limits.decimals === 0 ? '整数' : `小数第${limits.decimals}位までの数値`;
  return `${label}は ${rangeText(limits)}の${precision}で入力してください。`;
}

/** 想定外の値は初期値の入力方法として扱う */
export function resolveExpenseMode(value) {
  return Object.hasOwn(EXPENSE_MODES, value) ? value : DEFAULT_EXPENSE_MODE;
}

/** フォームの文字列を数値にする。空欄・数値でない値は NaN */
export function parseNumber(raw) {
  const trimmed = String(raw ?? '').trim();
  return trimmed === '' ? NaN : Number(trimmed);
}

/** 小数第 decimals 位までに収まっているか（浮動小数点の誤差は許す） */
function hasAtMostDecimals(value, decimals) {
  const scaled = value * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

function isValid(value, limits) {
  return (
    Number.isFinite(value) && value >= limits.min && value <= limits.max && hasAtMostDecimals(value, limits.decimals)
  );
}

/**
 * 検証を通った値を decimals 桁に丸める。hasAtMostDecimals は浮動小数点の誤差を許すため、
 * 「39.9999999」のような値が通る。丸めておかないと年齢の判定や円単位の計算がずれる。
 */
function roundTo(value, decimals) {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

/** 万円 → 円（浮動小数点の誤差を円単位に丸める） */
function manToYen(man) {
  return Math.round(man * YEN_PER_MAN);
}

/** 検証する欄の一覧（画面の並び順）。name は入力欄の name 属性、label はエラー文に出す欄の名前 */
function fieldsToCheck(expenseMode) {
  const { monthlyPrice, salary, age } = INPUT_LIMITS;
  const expense = EXPENSE_MODES[expenseMode];
  return [
    { name: 'monthlyPrice', label: monthlyPrice.label, limits: monthlyPrice },
    { name: 'expenseValue', label: expense.label, limits: expense },
    { name: 'salary', label: salary.label, limits: salary },
    { name: 'age', label: age.label, limits: age },
    ...KOKUHO_DEFAULT.flatMap((r) =>
      KOKUHO_FIELDS.map(({ field, label, limits }) => ({
        name: kokuhoFieldName(r.key, field),
        label: `国保の${r.label}の${label}`,
        limits,
      })),
    ),
  ];
}

/**
 * フォームの値から計算用の入力を組み立てる。
 * @param {(name: string) => string} get name 属性から入力欄の文字列を返す関数
 * @returns {{ input: object, errors: Map<string, string> } | { error: string, errors: Map<string, string> }}
 *   errors は間違いのある欄の name → エラー文（画面の並び順）。error はその先頭の文
 */
export function parseInputs(get) {
  const expenseMode = resolveExpenseMode(get('expenseMode'));
  const values = {};
  const errors = new Map();
  for (const { name, label, limits } of fieldsToCheck(expenseMode)) {
    const value = parseNumber(get(name));
    if (isValid(value, limits)) values[name] = roundTo(value, limits.decimals);
    else errors.set(name, limitError(label, limits));
  }
  if (errors.size > 0) return { error: [...errors.values()][0], errors };

  return {
    errors,
    input: {
      monthlyPrice: manToYen(values.monthlyPrice),
      salary: manToYen(values.salary),
      age: values.age,
      expense: { mode: expenseMode, value: values.expenseValue },
      kokuhoRates: KOKUHO_DEFAULT.map((r) => ({
        ...r,
        ...Object.fromEntries(KOKUHO_FIELDS.map(({ field }) => [field, values[kokuhoFieldName(r.key, field)]])),
      })),
    },
  };
}

/**
 * 初期値と違う値が入っている国保の欄の name。空欄や範囲外の値も、違う値として扱う。
 * @param {(name: string) => string} get name 属性から入力欄の文字列を返す関数
 */
export function changedKokuhoNames(get) {
  return KOKUHO_DEFAULT.flatMap((r) =>
    KOKUHO_FIELDS.filter(({ field }) => parseNumber(get(kokuhoFieldName(r.key, field))) !== r[field]).map(
      ({ field }) => kokuhoFieldName(r.key, field),
    ),
  );
}

/**
 * 欄のすぐ下にエラー文を出す欄の name。
 * 打っている途中の欄には新しく出さないため、新しく出すのは revealNames（離れた欄など）だけにする。
 * 一度出した欄（shownNames）は、正しい値になるまで出し続ける。
 */
export function namesShowingError(errors, shownNames, revealNames) {
  return new Set([...shownNames, ...revealNames].filter((name) => errors.has(name)));
}

/**
 * 経費の入力方法を切り替えたとき、値を新しい単位に換算する（売上比は EXPENSE_MODES.rate の桁数に四捨五入）。
 * 丸めるため、円→%→円と往復すると元の額に戻らないことがある。
 * @returns {number | null} 換算後の値。月単価が不正で売上が出せないときは null
 */
export function convertExpenseValue(value, toMode, monthlyPriceMan) {
  const sales = manToYen(monthlyPriceMan) * MONTHS_PER_YEAR;
  if (!Number.isFinite(value) || !Number.isFinite(sales) || sales <= 0) return null;
  if (toMode === 'yen') return Math.round((sales * value) / 100);
  const scale = 10 ** EXPENSE_MODES.rate.decimals;
  return Math.round(((value / sales) * 100) * scale) / scale;
}
