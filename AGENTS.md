# AGENTS.md

このプロジェクトを引き継ぐ人と AI エージェント向けのメモです。利用者向けの説明は [README.md](README.md) にあります。ここには、コードを読むだけでは気づきにくい作業上の注意点をまとめます。

## 概要

「すみだ五彩」2026 の**非公式**アートマップです。作品 152 件、会場 124 か所、公式プログラム 135 件を収録しています。日本語・簡体字・繁体字・英語の 4 言語に対応しています。6 桁のコードで個人プロフィールを作り、グループでお気に入りを共有する機能もあります。

- フロントエンド：素の HTML、CSS、JavaScript です。フレームワークもバンドラーも使っていません。
- バックエンド：Cloudflare Worker（`worker/api.mjs`）と D1（SQLite）です。
- ローカル開発：Node 組み込みの `node:sqlite` で D1 を再現します。Cloudflare アカウントは不要です。
- 実行時の npm 依存は `opencc-js` だけです。簡体字から繁体字への変換に使います。

## すぐに始める

Node.js 24 以上が必要です。Windows と Node 26.15.0 で動作を確認しています。

```
npm ci --ignore-scripts
npm test        # ビルドしてから全チェックを実行
npm start       # ビルドしてから http://127.0.0.1:8766/ で起動
```

- `npm start` はホットリロードしません。変更後はサーバーを再起動してください。
- HTML を直接開くと、API と多言語版は動きません。
- PowerShell で `npm.ps1` の実行が禁止される場合は、`npm.cmd` を使ってください。
- `start.cmd` は利用者がダブルクリックで起動するためのファイルです。

**完了の基準は `npm test` がすべて PASS することです。** 新しく clone した状態から通ることを確認済みです。

## ディレクトリ構成

| パス | 内容 | 変更方法 |
|---|---|---|
| `dist/*.html` `*.css` `*.js` | **ソースコード**。名前は dist ですが手で編集します | 直接編集します。`dist/` ごと削除しないでください |
| `dist/data.json` | 作品・会場データ | **`build_data.py` が生成します**（後述） |
| `dist/coverage.json` `coverage.html` | 公式 135 件の照合レポート | `build_official.py` が生成します（`build_data.py` から呼ばれます） |
| `dist/server/index.js` | ビルド成果物（gitignore 済み） | `npm run build` が生成します。手で編集しないでください |
| `scripts/build-worker.mjs` | `dist/` と多言語版を Worker にまとめます | |
| `scripts/localize.mjs` | `/en/`、`/zh-Hans/`、`/zh-Hant/` を生成します | |
| `scripts/locales/*.json` | 翻訳辞書 | 「多言語」の節を参照 |
| `worker/api.mjs` | 静的ファイルの配信と `/api/*` | |
| `drizzle/0000_groups.sql` | D1 のスキーマ（profiles、sessions、groups など） | 新しいマイグレーションを追加します。既存ファイルは変更しないでください |
| `scripts/dev-server.mjs` `local-db.mjs` | ローカルサーバーと D1 の代替実装 | データは `.local/preview.sqlite` に保存されます（gitignore 済み） |
| `check.js` `scripts/check-*.mjs/.cjs` | テスト | |
| `build_data.py` `build_official.py` | データ生成用の Python スクリプト | |
| `official_catalog.json` | 公式プログラム一覧（135 件） | 入力データです |
| `jinno_evidence.json` | 神野先生の投稿に基づく推薦の根拠 | 入力データです |

## データの変更（最も注意が必要な点）

`dist/data.json` は `build_data.py` が生成します。**直接編集しないでください。** 次に誰かがスクリプトを実行すると、手で加えた変更は上書きされます。

- 作品は `build_data.py` の `work(...)` 呼び出しで、会場は `venue(...)` 呼び出しで定義しています。変更したら、プロジェクトのルートで次のコマンドを実行します。
  ```
  python build_data.py
  ```
- スクリプトは相対パスを使うため、必ずルートで実行してください。`python -I` を付けると、同じフォルダーの `build_official` が読み込めなくなります。
- Windows で再生成すると、`data.json` の末尾の改行だけが変わります。これは問題ありません。それ以外の差分は出ないはずなので、環境の確認にも使えます。
- 推薦（`jinno=True`）が付くのは、`kind == '明確な鑑賞勧奨'` の作品だけです。`pick` と `memo` は公開前に削除されます。
- `source` は `https://sumida-artfest.jp/` で始まる必要があります。`check.js` が確認します。

**件数はテストに直接書かれています。** 作品を追加・削除するときは、次の箇所もあわせて更新してください。

