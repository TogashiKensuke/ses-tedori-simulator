/**
 * 計算（src/js/calc.js）のテスト。
 *
 * 1. 改正前の控除の表（PRE_REFORM_DEDUCTIONS）と令和8年度分の住民税の税率での検算：SPEC 7. 節末尾の「旧期待値」と1円単位で照合する。
 *    本番の控除の表と住民税の税率に依存しない、計算の手順と端数処理の確認。
 * 2. SPEC 7. 節の検算ケース：本番の控除の表（DEDUCTION_TABLES：令和8年度税制改正後）での値。
 * 実行：npm test
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcEmployee,
  calcFreelance,
  findBreakeven,
  calcKyuyoKojo,
  calcShotokuzei,
  calcJuminzei,
  calcKokuho,
  calcReformComparison,
} from '../src/js/calc.js';
import { KOKUHO_DEFAULT, DEDUCTION_TABLES, PRE_REFORM_DEDUCTIONS, REFORM_COMPARISON } from '../src/js/constants.js';
import { toMonthly } from '../src/js/format.js';

const EXPENSE_10_PERCENT = { mode: 'rate', value: 10 };

/** SPEC 7. 節の旧期待値を出したときの住民税（横浜市・令和8年度分）。年度更新でも変えない */
const JUMINZEI_R8 = { shotokuwariRate: 10.025, kintowari: 5_200, shinrinKankyozei: 1_000 };

/** calc の各関数に渡して、旧期待値を出したときの控除の表と住民税の税率で計算させるオプション */
const withOldExpectationRules = { deductions: PRE_REFORM_DEDUCTIONS, juminzeiRates: JUMINZEI_R8 };

function kokuhoAmounts(result) {
  return Object.fromEntries(result.kokuho.items.map((item) => [item.key, item.amount]));
}

function kokuhoItem(result, key) {
  return result.kokuho.items.find((item) => item.key === key);
}

