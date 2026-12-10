# Cards

ワンピースカードのイベントカードとドン!!カードの収集(持っている・欲しい)を記録する Web アプリ(PWA)。自分専用。ひな形(`../app-template`)から作り、Books・Cinema・Wardrobe と同じ見た目と構成にそろえる。
主な使い道は、欲しいカードの残りを確かめること(セットごとの集まり具合)。
画面は1つにまとめる(Overview・List・Insights を縦に並べ、右下の「+ Add Card」でフォームを開く)。抽選(Lottery)は初期実装では作らない(「今後の候補」)。アプリの文言は英語、データの中身は日本語のままでよい。
共通のルールは `Resource/App Playbook.md` に従う。ここには、このアプリだけの決めごとを書く。このファイルが Cards の決めごとの原本(旧仕様書 `Spec_261204.md` は Vault の 80_Archive に移す)。

## 進め方

- 返答は日本語。短く、結論から。一度に聞く決めごとは1つ
- 見た目は `design/Revolut.md`(暗いモノクロ)に従う。`style.css` は Wardrobe と同じものに、このアプリの分を末尾に足す
- ビルド不要の HTML・CSS・JavaScript で作る(GitHub Pages でそのまま動く形)
- ファイルの削除と GitHub への公開は、実行前に必ず私に確認する
- 決めごとを変えるときは、先にこのファイルを直してから、アプリを直す

## データと鍵

- Supabase は Books と同じプロジェクト。表は `cards`(カード)。ほかのアプリの表には触らない
- ログインした本人の行だけ読み書きできる(Row Level Security)。SQL の控えは `sql/cards.sql`
- 書き出した JSON はリポジトリに入れない。このフォルダの外(`../../Data/`)に置く
- アプリに入れてよい Supabase の値は、Project URL と publishable key(`sb_publishable_`)だけ
- secret key(`sb_secret_`)は、アプリにもリポジトリにも、チャットにも入れない

## cards テーブル

`id`(text)、`user_id`、`name`、`card_no`、`set_name`、`type`(Event / DON)、`rarity`、`status`(Owned / Wanted)、`priority`(High / Medium / Low。既定 Medium)、`memo`、`created_at`、`updated_at`

- 旧 Artifact から移した 392 件は、id が `c001`〜`c392`。game 列は持たない(すべて ONE PIECE)
- 枚数・値段・画像の列は持たない
- Name・Set・Type・Status は必須。空欄なら保存せず、エラーを出す
- Card No. はドン!!カードでは空欄
- 文字の欄の全角の括弧(())は半角に直して保存する。【】と[]はカード名の一部なのでそのまま
- Set と Rarity は、登録済みの値を入力候補に出す
- Priority は持っていない物(Wanted)のためのもの。Status が Owned のカードは、詳細に Priority を出さず、フォームでも Priority 欄を隠す(保存済みの値は消さない)
- DON の Rarity は「DON」と「DON(パラレル)」の2つにそろえる(旧「DON(金枠)」「DON(特殊)」は 261210 に「DON(パラレル)」へまとめた。`sql/rarity_don_parallel_261210.sql`)

## カード一覧(List)

- 1行1枚。上に Name、下に Card No.・Set・Rarity。右に Status。押すと詳細が開き、全項目(Type、Priority、Memo)と Edit・Delete を出す
- 行を開くと「Mark as Owned」「Mark as Wanted」のボタンがあり、1回押すと Status が切り替わる
- 上に Status のボタン(All・Owned・Wanted。件数付き)を並べる。広い画面では、Status のボタンと Filter・Sort を1行にする(右端に Filter・Sort)
- その下に検索(Name・Card No.・Memo)。Set・Type・Rarity・Priority の絞り込みは「Filter」ボタンで開く。Clear Filters で解除する
- 並び順の既定は Set の新しい順(OP は番号順の降順、そのあとに EB)。その中は Card No. 順。Card No. のないカード(ドン!!)はセットの最後。「Sort」で Name 順・Rarity 順に変えられる
- 表示件数: 常に5件と「Show All (件数)」。検索語や Filter が入っているときも5件。件数の文字(N of M Cards)は出さない
- Delete は2回押して確定する
- Priority の一括変更: Filter の中の「Set Priority for the Wanted cards in the list」で、いま条件に合っているカード(5件に絞る前の全部)のうち、Wanted で Priority が違うものをまとめて変える(Priority は持っていない物のためのもの。Owned は変えない)。Priority を選び、「Apply to N Wanted Cards」を2回押して確定する。検索・Status・Filter のどれも入れていないときは、全件を誤って変えないよう使えない
- レアリティ・セット・状態は色分けせず、文字のラベルで示す

## 計算のルール

- Targets(対象)= Owned + Wanted(登録したカードの総数)
- Completion(集まり具合)= Owned ÷ Targets。小数第1位までの %(四捨五入)。登録したカードだけが分母(セットの全カード数ではない)
- 「今日」は日本時間で判断する

## Overview と Insights

- Overview: Targets(登録したカードの総数。Owned + Wanted)・Owned・Wanted の3つ。Owned の枠には、全体の Completion(Owned ÷ Targets の %)を小さく添える
- Insights は縦に並べる。上から ①Completion by Set(セットごとの Owned と Wanted の積み上げ横棒。数値ラベルと凡例付き。横幅いっぱい。棒の全体を100%として Owned の割合を見せる。Owned は青のグラデーション、Wanted はグレー)②By Rarity と Wanted by Priority を横並び(スマホは縦積み)
- By Rarity は、レアリティごとの「Owned / Total」(例: 1 / 1)。Total は Owned + Wanted。棒は Completion by Set と同じく、棒の全体を Total として Owned の割合を見せる。Wanted by Priority は優先度ごとの Wanted の件数
- Summary の By Set の表は作らない(① が兼ねる)

## 旧 Artifact からの取り込み

- 元データは旧 CSV(392 件)から作った `../../Data/Cards Export_261210.json`(261210 に取り込み済み)
- 取り込みのときに次の形に直す。直した結果は、取り込む前に一覧で見せて確認を取る
  - `card_no` → `card_no`(そのまま)、`set_name`・`type`・`rarity`・`status`・`priority`・`memo` はそのまま。`game` は捨てる。`createdAt` / `updatedAt` は `created_at` / `updated_at` に
- アプリの Import JSON で取り込み済み(261210)。Import の機能は、取り込みのあと 261210 に画面から外した。Export JSON は残す
- 旧 Artifact は 261210 に削除した(取り込み済み。抽選 3 件は `../../Data/Cards Lotteries Old_261210.json` に控えた)

## 公開

- 公開先(予定): `https://nyuki1230.github.io/Cards/`(GitHub: `NYuki1230/Cards`、Public、GitHub Pages)。`design/` と `.claude/` は公開しない(`.gitignore`)
- 変更したら、コミットして GitHub Desktop で Push する。1〜2分で反映される

## 今後の候補(今回は作らない)

- 抽選(Lottery)の画面と自動収集。旧 Artifact の抽選は 12/4 から更新されておらず(定期タスクは 12/9 の実行も失敗)、最新化できていないため、初期実装には入れない。作るときは、`../../Data/Cards Lotteries Old_261210.json`(旧 Artifact の 3 件)と旧仕様(Vault の `80_Archive/Cards/Spec_261204.md`)の項目を土台にし、クラウドのタスクは Supabase に鍵なしで書けないため、貼り付け方式などを先に決める
- 枚数・値段・カード画像の記録
- ポケモンカードのコレクション記録
