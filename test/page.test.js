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

test('入力欄側の注記は、これまでどおり初期状態では隠しておく', async () => {
  assert.match(await renderPage(), /<p class="note" id="shaho-cap-note" hidden>/);
});
