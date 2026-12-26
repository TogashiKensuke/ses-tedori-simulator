/**
 * 年度更新の確認の月なら、GitHub の Issue で知らせる（ANNUAL_UPDATE.md「知らせの仕組み」）。毎日の監視（monitor.yml）が動かす。
 * 使い方：node scripts/notify-annual-update.js --preview 2027-01   その月の Issue を表示する（GitHub には書き込まない）
 *         node scripts/notify-annual-update.js --create            今月の分を立てる（監視用。環境変数 GH_REPO・ASSIGNEE が要る）
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { SOURCES } from '../src/js/constants.js';
import { buildIssue, createIssueIfNeeded, yearMonthInJapan } from './lib/annual-update.js';

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8' });

try {
  const { values } = parseArgs({ options: { create: { type: 'boolean' }, preview: { type: 'string' } } });
  const { GH_REPO, ASSIGNEE } = process.env;
  const issueOptions = {
    guideMarkdown: readFileSync(new URL('../ANNUAL_UPDATE.md', import.meta.url), 'utf8'),
    sources: SOURCES,
    guideUrl: `https://github.com/${GH_REPO ?? 'OWNER/REPO'}/blob/main/ANNUAL_UPDATE.md`,
  };
  if (values.preview) {
    const issue = buildIssue(values.preview, issueOptions);
    console.log(issue ? `${issue.title}\n\n${issue.body}` : `${values.preview}: 確認の月ではありません`);
  } else if (values.create) {
    if (!GH_REPO || !ASSIGNEE) throw new Error('環境変数 GH_REPO と ASSIGNEE が要ります');
    createIssueIfNeeded(yearMonthInJapan(new Date()), issueOptions, { gh, assignee: ASSIGNEE, log: console.log });
  } else {
    throw new Error('--preview か --create を付けてください');
  }
} catch (error) {
  // gh の失敗では message が長い引数の写しになるので、gh が出した理由を優先する。::error:: は1行しか拾わないので改行を %0A にする
  const reason = (error.stderr || error.message).trim().replaceAll('\n', '%0A');
  console.error(`::error::年度更新の知らせに失敗しました（${reason}）`);
  process.exitCode = 1;
}
