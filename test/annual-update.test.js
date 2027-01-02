/**
 * 年度更新の知らせ（scripts/lib/annual-update.js）と、項目の一覧（ANNUAL_UPDATE.md）のテスト。gh は偽物で、GitHub には書き込まない。
 * 実行：npm test
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHECK_MONTHS, LABEL, buildIssue, createIssueIfNeeded, yearMonthInJapan } from '../scripts/lib/annual-update.js';
import { SOURCES } from '../src/js/constants.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const guide = read('ANNUAL_UPDATE.md');
const workflow = read('.github/workflows/monitor.yml');
/** constants.js の定数名（export しない年度の定数も含む） */
const constantNames = [...read('src/js/constants.js').matchAll(/^(?:export )?const (\w+) =/gm)].map(([, name]) => name);
const issueOptions = { guideMarkdown: guide, sources: SOURCES, guideUrl: 'https://example.com/ANNUAL_UPDATE.md' };
const DAY_MS = 24 * 60 * 60 * 1000;

/** Issue をためておく偽の GitHub。failOn に当たる命令は失敗する */
function fakeGitHub({ failOn } = {}) {
  const issues = [];
  const gh = (args) => {
    const command = args.slice(0, 2).join(' ');
    if (failOn && command.startsWith(failOn)) throw new Error(`${command} に失敗`);
    if (args[0] === 'api') {
      const query = new URL(args.at(-1), 'https://example.com/').searchParams;
      const found = issues.filter((i) => i.label === query.get('labels') && (query.get('state') === 'all' || i.state === 'open'));
      return JSON.stringify([[], found]); // --slurp はページごとの配列を返す
    }
    if (command === 'issue create') {
      const option = (name) => args[args.indexOf(name) + 1];
      issues.push({
        number: issues.length + 1,
        state: 'open',
        title: option('--title'),
        body: option('--body'),
        label: option('--label'),
        assignee: option('--assignee'),
      });
    }
    return '';
  };
  return { gh, issues };
}

/** 監視がその時刻に動いたときと同じ処理をする */
const runAt = (time, { gh }) =>
  createIssueIfNeeded(yearMonthInJapan(new Date(time)), issueOptions, { gh, assignee: 'owner', log: () => {} });

describe('知らせる月の判定', () => {
  test('年月は日本時間で決まる', () => {
    assert.equal(yearMonthInJapan(new Date('2026-12-31T14:59:59Z')), '2026-12');
    assert.equal(yearMonthInJapan(new Date('2026-12-31T15:00:00Z')), '2027-01');
    assert.equal(yearMonthInJapan(new Date('2027-01-31T14:59:59Z')), '2027-01');
    assert.equal(yearMonthInJapan(new Date('2027-01-31T15:00:00Z')), '2027-02');
  });

  test('1年間毎日動かすと、1月・4月・7月に1件ずつ立つ', () => {
    const github = fakeGitHub();
    // 監視の時刻（21:17 UTC ＝ 翌日 06:17 JST）で、日本時間の2027年1月1日から12月31日まで
    const first = Date.parse('2026-12-31T21:17:00Z');
    for (let day = 0; day < 365; day += 1) {
      runAt(first + day * DAY_MS, github);
    }
    assert.deepEqual(github.issues.map((i) => i.title), [
      '[年度更新] 2027年1月に確認する値',
      '[年度更新] 2027年4月に確認する値',
      '[年度更新] 2027年7月に確認する値',
    ]);
    assert.ok(github.issues.every((i) => i.assignee === 'owner' && i.label === LABEL));
  });

  test('月の途中や最終日に初めて動いても立つ', () => {
    for (const time of ['2027-04-15T21:17:00Z', '2027-04-29T21:17:00Z']) {
      const github = fakeGitHub();
      runAt(time, github);
      assert.equal(github.issues.length, 1);
    }
  });
});

describe('二重に立てない', () => {
  test('閉じた後も、同じ年月の分は立てない。翌年の同じ月の分は立てる', () => {
    const github = fakeGitHub();
    runAt('2027-01-01T00:00:00Z', github);
    github.issues[0].state = 'closed';
    runAt('2027-01-02T00:00:00Z', github);
    assert.equal(github.issues.length, 1);
    runAt('2028-01-01T00:00:00Z', github);
    assert.equal(github.issues.length, 2);
  });

  test('本文が空の Issue が混ざっていても動く', () => {
    const github = fakeGitHub();
    github.issues.push({ number: 1, state: 'open', body: null, label: LABEL });
    runAt('2027-01-01T00:00:00Z', github);
    assert.equal(github.issues.length, 2);
  });
});

