/**
 * 画面（src/index.njk）とプライバシーポリシー（src/privacy.njk）のテンプレートを Eleventy で組み立てた HTML のテスト。_site には書き出さない。
 * ポリシーの説明と src/js のコードが合っているかも調べる。
 * 実行：npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import Eleventy from '@11ty/eleventy';
import configure from '../eleventy.config.js';
import * as constants from '../src/js/constants.js';
import { formatMan } from '../src/js/format.js';

/** url のページを組み立てて HTML を返す。constantOverrides で constants の一部を差し替えられる */
async function renderPage({ url = '/', constantOverrides = {} } = {}) {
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
  const page = pages.find((candidate) => candidate.url === url);
  assert.ok(page, `${url} のページがある`);
  return page.content;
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
  const section = reformSection(await renderPage({ constantOverrides: { SHAHO_CAP_NOTICE_SALARY: 9_100_000 } }));
  assert.ok(section.includes(capNotice(9_100_000)));
});

/** 比較表の説明（区画の最初の段落）だけを取り出す */
function reformDescription(section) {
  const description = section.match(/<p class="note">([^<]*)<\/p>/)?.[1];
  assert.ok(description, '比較表の説明がある');
  return description;
}

test('比較表の説明から、基礎控除の引上げは所得税だけに効き、表の差はすべて所得税の差だと分かり、下の注記とも食い違わない', async () => {
  const section = reformSection(await renderPage());
  const description = reformDescription(section);
  assert.match(description, /改正前（令和7年分）の控除の表と改正後（令和8・9年分）の控除の表/);
  assert.match(description, /基礎控除の引上げ（[^）]*）は、所得税だけに効きます。/);
  assert.match(description, /の特例は所得税と住民税の両方に効きますが、対象は年収[^。]*以下です。/);
  assert.match(description, /の手取りの差は、すべて基礎控除の引上げによる所得税（復興特別所得税などの付加税を含む）の差です。住民税と社会保険料は変わりません。$/);
  assert.match(section, /<li>個人住民税の基礎控除は[^<]*のまま据え置きです。[^<]*住民税には給与所得控除の最低保障額の特例（令和9・10年度分）だけが効きます。<\/li>/);
});

test('比較表の説明の金額は、控除の表と比較表の年収の範囲から出す', async () => {
  // 金額を直書きすると今の値では見分けられないため、別の値に差し替えて追従を確かめる
  const current = constants.DEDUCTION_TABLES;
  const kisoKojoShotokuzei = current.kisoKojoShotokuzei
    .with(0, { upTo: 5_010_000, amount: 1_110_000 })
    .with(2, { ...current.kisoKojoShotokuzei[2], amount: 630_000 });
  const kyuyoKojo = current.kyuyoKojo.with(0, { ...current.kyuyoKojo[0], upTo: 2_300_000, add: 750_000 });
  const description = reformDescription(
    reformSection(
      await renderPage({
        constantOverrides: {
          DEDUCTION_TABLES: { kisoKojoShotokuzei, kyuyoKojo },
          REFORM_COMPARISON: { ...constants.REFORM_COMPARISON, salaryMin: 4_000_000, salaryMax: 9_000_000 },
        },
      }),
    ),
  );
  assert.ok(description.includes('（本則63万円に特例加算。合計所得金額501万円以下で合計111万円）'));
  assert.ok(description.includes('最低保障額75万円の特例'));
  assert.ok(description.includes('対象は年収230万円以下です。'));
  assert.ok(description.includes('この表（年収400万円〜900万円）'));
});

test('所得税・住民税・社会保険料・国民健康保険料が、それぞれどの年度の値かを画面に出す', async () => {
  const html = await renderPage();
  const notes = [
    /<li>所得税は令和9年分（1〜12月）として/,
    /<li>住民税は[^<]*同じ年の所得（令和9年分）で計算します。給与所得控除（改正後）と県民税の税率・均等割は、公表されている令和10年度分の値です/,
    /市民税の税率・均等割と森林環境税は、令和8年度分からの変更が公表されていないため/,
    /<li>会社員の社会保険料と国民年金保険料は令和8年度の値で計算します/,
    /<li>国民健康保険料も[^<]*公表されている令和8年度の料率で計算します/,
  ];
  for (const note of notes) assert.match(html, note);
  // 免責文は、画面上部の要約とページ下部の両方に出る
  const basis =
    '所得税は令和9年分、住民税は令和10年度分の税制に基づく概算です（会社員の社会保険料と国民年金保険料は令和8年度、国民健康保険料は令和8年度の公表値を用いています）。';
  assert.equal(html.split(basis).length - 1, 2);
  assert.ok(html.includes('初期値は横浜市・令和8年度（被保険者1人）の値です'));
});

