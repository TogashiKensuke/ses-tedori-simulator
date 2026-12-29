/** テスト用の入力値。test/ に置くと node --test がテストとして実行するため、別のフォルダに分けている */
import { KOKUHO_DEFAULT } from '../src/js/constants.js';
import { INPUT_DEFAULTS, KOKUHO_FIELDS, kokuhoFieldName } from '../src/js/inputs.js';

/** 画面の初期値どおりの、全部の欄の値（name → 文字列） */
export function defaultFieldValues() {
  const values = Object.fromEntries(Object.entries(INPUT_DEFAULTS).map(([k, v]) => [k, String(v)]));
  for (const r of KOKUHO_DEFAULT) {
    for (const { field } of KOKUHO_FIELDS) values[kokuhoFieldName(r.key, field)] = String(r[field]);
  }
  return values;
}