describe('失敗したとき', () => {
  for (const failOn of ['api', 'label create', 'issue create']) {
    test(`gh ${failOn} の失敗を握りつぶさない`, () => {
      const github = fakeGitHub({ failOn });
      assert.throws(() => runAt('2027-01-01T00:00:00Z', github), /に失敗/);
      assert.equal(github.issues.length, 0);
    });
  }

  test('スクリプトの終了コードが1になる', () => {
    // GH_REPO と ASSIGNEE が無いので、gh を呼ぶ前に止まる
    const env = { ...process.env, GH_REPO: '', ASSIGNEE: '' };
    const script = fileURLToPath(new URL('../scripts/notify-annual-update.js', import.meta.url));
    const { status, stderr } = spawnSync(process.execPath, [script, '--create'], { env, encoding: 'utf8' });
    assert.equal(status, 1);
    assert.match(stderr, /^::error::.*GH_REPO/);
  });

  test('年月の形がおかしければ失敗する', () => {
    for (const yearMonth of ['2027-1', '2027-13', '']) assert.throws(() => buildIssue(yearMonth, issueOptions), /2027-01 の形/);
  });

  test('一覧に節や出典が無ければ失敗する', () => {
    assert.throws(() => buildIssue('2027-01', { ...issueOptions, guideMarkdown: '# 空' }), /1月に見る項目/);
    assert.throws(() => buildIssue('2027-01', { ...issueOptions, sources: [] }), /SOURCES にありません/);
  });
});

describe('一覧（ANNUAL_UPDATE.md）', () => {
  test('確認の月ごとに、その月の項目だけが載る', () => {
    const expected = { 1: 'INCOME_TAX_YEAR', 4: 'KOKUNEN_MONTHLY', 7: 'KOKUHO_DEFAULT' };
    assert.deepEqual(Object.keys(expected).map(Number), CHECK_MONTHS);
    for (const month of CHECK_MONTHS) {
      const { body } = buildIssue(`2027-0${month}`, issueOptions);
      const listed = Object.keys(expected).filter((m) => body.includes(`\`${expected[m]}\``)).map(Number);
      assert.deepEqual(listed, [month]);
      assert.doesNotMatch(body, /SOURCES:|^## /m); // 置きかえ漏れと、次の節の混入が無い
    }
  });

  // オーナーが決めた一度きりの予定。「分かっていること」の書き換えで消えないように見張る。比較表を外すときに、このテストも消す
  test('2028年1月の知らせに、改正前後の比較表を外す予定が載る', () => {
    assert.match(buildIssue('2028-01', issueOptions).body, /2028年1月に、改正前後の比較表[^\n]*を画面から外す/);
  });

  // オーナーが決めた予定。計算に入れるかを決め終えたら、このテストも消す
  test('就業者負担軽減支援金の確認が毎回の知らせに、計算に入れるかの再検討が4月の知らせに載る', () => {
    for (const month of CHECK_MONTHS) {
      assert.match(buildIssue(`2028-0${month}`, issueOptions).body, /就業者負担軽減支援金[^]*\(https:\/\/futankeigen-shienkin\.go\.jp\/\)/);
    }
    const april = buildIssue('2028-04', issueOptions).body;
    assert.match(april, /令和10年度分[^\n]*正式な額が決まったら、[^\n]*計算に入れるかをオーナーに聞く/);
    assert.match(april, /計算に使うのは、画面の所得税の年分の翌年度分/); // 支給の年度を取り違えないため
  });

  test('画面の出典は、どれも確認の月のどれかに載る', () => {
    const bodies = CHECK_MONTHS.map((month) => buildIssue(`2027-0${month}`, issueOptions).body).join('\n');
    for (const { label, url } of SOURCES) assert.ok(bodies.includes(`[${label}](${url})`), label);
  });

  test('出典の URL を一覧に書き写していない', () => {
    for (const { url } of SOURCES) assert.ok(!guide.includes(url), url);
  });

  test('一覧にある定数名は constants.js にある', () => {
    for (const [, name] of guide.matchAll(/`([A-Z][A-Z_]+)`/g)) assert.ok(constantNames.includes(name), name);
  });

  test('constants.js の定数は、どれも一覧で扱いが決まっている', () => {
    for (const name of constantNames) assert.ok(guide.includes(`\`${name}\``), name);
  });
});

describe('毎日の監視（monitor.yml）', () => {
  test('知らせを別のジョブで動かし、失敗を握りつぶさない', () => {
    const [monitorJob, annualUpdateJob] = workflow.split('\n  annual-update:\n');
    assert.ok(annualUpdateJob, 'annual-update ジョブがある');
    assert.ok(!monitorJob.includes('notify-annual-update'));
    assert.ok(annualUpdateJob.includes('run: node scripts/notify-annual-update.js --create'));
    assert.ok(!annualUpdateJob.includes('continue-on-error'));
  });

  test('本番異常の自動クローズは、知らせの Issue を対象にしない', () => {
    // 自動クローズは auto-monitor ラベルと monitor: の印で Issue を選ぶ
    assert.match(workflow, /gh issue list --state open --label auto-monitor /);
    assert.notEqual(LABEL, 'auto-monitor');
    for (const month of CHECK_MONTHS) assert.ok(!buildIssue(`2027-0${month}`, issueOptions).body.includes('<!-- monitor:'));
  });
});
