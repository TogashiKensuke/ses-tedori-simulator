/** 金額の表示用の整形 */
import { MONTHS_PER_YEAR } from './constants.js';

export const YEN_PER_MAN = 10_000;

const numberFormatter = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 3 });
const manFormatter = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });

/** 1234567 → "1,234,567"（小数は第3位まで） */
export function formatNumber(value) {
  return numberFormatter.format(value);
}

/** 1234567 → "1,234,567円" */
export function formatYen(yen) {
  return `${formatNumber(yen)}円`;
}

/** 498000 → "49.8万円" */
export function formatMan(yen) {
  return `${manFormatter.format(yen / YEN_PER_MAN)}万円`;
}

/** 年額から月額（円、四捨五入）を出す */
export function toMonthly(annualYen) {
  return Math.round(annualYen / MONTHS_PER_YEAR);
}
