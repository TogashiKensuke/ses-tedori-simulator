/**
 * 手取り計算（SPEC.md 4. 節）。DOM に触れない純粋関数だけを置く。
 * 金額はすべて円単位の整数で扱う。
 *
 * 命名：SPEC の税・保険用語はローマ字（shotokuzei, kokuho など）、入力や一般的な語は英語（salary, expense など）。
 *       kyuyoKojo は給与所得控除、kisoKojo は基礎控除。
 *
 * 控除の表（給与所得控除・所得税の基礎控除）は引数 deductions で差し替えられる（既定は DEDUCTION_TABLES）。
 * 住民税の税率・均等割は引数 juminzeiRates で差し替えられる（既定は JUMINZEI）。
 * テストで改正前の表と当時の税率を渡し、SPEC 7. 節の旧期待値と照合するために使う。
 */
import {
  DEDUCTION_TABLES,
  PRE_REFORM_DEDUCTIONS,
  REFORM_COMPARISON,
  KISO_KOJO_JUMINZEI,
  SHAHO_RATES,
  KAIGO_AGE,
  SHOTOKUZEI_TABLE,
  FUKAZEI_RATE,
  JUMINZEI,
  AOIRO_KOJO,
  KOKUNEN_MONTHLY,
  KOKUNEN_AGE,
  KOKUHO_KISO_KOJO,
  KOKUHO_DEFAULT,
  KOJIN_JIGYOZEI,
  BREAKEVEN_SEARCH,
  MONTHS_PER_YEAR,
  RATE_DECIMALS,
} from './constants.js';
import { toMonthly } from './format.js';

/**
 * 料率は 1/1000 % 単位（RATE_DECIMALS が 3 のとき）の整数に直してから掛ける（4.96% → 4960）。こうすると 4.96% などで浮動小数点の誤差が出ない。
 * その積は「円 × 1/1000 % ＝ 1/RATE_SCALE 円」単位になる（% を倍率に直す 100 との積）。
 */
const PCT_PRECISION = 10 ** RATE_DECIMALS;
const RATE_SCALE = PCT_PRECISION * 100;

/** amount × pct% を 1/RATE_SCALE 円単位の整数で返す（端数を残したまま合算したいとき用） */
function rateUnits(amount, pct) {
  return amount * Math.round(pct * PCT_PRECISION);
}

/** amount × pct% を円未満切り捨てで返す */
export function applyRate(amount, pct) {
  return Math.floor(rateUnits(amount, pct) / RATE_SCALE);
}

function floorTo(amount, unit) {
  return Math.floor(amount / unit) * unit;
}

/** 区分表（upTo 昇順）から value が当てはまる最初の行を返す */
function findBracket(table, value) {
  return table.find((row) => value <= row.upTo);
}

/** 年齢が { min, max }（両端を含む）の範囲内か */
function isAgeWithin(age, range) {
  return age >= range.min && age <= range.max;
}

/** 4.4 所得税（復興特別所得税・防衛特別所得税込み） */
export function calcShotokuzei(shotoku, shakaiHokenKojo, deductions = DEDUCTION_TABLES) {
  const kisoKojo = findBracket(deductions.kisoKojoShotokuzei, shotoku).amount;
  const kazeiShotoku = floorTo(Math.max(0, shotoku - shakaiHokenKojo - kisoKojo), 1_000); // 千円未満切り捨て
  const { rate, deduction } = findBracket(SHOTOKUZEI_TABLE, kazeiShotoku);
  const baseTax = Math.max(0, applyRate(kazeiShotoku, rate) - deduction);
  const tax = floorTo(baseTax + applyRate(baseTax, FUKAZEI_RATE), 100); // 百円未満切り捨て
  return { kisoKojo, kazeiShotoku, tax };
}

/** 4.5 住民税（横浜市） */
export function calcJuminzei(shotoku, shakaiHokenKojo, juminzeiRates = JUMINZEI) {
  const kazeiHyojun = floorTo(Math.max(0, shotoku - shakaiHokenKojo - KISO_KOJO_JUMINZEI), 1_000); // 千円未満切り捨て
  const shotokuwari = floorTo(applyRate(kazeiHyojun, juminzeiRates.shotokuwariRate), 100); // 百円未満切り捨て
  const { kintowari, shinrinKankyozei } = juminzeiRates;
  return {
    kazeiHyojun,
    shotokuwari,
    kintowari,
    shinrinKankyozei,
    total: shotokuwari + kintowari + shinrinKankyozei,
  };
}