test('令和9年分からの付加税の内訳と、合計が変わらないことを画面に出す', async () => {
  const html = await renderPage();
  // 合計は計算に使う定数と比べ、定数だけを替えたときに古い説明が残らないようにする
  assert.ok(html.includes(`防衛特別所得税（1%）が始まりますが、復興特別所得税が2.1%から1.1%に下がるため、合わせた税率は${constants.FUKAZEI_RATE}%のまま変わりません。`));
  // 会社員とフリーの内訳の行
  assert.equal(html.split('所得税（復興特別所得税・防衛特別所得税込み）').length - 1, 2);
});

test('青色申告特別控除の前提と、計算より控除が大きくなる条件を画面に出す', async () => {
  // 金額を直書きすると今の値では見分けられないため、別の値に差し替えて追従を確かめる
  const html = await renderPage({ constantOverrides: { AOIRO_KOJO: 660_000, AOIRO_KOJO_MAX: 770_000 } });
  assert.ok(html.includes('青色申告特別控除66万円（複式簿記で記帳し、期限内に e-Tax で申告することが前提）'));
  assert.match(html, /<li>青色申告特別控除は、[^<]*「優良な電子帳簿の保存」か「デジタルシームレス保存」の要件を満たし、税務署に届け出ると、最高77万円になります。本ツールは66万円で計算するため、[^<]*少なめに、分岐点の月単価は実際より高めに出ます。<\/li>/);
  assert.ok(!html.includes('または優良な電子帳簿保存が前提'));
});

test('入力欄側の注記は、これまでどおり初期状態では隠しておく', async () => {
  assert.match(await renderPage(), /<p class="note" id="shaho-cap-note" hidden>/);
});

test('消費税の納税が入っていないことと、ずれる向きを、分岐点のすぐ下と計算の前提の両方に常に出す', async () => {
  const html = await renderPage();
  const direction = '消費税を納める場合、フリーの手取りは実際より多めに、分岐点の月単価は実際より低めに出ます。';
  // 属性なしの p に限り、hidden や、app.js が切り替えに使う id が付いていないことも確かめる
  const note = html.match(/<p class="summary__breakeven" id="breakeven">[^<]*<\/p>\s*<p class="note">([^<]*)<\/p>/)?.[1];
  assert.ok(note, '分岐点のすぐ下に、常に出る注記がある');
  assert.ok(note.startsWith('消費税の納税は計算に入れていません。'));
  assert.ok(note.includes(`インボイス発行事業者の登録や売上の規模などにより${direction}`));
  assert.ok(note.endsWith('表示された分岐点を上回る月単価でも、実際には会社員の手取りの方が多いことがあります。'));

  const assumption = html.match(/<li>(月単価は消費税込みの請求額として扱い、[^<]*)<\/li>/)?.[1];
  assert.ok(assumption, '計算の前提に消費税の項目がある');
  assert.ok(assumption.includes('消費税の納税（インボイス制度を含む）は考慮していません。'));
  assert.ok(assumption.endsWith(direction));
});

test('就業者負担軽減支援金が手取りに入っていないことと、金額が政府の案であることを、計算の前提に出す', async () => {
  const note = (await renderPage()).match(/<li>([^<]*就業者負担軽減支援金.*?)<\/li>/)?.[1];
  assert.ok(note, '計算の前提に支援金の項目がある');
  assert.ok(note.includes('手取りに入れていません。'));
  assert.match(note, /政府の案では、令和9年度分は、扶養する子どもがいない場合、最大で年2\.7万円です。[^<]*給与収入480万円（合計所得340万円）以上では0円になります。子どもがいる場合は、額も所得の上限も変わります。[^<]*正式な額は未定です（2027年1月2日確認。/);
  assert.match(note, /<a href="https:\/\/futankeigen-shienkin\.go\.jp\/[^"]*"/);
});

const ANALYTICS = 'アクセス解析（Google アナリティクス）';
const ADS = '広告（Google AdSense）';
const renderPolicy = () => renderPage({ url: '/privacy.html' });

/** ポリシーの、見出しが heading の節だけを取り出す */
function policySection(html, heading) {
  const section = html.split('<h2>').find((part) => part.startsWith(`${heading}</h2>`));
  assert.ok(section, `「${heading}」の節がある`);
  return section;
}