describe('旧期待値の条件（改正前の控除の表・令和8年度分の住民税）での検算（SPEC 7. 節）', () => {
  test('会社員 年収500万円・39歳（ケース1・2共通）', () => {
    const e = calcEmployee({ salary: 5_000_000, age: 39, ...withOldExpectationRules });
    assert.equal(e.kyuyoKojo, 1_440_000);
    assert.equal(e.kyuyoShotoku, 3_560_000);
    assert.deepEqual(e.shaho, { kenpo: 248_000, kaigo: 0, kosodate: 5_750, kosei: 457_500, koyo: 25_000, total: 736_250 });
    assert.equal(e.shotokuzei.kisoKojo, 680_000);
    assert.equal(e.shotokuzei.kazeiShotoku, 2_143_000);
    assert.equal(e.shotokuzei.tax, 119_200);
    assert.equal(e.juminzei.shotokuwari, 239_800);
    assert.equal(e.juminzei.total, 246_000);
    assert.equal(e.takeHome, 3_898_550);
    assert.equal(toMonthly(e.takeHome), 324_879);
  });

  test('ケース1：フリー 単価60万円・経費率10%・39歳', () => {
    const f = calcFreelance({ monthlyPrice: 600_000, expense: EXPENSE_10_PERCENT, age: 39, ...withOldExpectationRules });
    assert.equal(f.sales, 7_200_000);
    assert.equal(f.expenseAmount, 720_000);
    assert.equal(f.jigyoShotoku, 5_830_000);
    assert.equal(f.kokuho.fukaHyojun, 5_400_000);
    assert.deepEqual(kokuhoAmounts(f), { iryo: 490_690, shien: 154_860, kodomo: 20_130, kaigo: 0 });
    assert.equal(f.kokuho.total, 665_680);
    assert.equal(f.kokunen, 215_040);
    assert.equal(f.shotokuzei.kisoKojo, 630_000);
    assert.equal(f.shotokuzei.tax, 445_400);
    assert.equal(f.juminzei.total, 459_200);
    assert.equal(f.jigyozei.tax, 179_000);
    assert.equal(f.takeHome, 4_515_680);
    assert.equal(toMonthly(f.takeHome), 376_307);
    assert.equal(f.takeHome - calcEmployee({ salary: 5_000_000, age: 39, ...withOldExpectationRules }).takeHome, 617_130);
  });

  test('ケース2：フリー 単価70万円・経費率10%・39歳', () => {
    const f = calcFreelance({ monthlyPrice: 700_000, expense: EXPENSE_10_PERCENT, age: 39, ...withOldExpectationRules });
    assert.equal(f.sales, 8_400_000);
    assert.equal(f.expenseAmount, 840_000);
    assert.equal(f.jigyoShotoku, 6_910_000);
    assert.equal(f.kokuho.fukaHyojun, 6_480_000);
    assert.deepEqual(kokuhoAmounts(f), { iryo: 580_654, shien: 183_156, kodomo: 23_802, kaigo: 0 });
    assert.equal(f.kokuho.total, 787_610);
    assert.equal(f.kokunen, 215_040);
    assert.equal(f.shotokuzei.kisoKojo, 580_000);
    assert.equal(f.shotokuzei.tax, 651_200);
    assert.equal(f.juminzei.total, 555_200);
    assert.equal(f.jigyozei.tax, 233_000);
    assert.equal(f.takeHome, 5_117_950);
    assert.equal(toMonthly(f.takeHome), 426_496);
    assert.equal(f.takeHome - calcEmployee({ salary: 5_000_000, age: 39, ...withOldExpectationRules }).takeHome, 1_219_400);
  });

  test('ケース3：会社員 年収500万円・45歳（介護保険あり）', () => {
    const e = calcEmployee({ salary: 5_000_000, age: 45, ...withOldExpectationRules });
    assert.equal(e.shaho.kaigo, 40_500);
    assert.equal(e.shaho.total, 776_750);
    assert.equal(e.shotokuzei.tax, 115_100);
    assert.equal(e.juminzei.total, 242_000);
    assert.equal(e.takeHome, 3_866_150);
    assert.equal(toMonthly(e.takeHome), 322_179);
  });

  test('ケース3：フリー 単価80万円・経費率10%・45歳（国保の上限あり）', () => {
    const f = calcFreelance({ monthlyPrice: 800_000, expense: EXPENSE_10_PERCENT, age: 45, ...withOldExpectationRules });
    assert.equal(f.sales, 9_600_000);
    assert.equal(f.expenseAmount, 960_000);
    assert.equal(f.jigyoShotoku, 7_990_000);
    assert.equal(f.kokuho.fukaHyojun, 7_560_000);
    assert.equal(kokuhoItem(f, 'iryo').uncapped, 670_618);
    assert.equal(kokuhoItem(f, 'kaigo').uncapped, 230_904);
    assert.deepEqual(kokuhoAmounts(f), { iryo: 670_000, shien: 211_452, kodomo: 27_474, kaigo: 170_000 });
    assert.equal(f.kokuho.total, 1_078_920);
    assert.equal(f.kokunen, 215_040);
    assert.equal(f.shotokuzei.kisoKojo, 580_000);
    assert.equal(f.shotokuzei.tax, 812_400);
    assert.equal(f.juminzei.total, 634_300);
    assert.equal(f.jigyozei.tax, 287_000);
    assert.equal(f.takeHome, 5_612_340);
    assert.equal(toMonthly(f.takeHome), 467_695);
    assert.equal(f.takeHome - calcEmployee({ salary: 5_000_000, age: 45, ...withOldExpectationRules }).takeHome, 1_746_190);
  });

  test('分岐点：会社員 年収500万円・39歳／経費率10%・39歳 → 月単価49.8万円', () => {
    // 49.7万円の 3,893,470円は、国保を区分の端数を残して合計してから10円未満を切り捨てた場合にだけ一致する
    const employee = calcEmployee({ salary: 5_000_000, age: 39, ...withOldExpectationRules });
    const opts = { expense: EXPENSE_10_PERCENT, age: 39, ...withOldExpectationRules };
    assert.equal(calcFreelance({ monthlyPrice: 497_000, ...opts }).takeHome, 3_893_470);
    assert.equal(calcFreelance({ monthlyPrice: 498_000, ...opts }).takeHome, 3_900_460);
    assert.deepEqual(findBreakeven(employee.takeHome, opts), {
      status: 'found',
      monthlyPrice: 498_000,
      alwaysAboveFrom: 498_000,
    });
  });

  test('分岐点の探索にも、渡した住民税の税率を使う', () => {
    // 本番の税率では手取りが数百円多く、49.7万円で届いてしまう目標額にする
    const opts = { expense: EXPENSE_10_PERCENT, age: 39, ...withOldExpectationRules };
    assert.equal(findBreakeven(3_893_470 + 1, opts).monthlyPrice, 498_000);
  });

});

