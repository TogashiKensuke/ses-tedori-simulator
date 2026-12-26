/**
 * シェアしたときに出る画像と説明（OGP）のテスト。公開するものと同じファイル一式を、一時フォルダーに書き出して調べる。
 * 実行：npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Eleventy from '@11ty/eleventy';
import configure from '../eleventy.config.js';

const SITE_URL = 'https://ses-tedori.gatowostudio.com/';
const PNG_SIGNATURE = '89504e470d0a1a0a';

let outputDir;
let html;

before(async () => {
  outputDir = mkdtempSync(join(tmpdir(), 'ses-tedori-ogp-'));
  // 設定は configure を渡して読む（configPath: false は、設定ファイルを二重に読ませないため）
  await new Eleventy('src', outputDir, { quietMode: true, configPath: false, config: configure }).write();
  html = readFileSync(join(outputDir, 'index.html'), 'utf8');
});

after(() => rmSync(outputDir, { recursive: true, force: true }));

/** meta の content を返す。同じ指定が2つあると、どちらが使われるかは貼った先しだいになるため、1つだけであることも確かめる */
function metaContent(key) {
  const found = [...html.matchAll(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`, 'g'))];
  assert.equal(found.length, 1, `${key} の指定が1つだけある`);
  return found[0][1];
}

test('題名と説明文は、ページの title と description に一致する', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title, 'title がある');
  assert.equal(metaContent('og:title'), title);
  assert.ok(metaContent('description'), 'description が空でない');
  assert.equal(metaContent('og:description'), metaContent('description'));
});

test('種類・URL・X 用のカードの指定がある', () => {
  assert.equal(metaContent('og:type'), 'website');
  assert.equal(metaContent('og:url'), SITE_URL);
  assert.equal(metaContent('twitter:card'), 'summary_large_image');
});

test('画像の説明文は、画像の元に書いた文と一致する', () => {
  const source = readFileSync(new URL('../scripts/ogp-image.html', import.meta.url), 'utf8');
  const [question, siteName, notice] = ['question', 'site-name', 'notice'].map((name) => {
    const text = source.match(new RegExp(`class="${name}">(.+?)</(?:h1|p|small)>`))?.[1].replaceAll('<br>', '');
    assert.ok(text, `画像の元から ${name} の文を読み取れる`);
    return text;
  });
  assert.equal(metaContent('og:image:alt'), `${question} ${siteName}。${notice}`);
});

test('画像は公開先にあり、大きさが 1200×630 で、指定とも一致する', () => {
  const imageUrl = metaContent('og:image');
  assert.ok(imageUrl.startsWith(SITE_URL), `公開先の絶対 URL になっている：${imageUrl}`);

  const png = readFileSync(join(outputDir, imageUrl.slice(SITE_URL.length)));
  assert.equal(png.toString('hex', 0, 8), PNG_SIGNATURE, 'PNG である');
  // 幅と高さは、PNG の先頭の IHDR チャンクの16バイト目から4バイトずつ
  const size = { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
  assert.deepEqual(size, { width: 1200, height: 630 });
  assert.equal(metaContent('og:image:width'), String(size.width));
  assert.equal(metaContent('og:image:height'), String(size.height));
});
