/**
 * 画面のテンプレート（src/index.njk）を Eleventy で組み立てた HTML のテスト。_site には書き出さない。
 * 実行：npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Eleventy from '@11ty/eleventy';
import configure from '../eleventy.config.js';
import * as constants from '../src/js/constants.js';
import { formatMan } from '../src/js/format.js';

/** 画面を組み立てて HTML を返す。constantOverrides で constants の一部を差し替えられる */
async function renderPage(constantOverrides = {}) {
  const eleventy = new Eleventy('src', '_site', {
    quietMode: true,
    configPath: false, // 設定ファイルは下の configure で読む（あとから constants を差し替えるため）
    config: (eleventyConfig) => {
      configure(eleventyConfig);
      // addGlobalData は既存の値へのマージになり、読み取り専用の constants モジュールでは失敗するので直接入れ替える
      eleventyConfig.globalData.constants = { ...constants, ...constantOverrides };
    },
  });
  const pages = await eleventy.toJSON();
  return pages.find((page) => page.url === '/').content;
}

/** 税制改正の比較表の区画だけを取り出す */
function reformSection(html) {
  const section = html.match(/<section [^>]*aria-labelledby="reform-title">.*?<\/section>/s)?.[0];
  assert.ok(section, '税制改正の比較表の区画がある');
  return section;
}

const capNotice = (salary) => `<li>年収${formatMan(salary)}を超える行は、実際より手取りが低めに出る場合があります。</li>`;

test('税制改正の比較表に、手取りが低めに出る年収の注記を常に出す', async () => {
  const section = reformSection(await renderPage());
  // 属性なしの li と完全一致させ、app.js が切り替えに使う id などが付いていないことも確かめる
  assert.ok(section.includes(capNotice(constants.SHAHO_CAP_NOTICE_SALARY)));
  // 注記を囲む ul や区画ごと隠されていないこと
  assert.doesNotMatch(section, /\bhidden\b/);
});

test('比較表の注記の金額は SHAHO_CAP_NOTICE_SALARY から出す', async () => {
  // 金額を直書きすると今の値では見分けられないため、別の値に差し替えて追従を確かめる
  const section = reformSection(await renderPage({ SHAHO_CAP_NOTICE_SALARY: 9_100_000 }));
  assert.ok(section.includes(capNotice(9_100_000)));
});

test('所得税・住民税・社会保険料・国民健康保険料が、それぞれどの年度の値かを画面に出す', async () => {
  const html = await renderPage();
  const notes = [
    /<li>所得税は令和8年分（1〜12月）として/,
    /<li>住民税は[^<]*給与所得控除（改正後）と県民税の税率・均等割は、公表されている令和9年度分の値です/,
    /市民税の税率・均等割と森林環境税は、令和8年度分からの変更が公表されていないため/,
    /<li>会社員の社会保険料と国民年金保険料は令和8年度の値で計算します/,
    /<li>国民健康保険料も[^<]*公表されている令和8年度の料率で計算します/,
  ];
  for (const note of notes) assert.match(html, note);
  // 免責文は、画面上部の要約とページ下部の両方に出る
  const basis =
    '所得税は令和8年分、住民税は令和9年度分の税制に基づく概算です（会社員の社会保険料と国民年金保険料は令和8年度、国民健康保険料は令和8年度の公表値を用いています）。';
  assert.equal(html.split(basis).length - 1, 2);
  assert.ok(html.includes('初期値は横浜市・令和8年度（被保険者1人）の値です'));
});

test('入力欄側の注記は、これまでどおり初期状態では隠しておく', async () => {
  assert.match(await renderPage(), /<p class="note" id="shaho-cap-note" hidden>/);
});