describe('SPEC 7. 節の検算ケース（令和8年度税制改正後の控除の表）', () => {
  test('会社員 年収500万円・39歳／45歳', () => {
    const e39 = calcEmployee({ salary: 5_000_000, age: 39 });
    assert.equal(e39.shotokuzei.kisoKojo, 1_040_000);
    assert.equal(e39.shotokuzei.kazeiShotoku, 1_783_000);
    assert.equal(e39.shotokuzei.tax, 91_000);
    assert.equal(e39.juminzei.shotokuwari, 239_700);
    assert.equal(e39.juminzei.total, 245_900);
    assert.equal(e39.takeHome, 3_926_850);
    assert.equal(toMonthly(e39.takeHome), 327_238);

    const e45 = calcEmployee({ salary: 5_000_000, age: 45 });
    assert.equal(e45.shaho.total, 776_750);
    assert.equal(e45.shotokuzei.tax, 88_900);
    assert.equal(e45.juminzei.total, 241_900);
    assert.equal(e45.takeHome, 3_892_450);
    assert.equal(toMonthly(e45.takeHome), 324_371);
  });

  test('フリー 単価60／70／80万円・経費率10%', () => {
    const at = (monthlyPrice, age) => calcFreelance({ monthlyPrice, expense: EXPENSE_10_PERCENT, age });
    const e39 = calcEmployee({ salary: 5_000_000, age: 39 }).takeHome;
    const e45 = calcEmployee({ salary: 5_000_000, age: 45 }).takeHome;
    const f60 = at(600_000, 39);
    assert.equal(f60.shotokuzei.kisoKojo, 670_000);
    assert.equal(f60.shotokuzei.tax, 437_200);
    assert.equal(f60.juminzei.total, 458_900);
    assert.equal(f60.takeHome, 4_524_180);
    assert.equal(toMonthly(f60.takeHome), 377_015);
    assert.equal(f60.takeHome - e39, 597_330);
    const f70 = at(700_000, 39);
    assert.equal(f70.shotokuzei.kisoKojo, 620_000);
    assert.equal(f70.shotokuzei.tax, 643_100);
    assert.equal(f70.juminzei.total, 554_800);
    assert.equal(f70.takeHome, 5_126_450);
    assert.equal(toMonthly(f70.takeHome), 427_204);
    assert.equal(f70.takeHome - e39, 1_199_600);
    const f80 = at(800_000, 45);
    assert.equal(f80.shotokuzei.tax, 804_200);
    assert.equal(f80.juminzei.total, 633_900);
    assert.equal(f80.takeHome, 5_620_940);
    assert.equal(toMonthly(f80.takeHome), 468_412);
    assert.equal(f80.takeHome - e45, 1_728_490);
  });

  test('分岐点：会社員 年収500万円・39歳／経費率10%・39歳 → 月単価49.7万円', () => {
    const employee = calcEmployee({ salary: 5_000_000, age: 39 });
    const opts = { expense: EXPENSE_10_PERCENT, age: 39 };
    assert.equal(calcFreelance({ monthlyPrice: 496_000, ...opts }).takeHome, 3_923_390);
    assert.equal(calcFreelance({ monthlyPrice: 497_000, ...opts }).takeHome, 3_930_470);
    assert.deepEqual(findBreakeven(employee.takeHome, opts), {
      status: 'found',
      monthlyPrice: 497_000,
      alwaysAboveFrom: 497_000,
    });
  });
});

