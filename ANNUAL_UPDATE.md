# ANNUAL_UPDATE.md — 年度更新の手順

税率・保険料などの値を、いつ、どこを見て更新するかの一覧と手順。1月・4月・7月になると、その月の項目が GitHub の Issue で届く（「知らせの仕組み」）。

- 値の名前は `src/js/constants.js` の定数名。計算の仕様は SPEC.md 4. 節。
- 「いまの値の出典」の `SOURCES:…` は、`constants.js` の `SOURCES`（画面の出典リンク）の `key`。食い違わないよう、この文書には URL を書き写さない。
- 「新しい値を探すページ」は、年度が変わっても URL が変わらない入口。出典のページは前の年度のままのことが多いので、こちらから探す。

## 更新の決まり（2026-12-26 オーナー決定）

1. 確認の月（1月・4月・7月）に、GitHub の Issue で知らせる。
2. 公表された値から順に替える。全部そろうのを待たない。
3. 替えている間は新旧の年度が混ざるので、項目ごとに、どの年度の値かを画面に出す。
4. 値は人が公表元を見て替える。数字を自動で取りに行く仕組みは作らない。

<!-- 「N月に見る項目」の節は、scripts/lib/annual-update.js が Issue に載せる。見出しの形を変えるとテストが失敗する -->

## 1月に見る項目

対象：所得税。同じ表を使う住民税の給与所得控除と、個人事業税も一緒に見る。

