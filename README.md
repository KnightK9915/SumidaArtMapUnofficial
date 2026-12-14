# すみだ五彩 アートマップ 非公式版 1.0.0

2026年の作品・会場情報を収録した独立版です。元サイトのアカウントや利用者データは不要です。表示日は2026年12月13日が初期値です。全期間の作品は「全会期」で確認してください。

## Windows で使う

1. [Node.js](https://nodejs.org/) 24 以上を npm とともにインストールします。動作確認環境は Windows、Node.js 26.15.0 です。
2. ZIP を書き込み可能なフォルダーに展開し、start.cmd をダブルクリックします。初回はインターネット経由で opencc-js を取得します。
3. ブラウザーが開いたら利用できます。自動で開かない場合は http://127.0.0.1:8766/ を開いてください。終了時は端末で Ctrl+C を押します。

地図画像や外部リンクには通信が必要です。現在地の表示にはブラウザーで位置情報の許可が必要です。位置情報はグループに送信しません。地図配信元には表示範囲に対応するタイルのリクエストが届きます。

## 開発環境（Windows / macOS / Linux）

展開したフォルダーの直下で実行します。PowerShell で npm.ps1 が禁止される場合は npm.cmd を使ってください。

    npm ci --ignore-scripts
    npm test
    npm start

npm start は毎回ビルドしてからローカルサーバーを起動します。変更を確認するときは再起動してください。HTML を直接開くと API と多言語版が使えません。ポート 8766 が使用中の場合は先に起動したサーバーを終了してください。

日本語は /、簡体字は /zh-Hans/、繁体字は /zh-Hant/、英語は /en/ です。神野先生の投稿を紹介するページは各言語の jinno.html です。

## 構成と更新

- dist/ は編集対象の HTML、CSS、JavaScript、作品データです。フォルダー全体を削除しないでください。dist/server/index.js のみビルドで生成します。
- scripts/locales/ は日本語をキーとした簡体字と英語の訳です。繁体字は OpenCC で変換します。日本語を変更したら対応するキーも更新してください。
- scripts/localize.mjs と scripts/build-worker.mjs が多言語版を生成します。npm run build で再生成できます。
- worker/api.mjs は API、drizzle/ はデータベース定義です。ローカルのグループ情報は .local/preview.sqlite に保存します。再配布に含めないでください。
- build_data.py、build_official.py、official_catalog.json、jinno_evidence.json はデータ編集用です。通常の起動に Python は不要です。再生成時はバックアップ後に python build_data.py を実行し、dist 内の差分を確認してください。件数を変更した場合はビルドとテストの検証値も見直してください。

## 新規公開（任意）

[Cloudflare D1 の手順](https://developers.cloudflare.com/d1/get-started/) と [マイグレーション](https://developers.cloudflare.com/d1/reference/migrations/) を参照してください。自分の Cloudflare アカウントを使います。公開作業はローカル起動には不要です。

1. npm ci と npm test を実行します。次に npx wrangler@4 login で認証し、npx wrangler@4 d1 create sumida-art-map で新しい空の DB を作成します。
2. wrangler.example.toml を wrangler.toml にコピーします。database_id を作成した DB の ID に変更します。binding は DB のままにします。既存の Worker と重複しない name に変更してください。
3. 対象が新規 DB であることを確認してから、次のコマンドでテーブルを作成し、公開します。

    npx wrangler@4 d1 migrations apply sumida-art-map --remote
    npx wrangler@4 deploy

公開先は HTTPS を使用してください。別の端末同士でグループを共有するには同じ公開先にアクセスします。ローカルのデータは移行されません。6 桁のコードは簡易識別用です。機密情報の保存には使わないでください。公開前に地図タイルの利用条件、掲載作品や文章の権利、個人情報の取り扱いを確認してください。第三者の素材の利用許諾は配布物に含まれません。