describe('区分の境界・特殊な入力', () => {
  test('分岐点：探索範囲外の扱い', () => {
    const opts = { expense: EXPENSE_10_PERCENT, age: 39 };
    assert.deepEqual(findBreakeven(0, opts), { status: 'belowMin', monthlyPrice: 100_000, alwaysAboveFrom: 100_000 });
    assert.deepEqual(findBreakeven(1e10, opts), { status: 'notReached' });
  });

  test('経費を年額（円）で入れても売上比と同じ結果になる', () => {
    const byRate = calcFreelance({ monthlyPrice: 700_000, expense: EXPENSE_10_PERCENT, age: 39 });
    const byYen = calcFreelance({ monthlyPrice: 700_000, expense: { mode: 'yen', value: 840_000 }, age: 39 });
    assert.equal(byYen.takeHome, byRate.takeHome);
  });

  test('経費が売上を上回っても青色申告特別控除で所得がマイナスにならない', () => {
    const f = calcFreelance({ monthlyPrice: 100_000, expense: { mode: 'yen', value: 2_000_000 }, age: 30 });
    assert.equal(f.aoiroKojo, 0);
    assert.equal(f.jigyoShotoku, 0);
    assert.equal(f.shotokuzei.tax, 0);
    assert.equal(f.jigyozei.tax, 0);
  });

  test('国民年金は60歳以上で0、介護分は40〜64歳のみ', () => {
    const opts = { monthlyPrice: 700_000, expense: EXPENSE_10_PERCENT };
    assert.equal(calcFreelance({ ...opts, age: 60 }).kokunen, 0);
    assert.equal(calcFreelance({ ...opts, age: 59 }).kokunen, 215_040);
    const kaigoOf = (age) => kokuhoItem(calcFreelance({ ...opts, age }), 'kaigo').amount;
    assert.equal(kaigoOf(39), 0);
    assert.ok(kaigoOf(40) > 0);
    assert.ok(kaigoOf(64) > 0);
  });

  test('会社員の介護保険は40〜64歳のみ', () => {
    const kaigoOf = (age) => calcEmployee({ salary: 5_000_000, age }).shaho.kaigo;
    assert.equal(kaigoOf(39), 0);
    assert.equal(kaigoOf(40), 40_500);
    assert.equal(kaigoOf(64), 40_500);
    assert.equal(kaigoOf(65), 0);
  });

  test('給与所得控除の区分の境界（令和8年度改正後。所得税・住民税で共通）', () => {
    assert.equal(calcKyuyoKojo(1_000_000), 740_000);
    assert.equal(calcKyuyoKojo(2_200_000), 740_000);
    assert.equal(calcKyuyoKojo(2_200_001), 740_000); // 2,200,001 × 30% ＋ 80,000 ＝ 740,000.3
    assert.equal(calcKyuyoKojo(3_600_000), 1_160_000);
    assert.equal(calcKyuyoKojo(6_600_000), 1_760_000);
    assert.equal(calcKyuyoKojo(8_500_000), 1_950_000);
    assert.equal(calcKyuyoKojo(20_000_000), 1_950_000);
  });

  test('給与収入220万円以下では、住民税も改正後の給与所得控除で計算する', () => {
    const e = calcEmployee({ salary: 2_000_000, age: 30 });
    assert.equal(e.kyuyoKojo, 740_000);
    assert.equal(e.shaho.total, 294_500);
    // 住民税の課税標準：給与所得 1,260,000 − 社保 294,500 − 430,000 ＝ 535,500 → 535,000
    assert.equal(e.juminzei.kazeiHyojun, 535_000);
  });

  test('住民税（令和10年度分）：課税標準300万円で所得割 300,500円、均等割 5,200円、森林環境税 1,000円', () => {
    // 3,000,000 × 10.018% ＝ 300,540 → 百円未満切り捨て
    assert.deepEqual(calcJuminzei(3_430_000, 0), {
      kazeiHyojun: 3_000_000,
      shotokuwari: 300_500,
      kintowari: 5_200,
      shinrinKankyozei: 1_000,
      total: 306_700,
    });
  });

  test('所得税の基礎控除の区分の境界（令和8年度改正後）', () => {
    const kisoOf = (shotoku) => calcShotokuzei(shotoku, 0).kisoKojo;
    assert.equal(kisoOf(0), 1_040_000);
    assert.equal(kisoOf(4_890_000), 1_040_000);
    assert.equal(kisoOf(4_890_001), 670_000);
    assert.equal(kisoOf(6_550_000), 670_000);
    assert.equal(kisoOf(6_550_001), 620_000);
    assert.equal(kisoOf(23_500_000), 620_000);
    assert.equal(kisoOf(23_500_001), 480_000);
    assert.equal(kisoOf(25_000_001), 0);
  });

  test('所得税の速算表の境界（課税所得 1,949,000円 / 1,950,000円）', () => {
    // 基礎控除 1,040,000円の区分で、課税所得がちょうど境界になる所得を使う
    assert.equal(calcShotokuzei(1_949_000 + 1_040_000, 0).kazeiShotoku, 1_949_000);
    assert.equal(calcShotokuzei(1_949_000 + 1_040_000, 0).tax, 99_400); // 97,450 × 1.021 ＝ 99,496.4
    assert.equal(calcShotokuzei(1_950_000 + 1_040_000, 0).tax, 99_500); // 97,500 × 1.021 ＝ 99,547.5
  });

  test('国保料率を上書きすると、その料率で計算する', () => {
    const rates = KOKUHO_DEFAULT.map((r) => ({ ...r, rate: 10, perCapita: 10_000, cap: 1_000_000 }));
    const k = calcKokuho(1_430_000, 39, rates);
    assert.equal(k.fukaHyojun, 1_000_000);
    assert.deepEqual(
      k.items.map((i) => i.amount),
      [110_000, 110_000, 110_000, 0],
    );
    assert.equal(k.total, 330_000);
  });

  // 低所得時の国保軽減・住民税非課税は SPEC の範囲外で反映しない。この値は SPEC の式どおりであることの確認
  test('経費率100%なら所得0で、手取りは国保の均等割・国民年金・住民税の均等割等の分だけマイナス', () => {
    const f = calcFreelance({ monthlyPrice: 700_000, expense: { mode: 'rate', value: 100 }, age: 39 });
    assert.equal(f.jigyoShotoku, 0);
    assert.equal(f.kokuho.total, 56_020);
    assert.equal(f.takeHome, -(56_020 + 215_040 + 6_200));
  });

  test('分岐点：手取りが月単価に対して単調でない場合、初めて上回る単価と、常に上回る単価を返す', () => {
    // 事業所得が 489万円を超える 51.3万円で、所得税の基礎控除が 104万円 → 67万円に下がり手取りが減る
    const opts = { expense: EXPENSE_10_PERCENT, age: 30 };
    const at = (price) => calcFreelance({ monthlyPrice: price, ...opts }).takeHome;
    assert.ok(at(513_000) < at(512_000));
    const target = calcEmployee({ salary: 5_090_000, age: 30 }).takeHome;
    assert.ok(at(513_000) < target && at(514_000) >= target);
    assert.deepEqual(findBreakeven(target, opts), { status: 'found', monthlyPrice: 507_000, alwaysAboveFrom: 514_000 });
  });

  test('分岐点：探索範囲の上限が刻みで割り切れなくても、上下の探索で同じ単価を見る', () => {
    // 上限 300,500円は刻み 1,000円の格子に乗らない。上からの探索は 300,000円から始まる
    const opts = { expense: EXPENSE_10_PERCENT, age: 39, search: { min: 100_000, max: 300_500, step: 1_000 } };
    const target = calcFreelance({ monthlyPrice: 250_000, ...opts }).takeHome;
    assert.deepEqual(findBreakeven(target, opts), { status: 'found', monthlyPrice: 250_000, alwaysAboveFrom: 250_000 });
  });
});

