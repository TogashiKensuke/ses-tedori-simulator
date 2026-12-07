/**
 * 比較結果の文（src/js/messages.js）のテスト。
 * 実行：npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffText, breakevenText } from '../src/js/messages.js';

test('差額の文', () => {
  assert.equal(diffText(3_926_750, 5_126_050), 'フリーの方が手取りは年 1,199,300円 多くなります（月あたり約 99,942円）。');
  assert.equal(diffText(5_000_000, 4_000_000), '会社員の方が手取りは年 1,000,000円 多くなります（月あたり約 83,333円）。');
  assert.equal(diffText(1, 1), '手取りは同額です。');
});

test('分岐点の文：途中で下回らない場合は「以上で」', () => {
  assert.equal(
    breakevenText({ status: 'found', monthlyPrice: 497_000, alwaysAboveFrom: 497_000 }),
    '月単価 49.7万円以上でフリーの手取りが会社員を上回ります。',
  );
  assert.equal(
    breakevenText({ status: 'belowMin', monthlyPrice: 100_000, alwaysAboveFrom: 100_000 }),
    '月単価 10万円の時点で、すでにフリーの手取りが会社員を上回ります。',
  );
  assert.equal(breakevenText({ status: 'notReached' }), '月単価 300万円でも、フリーの手取りは会社員に届きません。');
});

test('分岐点の文：途中で下回る場合は、常に上回る単価も示す', () => {
  const found = breakevenText({ status: 'found', monthlyPrice: 507_000, alwaysAboveFrom: 514_000 });
  assert.match(found, /^月単価 50\.7万円でフリーの手取りが初めて会社員を上回ります。/);
  assert.match(found, /月単価 51\.4万円以上では常に上回ります。$/);

  const belowMin = breakevenText({ status: 'belowMin', monthlyPrice: 100_000, alwaysAboveFrom: 514_000 });
  assert.match(belowMin, /^月単価 10万円の時点で、すでに.*51\.4万円以上では常に上回ります。$/);

  const noUpper = breakevenText({ status: 'found', monthlyPrice: 507_000, alwaysAboveFrom: null });
  assert.match(noUpper, /月単価 300万円でも下回ります。$/);

  const belowMinNoUpper = breakevenText({ status: 'belowMin', monthlyPrice: 100_000, alwaysAboveFrom: null });
  assert.match(belowMinNoUpper, /^月単価 10万円の時点で、すでに.*月単価 300万円でも下回ります。$/);
});
