/**
 * 自動検査・本番のビルド・package.json で、Node.js の版がそろっているかのテスト。
 * 実行：npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const WORKFLOWS = '.github/workflows';
const urlOf = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(urlOf(path), 'utf8');

test('Node.js の版が、本番のビルド・自動検査・package.json でそろっている', () => {
  const production = read('netlify.toml').match(/^\s*NODE_VERSION = "(\d+)"/m)?.[1];
  assert.ok(production, 'netlify.toml から NODE_VERSION を読み取れない');

  for (const file of readdirSync(urlOf(WORKFLOWS))) {
    const workflow = read(`${WORKFLOWS}/${file}`);
    const setups = workflow.match(/uses: *actions\/setup-node@/g) ?? [];
    const versions = [...workflow.matchAll(/^\s*node-version: *["']?([^\s"'#]+)/gm)].map(([, version]) => version);
    assert.deepEqual(versions, setups.map(() => production), `${file} の node-version が無いか、netlify.toml と違う`);
  }

  assert.equal(JSON.parse(read('package.json')).engines?.node, `${production}.x`, 'package.json の engines が netlify.toml と違う');
});
