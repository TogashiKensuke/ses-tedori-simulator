# MONITORING.md — 監視が自動で止まったときの確かめ方と戻し方

本番の監視（`.github/workflows/monitor.yml` の毎日の定期実行）は、リポジトリに長く動きが無いと GitHub に自動で止められる。止まるとサイトが落ちてもIssueが立たず、「Issueが無い＝正常」に見えてしまう。この文書は、止まったことに気づいて元に戻すための手順。

公式文書の確認日：2026-12-26

## 1. 対象

同じ作りの監視を持つ、公開リポジトリ3つ。所有者はどれもこのリポジトリと同じ。

- `ses-tedori-simulator`（このリポジトリ）
- `ikezu`
- `komameshi`

手順書はここにだけ置く。ほかの2つには置かない。

## 2. なぜ止まるか

公開リポジトリでは、60日間リポジトリに動き（repository activity）が無いと、定期実行のワークフローが自動で無効になる。

- [Events that trigger workflows の schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
- [Disabling and enabling a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)

次の点は、この文書に挙げた公式文書には書かれておらず、**未確認**。

- 何が「動き」に数えられるか（コミット以外に、Issueやコメント、監視の実行そのものが入るか）
- 止まる前や止まったときに、GitHub から知らせが来るか
- 有効に戻すと、60日の数え直しになるか

知らせが来ることは当てにせず、3. 節の確認で気づく。止めないためだけの空のコミットは、履歴が汚れるので積まない。

## 3. 確かめ方

bot側の設定は、この文書とは別に進めている（2026-12-26 時点）。設定が済むまで、この確認は動いていない。済んだらこの段落を消す。

| 項目 | 内容 |
|---|---|
| 誰が | bot「アクセス確認くん」 |
| いつ | サイトを順番に確認する日のついで。5サイトを1日1つ見るので、同じサイトは約5日に1回。1. 節の3つに当たる日だけ行う |
| 何を | そのサイトのリポジトリの監視が有効か。直近の定期実行が3日以内にあり、成功しているか |
| 正常でなければ | オーナーに、この文書のURLを添えて知らせる |

コマンドの `OWNER` はリポジトリの所有者のログイン名、`REPO` は対象のリポジトリ名に置き換える。どちらも見るだけで、何も変えない。

```sh
# 有効かどうか（--all が無いと、止まっているものは表示されない）
gh workflow list --all --json name,state -R OWNER/REPO

# 直近の定期実行（createdAt は UTC）
gh run list --workflow monitor.yml --event schedule -L 3 --json status,conclusion,createdAt,url -R OWNER/REPO
```

`monitor` の `state` と、完了している定期実行のうち最新の1件（以下「直近の実行」）で判断する。止まっていても過去の成功は一覧に残るので、`success` だけでなく日時も見る。

| 状態 | 意味 | すること |
|---|---|---|
| `active` で、直近の実行が3日以内、結果が `success` | 正常 | なし |
| `disabled_inactivity` | 動きが無くて自動で止まった | オーナーに知らせ、有効に戻してよいかを聞く。OKをもらってから 4. 節で戻す |
| `disabled_manually` | 人が止めた | オーナーに知らせ、止めた理由を確かめる。理由が分かり、OKをもらうまで戻さない |
| `active` だが、直近の実行が3日より前、または1件も無い | 有効なのに動いていない | オーナーに知らせ、原因を調べる。戻した直後なら 5. 節の手順3で見る |
| `active` で、直近の実行が3日以内、結果が `success` 以外 | 監視の処理そのものが失敗している（サイトの異常とは別） | 実行のURLを添えてオーナーに知らせる |
| 上のどれでもない、またはコマンドが失敗した | 確認できていない | 正常とはみなさず、「確認できなかった」とオーナーに知らせる |

- 定期実行は遅れたり、抜けたりすることがある（上の schedule の文書に記載）。1回の抜けと遅れで騒がないよう、目安を3日にしている。
- `status` が `completed` 以外の実行は、まだ終わっていないので判断に使わない。
- サイトの異常を見つけただけなら、実行は `success` のままでIssueが立つ。`success` は「監視が動いた」という意味で、「サイトが正常」という意味ではない。

## 4. 戻し方

戻すのは「アクセス確認くん」。先にオーナーに知らせて、有効に戻してよいかを聞き、OKをもらってから戻す。聞かずに戻すことはしない（2026-12-26 オーナー決定）。聞くときは、戻した後の確認として手動で1回動かすこと（5. 節の手順2）も伝え、あわせてOKをもらう。

戻すと、以後の定期実行の通知の宛先は戻した人に変わる（通知を有効にしている場合。[Notifications for workflow runs](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)）。

### GitHub の画面で戻す

1. 対象のリポジトリを開き、**Actions** を押す。
2. 左の一覧から **monitor** を選ぶ。
3. **Enable workflow** を押す。

### gh のコマンドで戻す

```sh
gh workflow enable monitor.yml -R OWNER/REPO
```

## 5. 戻した後の確かめ方

1. 3. 節の「有効かどうか」のコマンドで、`monitor` が `active` になったことを見る。画面なら、**Enable workflow** のボタンが消えている。
2. 手動で1回動かし、`success` になることを見る。
   - 画面：**Actions** → **monitor** → **Run workflow**。Branch は `main`、`force_fail` は空欄のまま実行する。
   - コマンド：

     ```sh
     gh workflow run monitor.yml -R OWNER/REPO
     gh run list --workflow monitor.yml --event workflow_dispatch -L 1 --json status,conclusion,createdAt,url -R OWNER/REPO
     ```

   - 一覧に載るまで少しかかる。`createdAt`（UTC）が今回動かした時刻のもので、`completed` / `success` になっていることを見る。前回の実行と取り違えない。
   - 本番と同じ監視が動く。サイトに異常があれば、実際にIssueが立つ。
   - 書き込み権限が要る（[Manually running a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)）。
3. 翌日以降、3. 節の「直近の定期実行」のコマンドで、戻した後の日時の定期実行が `success` になっていることを見る。手動の実行が成功しても、定期実行が戻ったことの確認にはならない。ここまで見て完了とする。
