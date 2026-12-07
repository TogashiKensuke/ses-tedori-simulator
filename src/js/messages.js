/**
 * 比較結果の文（差額・分岐点）。DOM に触れないので、テストから直接呼べる。
 */
import { BREAKEVEN_SEARCH } from './constants.js';
import { formatYen, formatMan, toMonthly } from './format.js';

/** 差額の文 */
export function diffText(employeeTakeHome, freelanceTakeHome) {
  const diff = freelanceTakeHome - employeeTakeHome;
  if (diff === 0) return '手取りは同額です。';
  const winner = diff > 0 ? 'フリー' : '会社員';
  const abs = Math.abs(diff);
  return `${winner}の方が手取りは年 ${formatYen(abs)} 多くなります（月あたり約 ${formatYen(toMonthly(abs))}）。`;
}

/**
 * 分岐点より高い単価で一時的に下回る場合に添える文（calc.js の findBreakeven を参照）。
 * alwaysAboveFrom が null なのは、探索範囲の上限の単価でも下回る場合。
 */
function dipNote(alwaysAboveFrom) {
  const tail =
    alwaysAboveFrom === null
      ? `月単価 ${formatMan(BREAKEVEN_SEARCH.max)}でも下回ります。`
      : `月単価 ${formatMan(alwaysAboveFrom)}以上では常に上回ります。`;
  return `ただし、所得に応じて控除が段階的に減るため、それより高い単価で一時的に下回るところがあり、${tail}`;
}

/** 分岐点の文。result は findBreakeven の戻り値 */
export function breakevenText(result) {
  if (result.status === 'notReached') {
    return `月単価 ${formatMan(BREAKEVEN_SEARCH.max)}でも、フリーの手取りは会社員に届きません。`;
  }
  const hasDip = result.alwaysAboveFrom !== result.monthlyPrice;
  if (result.status === 'belowMin') {
    const head = `月単価 ${formatMan(BREAKEVEN_SEARCH.min)}の時点で、すでにフリーの手取りが会社員を上回ります。`;
    return hasDip ? head + dipNote(result.alwaysAboveFrom) : head;
  }
  const price = formatMan(result.monthlyPrice);
  return hasDip
    ? `月単価 ${price}でフリーの手取りが初めて会社員を上回ります。${dipNote(result.alwaysAboveFrom)}`
    : `月単価 ${price}以上でフリーの手取りが会社員を上回ります。`;
}