describe('課税最低限178万円の境界（給与収入のみ・他の所得なし・所得税のみ。住民税と社会保険料は含まない）', () => {
  const incomeTaxOnly = (salary) => {
    const shotoku = salary - calcKyuyoKojo(salary);
    return calcShotokuzei(shotoku, 0);
  };

  test('給与収入178万円：課税所得0・所得税0', () => {
    const r = incomeTaxOnly(1_780_000);
    assert.equal(r.kisoKojo, 1_040_000);
    assert.equal(r.kazeiShotoku, 0);
    assert.equal(r.tax, 0);
  });

  test('178万円を超えると課税が始まる（課税所得は千円単位、所得税は百円単位で切り捨てるため額は段階的）', () => {
    assert.equal(incomeTaxOnly(1_780_999).kazeiShotoku, 0);
    assert.equal(incomeTaxOnly(1_781_000).kazeiShotoku, 1_000);
    assert.equal(incomeTaxOnly(1_781_000).tax, 0);
    assert.equal(incomeTaxOnly(1_782_000).kazeiShotoku, 2_000);
    assert.equal(incomeTaxOnly(1_782_000).tax, 100);
  });

  test('改正前の表では課税最低限が低い（給与収入178万円でも課税される）', () => {
    const r = calcShotokuzei(1_780_000 - calcKyuyoKojo(1_780_000, PRE_REFORM_DEDUCTIONS), 0, PRE_REFORM_DEDUCTIONS);
    assert.ok(r.tax > 0);
  });
});