test('プライバシーポリシーへのリンクは、注記もフッターも、このサイト専用のページを指す', async () => {
  const html = await renderPage();
  const links = [...html.matchAll(/<a href="([^"]*)"[^>]*>プライバシーポリシー<\/a>/g)].map(([, href]) => href);
  assert.deepEqual(links, ['privacy.html', 'privacy.html']);
});

test('入力欄の下の注記から、広告とアクセス解析の両方が Cookie を使うと分かる', async () => {
  assert.match(
    await renderPage(),
    /<p class="note">このページでは、広告（Google AdSense）とアクセス解析（Google アナリティクス）を使っていて、どちらも Cookie を使います。/,
  );
});

test('ポリシーに、対象のサイト・集める情報・目的・止める方法を書いている', async () => {
  const html = await renderPolicy();
  assert.ok(policySection(html, 'このポリシーの対象').includes('https://ses-tedori.gatowostudio.com/'));
  for (const heading of [ANALYTICS, ADS]) {
    const section = policySection(html, heading);
    assert.ok(section.includes('Cookie'), `「${heading}」に Cookie の説明がある`);
    for (const label of ['集める情報', '目的', '止める方法']) {
      assert.ok(section.includes(`<li><strong>${label}</strong>：`), `「${heading}」に「${label}」がある`);
    }
  }
  assert.ok(policySection(html, ANALYTICS).includes('https://tools.google.com/dlpage/gaoptout'));
  assert.ok(policySection(html, ADS).includes('https://adssettings.google.com/'));
  assert.ok(policySection(html, 'サイトの配信（Netlify）'));
});

test('アクセス解析に送られる操作と、自動検出をオフにしていることを、ポリシーに書いている', async () => {
  const html = await renderPolicy();
  // 自動検出の設定は GA4 の管理画面にあり、ここでは2か所の説明がそろっていることだけを確かめる
  assert.match(policySection(html, '入力した値の扱い'), /最初に操作した欄の名前が送られます.*自動で見つけて集める機能がありますが、このサイトではオフに設定しています/s);
  assert.match(policySection(html, ANALYTICS), /<strong>自動検出<\/strong>：[^<]*機能は、オフに設定しています/);
});

test('テンプレートに書いた外部の読み込み先は、すべてポリシーに書いている', async () => {
  const headingByHost = {
    'pagead2.googlesyndication.com': ADS,
    'www.googletagmanager.com': ANALYTICS,
  };
  const html = await renderPage();
  const hosts = [...html.matchAll(/<(?:script|iframe|img|link)\b[^>]*?\b(?:src|href)="(?:https?:)?\/\/([^/"]+)/g)].map(([, host]) => host);
  assert.deepEqual([...new Set(hosts)].sort(), Object.keys(headingByHost).sort(), '読み込み先が変わったら、ポリシーとこの表を直す');
  const policy = await renderPolicy();
  for (const heading of Object.values(headingByHost)) assert.ok(policySection(policy, heading));
});

test('ポリシーのページでは、広告もアクセス解析も読み込まない', async () => {
  assert.doesNotMatch(await renderPolicy(), /<script\b/);
});

test('src/js に、入力値を送信・保存する処理が無い', () => {
  const dir = new URL('../src/js/', import.meta.url);
  for (const file of readdirSync(dir)) {
    assert.doesNotMatch(
      readFileSync(new URL(file, dir), 'utf8'),
      /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|cookie|cookieStore|location|history|gtag|dataLayer)\b/,
      `${file} に、送信か保存に使える機能がある。使うなら、src/privacy.njk の「入力した値の扱い」と合うか確かめる`,
    );
  }
});

test('入力欄は数値と選択だけで、氏名や連絡先を書ける欄が無い', async () => {
  const html = await renderPage();
  const types = [...html.matchAll(/<input\b[^>]*>/g)].map(([tag]) => tag.match(/\btype="([^"]*)"/)?.[1]);
  assert.deepEqual([...new Set(types)].sort(), ['number', 'radio']);
  assert.doesNotMatch(html, /<(?:textarea|select)\b|\bcontenteditable\b/);
});

test('数値の入力欄はどれも、すぐ下のエラー文と結び付いていて、エラー文は初期状態では隠れている', async () => {
  const html = await renderPage();
  // 欄から次の欄までの間に、その欄のエラー文がちょうど1つあること
  const parts = html.split(/(?=<input\b[^>]*\btype="number")/).slice(1);
  assert.equal(parts.length, 16, '4つの欄と、国保の4区分×3項目');
  for (const part of parts) {
    const input = part.match(/^<input\b[^>]*>/)[0];
    const name = input.match(/\bname="([^"]*)"/)[1];
    assert.ok(input.includes(`aria-describedby="${name}-error"`), name);
    const errors = part.match(/<p class="field__error"[^>]*>[^<]*<\/p>/g);
    assert.deepEqual(errors, [`<p class="field__error" id="${name}-error" data-error-for="${name}" hidden></p>`]);
  }
});