/** 4.1 給与所得控除（kyuyoKojo）。所得税・住民税で共通 */
export function calcKyuyoKojo(salary, deductions = DEDUCTION_TABLES) {
  const { rate, add } = findBracket(deductions.kyuyoKojo, salary);
  return applyRate(salary, rate) + add;
}

/**
 * 会社員の手取り（4.11 会社員）。
 * @param {{ salary: number, age: number, deductions?: object, juminzeiRates?: object }} input salary は賞与込みの年収（円）
 */
export function calcEmployee({ salary, age, deductions = DEDUCTION_TABLES, juminzeiRates = JUMINZEI }) {
  const kyuyoKojo = calcKyuyoKojo(salary, deductions);
  const kyuyoShotoku = Math.max(0, salary - kyuyoKojo);

  // 項目ごとに円未満を切り捨ててから合計する（明細の各項目と合計が必ず一致するように）
  const isKaigoAge = isAgeWithin(age, KAIGO_AGE);
  const shaho = Object.fromEntries(
    SHAHO_RATES.map((r) => [r.key, r.kaigoOnly && !isKaigoAge ? 0 : applyRate(salary, r.rate)]),
  );
  shaho.total = Object.values(shaho).reduce((sum, amount) => sum + amount, 0);

  const shotokuzei = calcShotokuzei(kyuyoShotoku, shaho.total, deductions);
  const juminzei = calcJuminzei(kyuyoShotoku, shaho.total, juminzeiRates);
  const takeHome = salary - shaho.total - shotokuzei.tax - juminzei.total;

  return { salary, kyuyoKojo, kyuyoShotoku, shaho, shotokuzei, juminzei, takeHome };
}

/**
 * 4.8 国民健康保険料（被保険者1人）。
 * 区分ごとに min(所得割 ＋ 均等割, 限度額) を円未満の端数を残したまま出し、合計してから10円未満を切り捨てる
 * （SPEC 7. 節の分岐点の検算値はこの順序で一致する）。明細表示用の各区分の額は円未満切り捨て。
 * @param {Array} rates KOKUHO_DEFAULT と同じ形の区分配列（画面で上書きされたもの）
 */
export function calcKokuho(jigyoShotoku, age, rates = KOKUHO_DEFAULT) {
  const fukaHyojun = Math.max(0, jigyoShotoku - KOKUHO_KISO_KOJO);
  const isKaigoAge = isAgeWithin(age, KAIGO_AGE);
  let totalUnits = 0;
  const items = rates.map((r) => {
    const applies = !r.kaigoOnly || isKaigoAge;
    const uncappedUnits = applies ? rateUnits(fukaHyojun, r.rate) + r.perCapita * RATE_SCALE : 0;
    const capped = uncappedUnits > r.cap * RATE_SCALE;
    const amountUnits = capped ? r.cap * RATE_SCALE : uncappedUnits;
    totalUnits += amountUnits;
    return {
      key: r.key,
      label: r.label,
      uncapped: Math.floor(uncappedUnits / RATE_SCALE),
      amount: Math.floor(amountUnits / RATE_SCALE),
      capped,
    };
  });
  const total = floorTo(Math.floor(totalUnits / RATE_SCALE), 10); // 十円未満切り捨て
  return { fukaHyojun, items, total };
}

/** 4.9 個人事業税。課税標準は青色申告特別控除を引く前の所得 */
export function calcKojinJigyozei(shotokuBeforeAoiro) {
  const kazeiHyojun = Math.max(0, shotokuBeforeAoiro - KOJIN_JIGYOZEI.jigyonushiKojo);
  return { kazeiHyojun, tax: floorTo(applyRate(kazeiHyojun, KOJIN_JIGYOZEI.rate), 100) }; // 百円未満切り捨て
}

/**
 * 経費の年額。
 * @param {{ mode: 'rate' | 'yen', value: number }} expense rate は売上比（%）、yen は年額（円）
 */
export function calcExpense(sales, expense) {
  return expense.mode === 'rate' ? applyRate(sales, expense.value) : expense.value;
}

/**
 * フリー（個人事業主）の手取り（4.11 フリー）。
 * @param {{ monthlyPrice: number, expense: {mode: string, value: number}, age: number, kokuhoRates?: Array, deductions?: object, juminzeiRates?: object }} input
 *   monthlyPrice は税込の月額請求額（円）
 */