describe('改正前後の手取り差分（calcReformComparison）', () => {
  const rows = calcReformComparison({ age: 39 });

  test('年収300万〜1,000万円を100万円刻みで8行', () => {
    assert.deepEqual(
      rows.map((r) => r.salary),
      [3, 4, 5, 6, 7, 8, 9, 10].map((n) => n * 1_000_000),
    );
  });

  test('改正前は改正前の表、改正後は本番の表の calcEmployee と一致し、差は 改正後−改正前', () => {
    for (const row of rows) {
      const pre = calcEmployee({ salary: row.salary, age: 39, deductions: PRE_REFORM_DEDUCTIONS });
      const post = calcEmployee({ salary: row.salary, age: 39 });
      assert.equal(row.preTakeHome, pre.takeHome);
      assert.equal(row.postTakeHome, post.takeHome);
      assert.equal(row.diff, post.takeHome - pre.takeHome);
      assert.equal(row.diffMonthly, toMonthly(row.diff));
    }
  });

  test('給与所得控除と住民税は全行で変わらず、手取りの差はすべて所得税の差（比較表の説明文の根拠）', () => {
    for (const { salary, diff } of rows) {
      const pre = calcEmployee({ salary, age: 39, deductions: PRE_REFORM_DEDUCTIONS });
      const post = calcEmployee({ salary, age: 39 });
      assert.equal(post.kyuyoKojo, pre.kyuyoKojo);
      assert.equal(post.juminzei.total, pre.juminzei.total);
      assert.equal(diff, pre.shotokuzei.tax - post.shotokuzei.tax);
    }
  });

  test('年収500万円・39歳：改正前は 3,898,650円（控除の表だけを改正前にし、住民税の税率は本番と同じにする）', () => {
    // SPEC 7. 節の旧期待値 3,898,550円（住民税 10.025%）より、住民税が100円少ない
    assert.equal(rows.find((r) => r.salary === 5_000_000).preTakeHome, 3_898_650);
  });

  test('差は全行で正。500万・600万円は基礎控除の特例加算で大きく、それ以外は約8,200円（基礎控除の本則+4万円×税率20%×1.021）', () => {
    assert.ok(rows.every((r) => r.diff > 0));
    assert.equal(rows.find((r) => r.salary === 10_000_000).diff, 8_200);
    assert.equal(rows.find((r) => r.salary === 5_000_000).diff, 28_200);
    assert.ok(rows.find((r) => r.salary === 6_000_000).diff > rows.find((r) => r.salary === 5_000_000).diff);
  });

  test('年収500万円・39歳：改正後の手取りと差を固定（改正前 3,898,650円との差が正）', () => {
    const r = rows.find((x) => x.salary === 5_000_000);
    assert.equal(r.postTakeHome - r.preTakeHome, r.diff);
    assert.ok(r.diff > 0);
    assert.equal(r.postTakeHome, calcEmployee({ salary: 5_000_000, age: 39, deductions: DEDUCTION_TABLES }).takeHome);
  });

  test('本番の計算は変わらない（改正後の手取りは既定の控除の表と一致）', () => {
    assert.equal(rows[0].postTakeHome, calcEmployee({ salary: REFORM_COMPARISON.salaryMin, age: 39, deductions: DEDUCTION_TABLES }).takeHome);
  });
});