| 更新する値 | いまの値の出典 | 新しい値を探すページ | 公表と適用の時期 |
|---|---|---|---|
| `DEDUCTION_TABLES`（基礎控除・給与所得控除） | `SOURCES:kisoKojo`、`SOURCES:kyuyoKojo` | [財務省「税制改正の概要」](https://www.mof.go.jp/tax_policy/tax_reform/outline/index.html)、いまの値の出典と同じページ（法令の改正に合わせて更新される） | 前年12月に税制改正の大綱。その年の1〜12月の所得に適用 |
| `DEDUCTION_TABLES` の `kyuyoKojo`（住民税の給与所得控除） | `SOURCES:juminzeiKaisei`、`SOURCES:juminzeiTokurei` | [横浜市「個人住民税に関する税制改正について」](https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/zeikin/y-shizei/kojin-shiminzei-kenminzei/kaisei/index.html) | 所得税と同じ大綱。翌年度分の住民税に適用 |
| `SHOTOKUZEI_TABLE`、`FUKAZEI_RATE`、`AOIRO_KOJO`、`AOIRO_KOJO_MAX`（所得税の税率・付加税・青色申告特別控除） | `SOURCES:shotokuzei`、`SOURCES:fukazei`、`SOURCES:aoiroKojo` | [財務省「税制改正の概要」](https://www.mof.go.jp/tax_policy/tax_reform/outline/index.html)、税率はいまの値の出典と同じページ | 同じ大綱。適用の年は改正ごとに違う |
| `KOJIN_JIGYOZEI`（個人事業税） | — | [財務省「税制改正の概要」](https://www.mof.go.jp/tax_policy/tax_reform/outline/index.html)の地方税の部分 | 改正があれば同じ大綱に載る |
| `INCOME_TAX_YEAR`、`RESIDENT_TAX_YEAR`、`YEAR_BASIS_NOTES`（画面の年度） | — | — | 上の値を新しい年分にするときに、一緒に替える |

- 1月の時点では、その年の改正は法律になっていない（令和8年度の改正法は2026年3月31日に成立・公布）。前の年までに成立した改正だけを反映し、新しい大綱の分は4月に見直す。
- 本ツールは住民税を「同じ年の所得にかかる翌年度分」で計算する。所得税を令和9年分にしたら、住民税は令和10年度分になる。
- `RESIDENT_TAX_YEAR` は、給与所得控除だけでなく、住民税の税率・均等割（`JUMINZEI`）の年度にも使っている。替える前に、`JUMINZEI` の値がその年度分でも変わらないことを確かめる。変更の公表が無ければ同じ値とみなしてよい（画面にもそう書く）。変更があるのに新しい値が決まっていなければ、先に税率・均等割の年度を別の定数に分け、前の年度のまま表示する。

2028年1月にする作業（2027-01-01 オーナー決定。外し終えるまで、この段落を消さない）：

- **2028年1月に、改正前後の比較表（「令和8年度税制改正の前後比較」）を画面から外す**。
  - 消すもの：`constants.js` の `REFORM_COMPARISON`、`calc.js` の `calcReformComparison`、`app.js` の `renderReformRows` とその呼び出し、`index.njk` の区画、専用のスタイルとテスト。
  - `PRE_REFORM_DEDUCTIONS` は SPEC.md 7. 節の旧期待値のテストで使うので、テストの側へ移して残す。
  - 画面で国税の数値の確認日を出しているのは、比較表の注記（`REFORM_COMPARISON` の `confirmedOn`）だけ。確認日は別の定数に移し、出典の近くに出し続ける。
  - 文書とコメントも直す：この文書の、この段落、「更新の手順」4（確認日の場所）と5、「定期には確かめない定数」の比較表の行。SPEC.md 8. 節の比較表の記述（国保の表の記述は残す）。`index.njk` の国保の表のコメント。

令和10年分について分かっていること（2027-01-01 確認。更新したら書き換える）：

- 所得税の基礎控除は、特例の加算が令和9年分で終わる。令和10年分からは、合計所得132万円以下が99万円、それを超え2,350万円以下が62万円。住民税の基礎控除は43万円のまま。
- 給与所得控除の最低保障額74万円は、所得税は令和9年分まで、住民税は令和10年度分まで。その次の年分・年度分から69万円になる。
- `YEAR_BASIS_NOTES` の「令和9年分から防衛特別所得税が始まる」という説明は、令和10年分に替えるときに外す。
- 横浜みどり税（均等割の900円）は令和10年度まで。`RESIDENT_TAX_YEAR` を令和11年度分にする前に、続くかどうかを確かめる。

## 4月に見る項目

対象：社会保険、雇用保険、国民年金。1月に法律になっていなかった税制改正も見直す。

| 更新する値 | いまの値の出典 | 新しい値を探すページ | 公表と適用の時期 |
|---|---|---|---|
| `SHAHO_RATES` の `kenpo`・`kaigo`（健康保険・介護保険） | `SOURCES:kenpo` | [協会けんぽ「都道府県毎の保険料率」](https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/rate_prefectures/index.html) | 1月末に協会けんぽの運営委員会、その後に公表。3月分（4月納付分）から適用 |
| `SHAHO_RATES` の `kosodate`（子ども・子育て支援金） | `SOURCES:kenpo` | 健康保険と同じ | 健康保険と同じ。4月分（5月納付分）から適用。年額は12か月分で計算している |
| `SHAHO_RATES` の `koyo`（雇用保険） | `SOURCES:koyo` | [厚生労働省「雇用保険料率について」](https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000108634.html) | 4月1日から翌年3月31日まで適用 |
| `SHAHO_RATES` の `kosei`（厚生年金）、`SHAHO_CAP_NOTICE_SALARY`（上限の注記の年収） | — | [厚生労働省「標準報酬月額の上限の段階的引上げ」](https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000147284_00024.html) | 料率は18.3%で固定。上限は法律で決まり、9月に変わる |
| `KOKUNEN_MONTHLY`（国民年金） | `SOURCES:kokunen` | いまの値の出典と同じページ（毎年4月に更新される） | 1月に、4月からの年度と、その次の年度の額を公表。4月分から適用 |
| 1月の Issue で見た税の値（`DEDUCTION_TABLES`、`SHOTOKUZEI_TABLE`、`FUKAZEI_RATE`、`AOIRO_KOJO`、`AOIRO_KOJO_MAX`、`KOJIN_JIGYOZEI`） | — | [財務省「税制改正の概要」](https://www.mof.go.jp/tax_policy/tax_reform/outline/index.html) | 改正法は3月末に成立し、その年の1月にさかのぼって適用されることがある |
| `SHAHO_YEAR`（社会保険料・国民年金保険料の画面の年度）、`YEAR_BASIS_NOTES` | — | — | 上の値を替えるときに、一緒に替える |

- 社会保険料を替えるときに新しくする年度は `SHAHO_YEAR`。国民健康保険料の `KOKUHO_YEAR` は、7月まで前の年度のままにする。
- `SHAHO_YEAR` は健康保険・雇用保険・国民年金などで共用している。一部だけ先に替えるときは、先に定数を分ける。

令和9年度について分かっていること（2026-12-26 確認。税制改正は 2027-01-01 確認。更新したら書き換える）：

- [令和9年度税制改正の大綱](https://www.mof.go.jp/tax_policy/tax_reform/outline/fy2027/20261225taikou.pdf)（2026-12-25 閣議決定）には、1月に見た税の値を変えるものは見当たらない。改正法が成立したら、そのとおりかを確かめる。
- 国民年金の月額は [18,290円](https://www.nenkin.go.jp/service/kokunen/hokenryo/zenno.html)と公表済み。
- 厚生年金の標準報酬月額の上限は、2027年9月に65万円から68万円になる。上限の注記の年収は「上限×12」なので、いつ替えるかを4月に決める。

## 7月に見る項目

対象：住民税、横浜市の国民健康保険。

| 更新する値 | いまの値の出典 | 新しい値を探すページ | 公表と適用の時期 |
|---|---|---|---|
| `JUMINZEI`（所得割・均等割・森林環境税）、`KISO_KOJO_JUMINZEI`（基礎控除） | `SOURCES:juminzei`、`SOURCES:kenminzei` | 市民税・森林環境税は[横浜市「特別徴収税額通知書裏面の計算方法等について」](https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/zeikin/y-shizei/kojin-shiminzei-kenminzei/tokubetsuchoshu-keisan/index.html)、県民税はいまの値の出典と同じページ | 5月に横浜市が公表（令和8年度分は5月20日更新）。6月からの納付に適用。令和10年度分まで反映済みなので、2027年7月は照合だけ（下記） |
| `KOKUHO_DEFAULT`、`KOKUHO_KISO_KOJO`（国民健康保険） | `SOURCES:kokuho` | [横浜市「保険料」](https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/kokuho/hokenryo/) | 5月下旬に告示（令和8年度は5月25日）。4月からの1年分に適用 |
| `KOKUHO_YEAR`（国民健康保険料の画面の年度）、`YEAR_BASIS_NOTES` | — | — | 上の値を替えるときに、一緒に替える |

- 住民税の画面の年度は `RESIDENT_TAX_YEAR`。1月に替えるので、7月は値と合っているかだけを見る。1月に税率・均等割の年度を別の定数に分けた場合は、その定数を7月に替える。

2027年7月について分かっていること（住民税は 2027-01-01 確認、ほかは 2026-12-26 確認。更新したら書き換える）：

- 住民税の画面は、すでに令和10年度分（所得割は市民税8%と県民税2.018%で10.018%、均等割は5,200円）。このうち市民税と森林環境税は、変更の公表が無いため令和8年度分と同じ値にしている。
- 2027年7月に出ているのは横浜市の令和9年度分のページなので、市民税と森林環境税をそれと照合し、`SOURCES:juminzei` をそのページにする。画面の年度は令和10年度分のまま戻さない。`YEAR_BASIS_NOTES` の市民税の文と確認日、SPEC.md 4.5 の「未公開」の注記も直す。
- 神奈川県の上乗せ（水源環境保全税。所得割0.018%、均等割300円）は令和13年度まで、横浜みどり税（均等割の900円）は令和10年度まで。

## 更新の手順

1. 届いた Issue の「新しい値を探すページ」を開き、新しい年度の値が出ているかを確かめる。
2. 出ている値だけを `constants.js` に入れる。出ていない値は前の年度のまま残して Issue に書き、Issue を開いたままにして、公表されたら替える。
3. 画面の年度（`INCOME_TAX_YEAR`・`RESIDENT_TAX_YEAR`・`SHAHO_YEAR`・`KOKUHO_YEAR`・`YEAR_BASIS_NOTES`）を、替えた項目だけ新しい年度にする。`YEAR_BASIS_NOTES` は、直接書いた年号・税率・確認日も直す。1つの定数が、替えた項目と替えていない項目の両方に使われていたら、先に定数を分ける。免責文（`TAX_BASIS_SENTENCE`）と国保の年度（`KOKUHO_RATES_LABEL`）は、年度の定数から組み立てるので直さなくてよい。
4. `SOURCES` の見出しと URL を、新しい年度のページにする。SPEC.md 3.・4.・7.・9. 節（前提・値・出典の URL・検算の期待値・免責文）と、確認日（SPEC.md 4. 節、比較表の `REFORM_COMPARISON`）も合わせる。
5. `DEDUCTION_TABLES` を替えると、「令和8年度税制改正の前後比較」の「改正後（令和8・9年分）」の値も変わる。比較表は2028年1月に外す（「1月に見る項目」）。それより前に表の値を替えることになったら、比較表用に今の表を分けて残す。
6. `test/calc.test.js` と `test/page.test.js` の期待値を、新しい値と年度に合わせる。ただし SPEC.md 7. 節の「旧期待値」は変えない。社会保険料・国民年金・国民健康保険料を替えて旧期待値のテストが落ちたら、令和8年度の値を渡して計算する。国民健康保険料は今ある引数 `kokuhoRates` に渡し、社会保険料と国民年金は、住民税の `juminzeiRates` と同じように引数を足す。
7. `npm test` と `npm run build` を通す。画面で、項目ごとの年度が値と合っているかを見る。`src/index.njk` には年度を直接書いた文もあるので、「令和」で検索して確かめる。
8. この文書の「分かっていること」を次の年度の内容に書き換える。
9. 公開したら Issue を閉じる。

## 定期には確かめない定数

- `KAIGO_AGE`、`KOKUNEN_AGE`：制度の対象年齢。税制や年金の大きな改正があったときに見る。
- `PRE_REFORM_DEDUCTIONS`、`REFORM_COMPARISON`：令和8年度税制改正の比較表の値。比較表は2028年1月に外す（「1月に見る項目」）。
- `MUNICIPALITY_LABEL`、`PREFECTURE_LABEL`：対象の自治体を変えるときに見る。
- `MONTHS_PER_YEAR`、`RATE_DECIMALS`、`BREAKEVEN_SEARCH`：計算の都合で決めた値。

## 知らせの仕組み

- 毎日の監視（`.github/workflows/monitor.yml`）の `annual-update` ジョブが、1月・4月・7月に、その月の節を載せた Issue を1件立てる。担当者はリポジトリの持ち主。
- 月は日本時間で数える。初日に監視が動かなくても、その月のうちに動けば立つ。
- 同じ年月の Issue は、閉じた後も二度立てない。`annual-update` ラベルの付いた Issue の本文にある印（`<!-- annual-update:2027-01 -->`）で見分けるので、ラベルと印は消さない。
- 本番異常の Issue（`auto-monitor` ラベル）とは別なので、監視が正常でも自動では閉じない。
- Issue を立てられなければ、監視の実行が失敗（赤）になる。監視そのものが止まっている間は、知らせも届かない（GitHub #9）。確認の月を過ぎてから戻ったら、その月の分は立たないので、下の `--preview` で内容を見て確かめる。
- 載る内容は `node scripts/notify-annual-update.js --preview 2027-01` で確かめられる（GitHub には書き込まない）。