test('国保の詳細設定は、app.js が開閉に使う id が付き、国保の欄をすべて含み、初期状態では閉じている', async () => {
  const html = await renderPage();
  const details = html.match(/<details [^>]*id="kokuho-override"[^>]*>.*?<\/details>/s)?.[0];
  assert.ok(details, 'id="kokuho-override" の詳細設定がある');
  assert.doesNotMatch(details.match(/^<details [^>]*>/)[0], /\sopen\b/);
  assert.equal(details.match(/<input\b[^>]*\bname="kokuho-/g).length, 12, '4区分×3項目');
});

/** class に className を含む表の HTML を取り出す */
function tableHtml(html, className) {
  const table = html.match(new RegExp(`<table class="[^"]*\\b${className}\\b[^"]*"[^>]*>.*?</table>`, 's'))?.[0];
  assert.ok(table, `${className} の表がある`);
  return table;
}

const columnHeadings = (table) => [...table.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map(([, text]) => text);

test('国保の料率の表は、縦に積んだときに出す見出しが、どの行でも列の見出しと一致する', async () => {
  const table = tableHtml(await renderPage(), 'kokuho-table');
  const [, ...headings] = columnHeadings(table); // 先頭の「区分」は行の見出しの列
  const rows = table.match(/<tbody.*<\/tbody>/s)[0].match(/<tr\b.*?<\/tr>/gs);
  assert.equal(rows.length, constants.KOKUHO_DEFAULT.length);
  for (const row of rows) {
    assert.deepEqual([...row.matchAll(/<td\b[^>]*\bdata-label="([^"]*)"/g)].map(([, label]) => label), headings);
  }
});

// app.js が作る行の欄の順（test/app.test.js で確かめている）と対になる
test('改正前後の比較表の列は、年収・改正前・改正後・差の順に並ぶ', async () => {
  assert.deepEqual(columnHeadings(tableHtml(await renderPage(), 'reform-table')), [
    '年収',
    '改正前の手取り（年額／月額）',
    '改正後の手取り（年額／月額）',
    '差（年額／月額）',
  ]);
});

/** 表の要素の開始タグに付いているべき role */
function expectedRole(tag) {
  const name = tag.match(/^<(\w+)/)[1];
  if (name === 'th') return tag.includes('scope="col"') ? 'columnheader' : 'rowheader';
  return { table: 'table', thead: 'rowgroup', tbody: 'rowgroup', tr: 'row', td: 'cell' }[name];
}

test('狭い幅で縦に積む2つの表は、表として読み上げられるよう、どの要素にも役割を明示している', async () => {
  const html = await renderPage();
  for (const className of ['kokuho-table', 'reform-table']) {
    const tags = tableHtml(html, className).match(/<(?:table|thead|tbody|tr|th|td)\b[^>]*>/g);
    assert.match(tags[0], /\bstacked-table\b/, `${className} に、縦に積む class が付いている`);
    for (const tag of tags) assert.equal(tag.match(/\brole="([^"]*)"/)?.[1], expectedRole(tag), tag);
  }
});

test('画面に直接書いたスクリプトは、アクセス解析と広告の決まった形だけで、入力値を渡していない', async () => {
  const html = await renderPage();
  const inline = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>(.*?)<\/script>/gs)].map(([, code]) => code.trim().split(/\s*\n\s*/));
  assert.deepEqual(inline, [
    [
      'window.dataLayer = window.dataLayer || [];',
      'function gtag(){dataLayer.push(arguments);}',
      "gtag('js', new Date());",
      "gtag('config', 'G-S2F7Z8LW2P');",
    ],
    ['(adsbygoogle = window.adsbygoogle || []).push({});'],
  ], 'タグを変えたら、入力値を渡していないことと src/privacy.njk の説明を確かめて、ここも直す');
  assert.doesNotMatch(html, /<[^>]*\son[a-z]+=/, 'oninput などの属性にも処理を書かない');
});

test('フォームは、ブラウザの標準の機能では送信されない', async () => {
  const html = await renderPage();
  assert.doesNotMatch(html, /<form\b[^>]*\baction=/);
  // type が無いボタンは送信ボタンになる
  for (const [button] of html.matchAll(/<button\b[^>]*>/g)) assert.match(button, /\btype="button"/);
});
