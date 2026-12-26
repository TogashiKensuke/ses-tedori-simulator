/**
 * 年度更新の確認の月に、見る項目を GitHub の Issue で知らせる。項目の一覧は ANNUAL_UPDATE.md が正本で、その月の節を Issue に載せる。
 * 監視のジョブが npm ci なしで動かすので、npm の依存を読み込まない。
 */

/** 確認する月（2026-12-26 オーナー決定） */
export const CHECK_MONTHS = [1, 4, 7];

/** 知らせの Issue のラベル。正常に戻ると自動で閉じる本番異常の auto-monitor とは分ける */
export const LABEL = 'annual-update';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 日本時間の年月（例：2027-01） */
export function yearMonthInJapan(date) {
  return new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(0, 7);
}

/** 「N月に見る項目」の節の本文。`SOURCES:key` は出典のリンクに置きかえる */
function renderSection(guideMarkdown, month, sources) {
  const [, section] = guideMarkdown.replaceAll('\r\n', '\n').split(`\n## ${month}月に見る項目\n`);
  if (!section) throw new Error(`ANNUAL_UPDATE.md に「## ${month}月に見る項目」の節がありません`);
  return section.split('\n## ')[0].trim().replace(/`SOURCES:([^`]*)`/g, (_, key) => {
    const source = sources.find((s) => s.key === key);
    if (!source) throw new Error(`ANNUAL_UPDATE.md の SOURCES:${key} が constants.js の SOURCES にありません`);
    return `[${source.label}](${source.url})`;
  });
}

const markerOf = (yearMonth) => `<!-- annual-update:${yearMonth} -->`;

/**
 * その年月（例：2027-01）の知らせの Issue。確認の月でなければ null。
 * - guideMarkdown：ANNUAL_UPDATE.md の全文
 * - guideUrl：Issue から ANNUAL_UPDATE.md を開くリンク
 * - sources：constants.js の SOURCES
 */
export function buildIssue(yearMonth, { guideMarkdown, guideUrl, sources }) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth)) throw new Error(`年月は 2027-01 の形で指定してください（${yearMonth}）`);
  const month = Number(yearMonth.slice(5));
  if (!CHECK_MONTHS.includes(month)) return null;
  const body = [
    `税率・保険料などの値を確かめる月です。公表された値から順に替えます。進め方は [ANNUAL_UPDATE.md](${guideUrl}) の「更新の手順」にあります。下の項目は作成したときの写しなので、最新の内容も同じ文書で確かめてください。`,
    '',
    renderSection(guideMarkdown, month, sources),
    '',
    'この Issue は自動では閉じません。確認と更新が終わったら閉じてください。同じ月の知らせは作り直しません。',
    '',
    markerOf(yearMonth),
  ].join('\n');
  return { title: `[年度更新] ${yearMonth.slice(0, 4)}年${month}月に確認する値`, body };
}

/**
 * 確認の月で、まだ知らせていなければ Issue を立てる。閉じた Issue も「知らせた」と数える。
 * gh は gh コマンドを引数の配列で呼び、標準出力を返す関数（失敗したら例外）。issueOptions は buildIssue に渡す。
 */
export function createIssueIfNeeded(yearMonth, issueOptions, { gh, assignee, log }) {
  const issue = buildIssue(yearMonth, issueOptions);
  if (!issue) {
    log(`${yearMonth}: 確認の月ではありません`);
    return;
  }
  // gh issue list --label は検索インデックスを使い、反映の遅れで取りこぼすことがあるので、一覧の API で取る
  const pages = JSON.parse(gh(['api', '--paginate', '--slurp', `repos/{owner}/{repo}/issues?state=all&labels=${LABEL}&per_page=100`]));
  const existing = pages.flat().find(({ body }) => body?.includes(markerOf(yearMonth)));
  if (existing) {
    log(`${yearMonth}: 知らせ済み #${existing.number}`);
    return;
  }
  gh(['label', 'create', LABEL, '--description', '年度更新の確認の知らせ', '--color', 'fbca04', '--force']);
  const url = gh(['issue', 'create', '--title', issue.title, '--body', issue.body, '--label', LABEL, '--assignee', assignee]);
  log(`${yearMonth}: 作成 ${url.trim()}`);
}