- `scripts/build-worker.mjs`：`assert.equal(ids.length,152)`
- `check.js`：公式プログラム 135 件、番号 `J1–J37` と `K1–K18`、個別作品の開場判定
- `scripts/check-locales.mjs`：プログラム 135 件、投稿 11 件、推薦 4 件など
- `scripts/localize.mjs` と `build_data.py`：説明文の「135 件／29+18+21+67」

## 多言語

- 原文は日本語だけです。`scripts/locales/*.json` は `"日本語": ["簡体字", "English"]` の形式です。
- 繁体字は手で書きません。ビルド時に OpenCC で簡体字から変換します。
- **訳が見つからなくてもエラーになりません。** `localize.mjs` の `t()` は、キーがないと日本語をそのまま返します。HTML、JS の文字列、data.json のどこかで日本語を変更したら、locales の対応するキーも追加・更新してください。そのうえで `/en/` と `/zh-Hans/` を開き、日本語が残っていないか目で確認してください。
- `/en`（末尾スラッシュなし）は `/en/` にリダイレクトされます。これはテストで確認しています。

## 固定の日付

このマップは 2026 年 12 月 13 日の集まりに合わせて作っています。

- `dist/app.js` の初期表示日は `2026-12-13` で、`meetingDay()` と `reset()` の 2 か所にあります。
- 日付の選択範囲は `2026-09-04` から `2027-02-21` までです（`app.js` の 6 行目付近）。
- `data.json` の `checked`（データ確認日）は `2026-12-09` です。

別のイベントや別の年に使うときは、これらをすべて変更してください。

## バックエンドとセキュリティ

- API は `/api/me`、`/api/profile/{create,open,close}`、`/api/groups/{create,join}`、`/api/favorites/import` です。
- セッションには `sumida_session` クッキー（HttpOnly、SameSite=Strict）を使います。データベースにはトークンのハッシュだけを保存します。
- 書き込み系のリクエストには `X-Sumida-Request: 1` ヘッダーが必要で、`Origin` も確認します（CSRF 対策）。IP（`CF-Connecting-IP`）ごとのレート制限もあります。
- 6 桁のコードは簡易的な識別用で、パスワードではありません。機密情報の保存には使わないでください。
- `scripts/check-groups.mjs` は、複数ユーザー、コードの重複、CSRF、レート制限、アトミックなインポートを確認します。API を変更したら必ず実行してください。

## コードスタイル

既存のコードは、長い 1 行や短い変数名を使った詰めた書き方です。**この書き方を保ってください。** ファイル全体を整形すると差分が読めなくなります。必要がない限り、フレームワーク、バンドラー、新しい依存を追加しないでください。

## 変更の提出

- 本家リポジトリは https://github.com/KnightK9915/SumidaArtMapUnofficial です。既定ブランチは `main` です。
- 本家に書き込み権限がない場合は、fork してブランチを作り、`npm test` がすべて PASS することを確認してから、本家の `main` に Pull Request を出してください。
- PR には、何を変えたか、データの件数が変わったか、翻訳を追加したかを書いてください。
- エージェントは、`main` への直接 push、タグの作成、Release の公開を、人の指示なしに行わないでください。

## リリース（メンテナー向け）

本家の Release を作るのはリポジトリの所有者だけです。コントリビューターは PR まで行えば十分です。

1. `package.json` と README の見出しのバージョンを更新し、`main` にマージします。
2. リポジトリの中身を `SumidaArtMapUnofficial-<バージョン>/` フォルダーに入れ、ZIP にします。`.git`、`node_modules`、`.local`、`dist/server`、`wrangler.toml` は含めません。1.0.0 の ZIP もこの構成です。
3. `gh release create v<バージョン> <zip> --repo <所有者>/<リポジトリ>` で公開します。fork で作業しているときは、`--repo` で公開先を必ず確認してください。

ZIP は git にコミットしません。

## 自分の環境への公開（任意）

fork して自分で公開する場合は、本家と混同されないように名前を変えてください。Release、Worker 名、公開 URL が対象です。非公式であることの表示と、出典の記載は残してください。

Cloudflare には自分のアカウントで公開します。手順は README の「新規公開」にあります。

- `wrangler.toml` は gitignore 済みです。`wrangler.example.toml` をコピーし、`name` を他と重ならない名前に、`database_id` を自分の D1 の ID に変更します。
- D1 のデータは公開先ごとに別々です。本家や他の公開先のグループ情報は引き継がれません。
- **`wrangler.toml`、`.env*`、`.dev.vars*`、`.local/` は、コミットにも ZIP にも含めないでください。**

## 内容と権利

これは非公式のプロジェクトです。作品の紹介文、神野先生の投稿の引用、地図タイルは第三者の素材です。内容を追加するときは出典（`source` フィールド）を記録し、原文を長く写さないでください。実在の利用者の個人データも含めないでください。