export function calcFreelance({
  monthlyPrice,
  expense,
  age,
  kokuhoRates = KOKUHO_DEFAULT,
  deductions = DEDUCTION_TABLES,
  juminzeiRates = JUMINZEI,
}) {
  const sales = monthlyPrice * MONTHS_PER_YEAR;
  const expenseAmount = calcExpense(sales, expense);
  const shotokuBeforeAoiro = sales - expenseAmount;
  // 青色申告特別控除は控除前の所得を上限とする（赤字のときは0）
  const aoiroKojo = Math.min(AOIRO_KOJO, Math.max(0, shotokuBeforeAoiro));
  const jigyoShotoku = Math.max(0, shotokuBeforeAoiro - aoiroKojo);

  const kokuho = calcKokuho(jigyoShotoku, age, kokuhoRates);
  const kokunen = isAgeWithin(age, KOKUNEN_AGE) ? KOKUNEN_MONTHLY * MONTHS_PER_YEAR : 0;
  const shakaiHokenKojo = kokuho.total + kokunen;

  const shotokuzei = calcShotokuzei(jigyoShotoku, shakaiHokenKojo, deductions);
  const juminzei = calcJuminzei(jigyoShotoku, shakaiHokenKojo, juminzeiRates);
  const jigyozei = calcKojinJigyozei(shotokuBeforeAoiro);

  const takeHome =
    sales - expenseAmount - kokuho.total - kokunen - shotokuzei.tax - juminzei.total - jigyozei.tax;

  return {
    monthlyPrice,
    sales,
    expenseAmount,
    aoiroKojo,
    jigyoShotoku,
    kokuho,
    kokunen,
    shotokuzei,
    juminzei,
    jigyozei,
    takeHome,
  };
}

/**
 * 分岐点（SPEC 4.11）：探索範囲内を BREAKEVEN_SEARCH.step 刻みに線形探索する。
 * 所得税の基礎控除が所得の区分で段階的に下がるため、手取りは月単価に対して単調に増えるとは限らない
 * （二分探索を使わないのはこのため）。そこで次の2つを返す（どちらも探索した刻みの単価で判定する）。
 * - monthlyPrice：フリーの手取り ≧ 目標手取り になる最小の単価（SPEC 4.11 の分岐点）
 * - alwaysAboveFrom：その単価以上なら探索範囲の上限まで常に目標以上になる最小の単価。
 *   monthlyPrice と同じなら途中で下回るところはない。上限でも下回るときは null
 * @returns {{ status: 'found' | 'belowMin', monthlyPrice: number, alwaysAboveFrom: number | null } | { status: 'notReached' }}
 *   belowMin は探索範囲の下限ですでに上回っている、notReached は上限まで一度も届かないことを示す。
 *   search で探索範囲（{ min, max, step }、円）を差し替えられる（テスト用。既定は BREAKEVEN_SEARCH）
 */
export function findBreakeven(
  targetTakeHome,
  {
    expense,
    age,
    kokuhoRates = KOKUHO_DEFAULT,
    deductions = DEDUCTION_TABLES,
    juminzeiRates = JUMINZEI,
    search = BREAKEVEN_SEARCH,
  },
) {
  const { min, max, step } = search;
  const reaches = (price) =>
    calcFreelance({ monthlyPrice: price, expense, age, kokuhoRates, deductions, juminzeiRates }).takeHome >= targetTakeHome;

  let firstReach = null;
  for (let price = min; price <= max && firstReach === null; price += step) {
    if (reaches(price)) firstReach = price;
  }
  if (firstReach === null) return { status: 'notReached' };

  // 上から下へ同じ刻みの単価をたどる（max が min から step の倍数でなくても、上の探索と同じ単価を見るように）
  const lastGridPrice = min + Math.floor((max - min) / step) * step;
  let alwaysAboveFrom = null;
  for (let price = lastGridPrice; price >= firstReach && reaches(price); price -= step) {
    alwaysAboveFrom = price;
  }
  return { status: firstReach === min ? 'belowMin' : 'found', monthlyPrice: firstReach, alwaysAboveFrom };
}

/**
 * 令和8年度税制改正の前後（改正前の表／本番の表）で会社員の手取りを年収レンジ別に比べる。
 * 手取りは calcEmployee（社会保険料・住民税を含む）の値。diff は 改正後 − 改正前（正なら増える）。
 */
export function calcReformComparison({ age }) {
  const { salaryMin, salaryMax, salaryStep } = REFORM_COMPARISON;
  const rows = [];
  for (let salary = salaryMin; salary <= salaryMax; salary += salaryStep) {
    const preTakeHome = calcEmployee({ salary, age, deductions: PRE_REFORM_DEDUCTIONS }).takeHome;
    const postTakeHome = calcEmployee({ salary, age }).takeHome;
    const diff = postTakeHome - preTakeHome;
    rows.push({ salary, preTakeHome, postTakeHome, diff, diffMonthly: toMonthly(diff) });
  }
  return rows;
}
