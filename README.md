# 営業管理ツール（配布用テンプレート）

HP制作営業の営業先・接触履歴・受注状況を管理する、単独の営業管理ツールです。

このテンプレートは、各利用者が自分の Cloudflare アカウントへ設置して使う前提です。作成者や配布者が、利用者の顧客データを預かる構成ではありません。

## できること

- 営業先の一覧、登録、編集、削除
- 優先度 A/B/C、ステータス管理
- HP課題タグ、営業進捗フラグの管理
- 保守プラン、月額保守料、保守開始日の管理
- 接触履歴の登録
- ダッシュボード集計
- CSV取込、CSV書出

## 重要な注意

- 顧客情報を扱うため、公開前に必ず Cloudflare Access を設定してください。
- GitHub リポジトリは Private のまま使ってください。
- APIキーやパスワードをコードに直接書かないでください。
- D1 データベースは初回アクセス時に自動で空テーブルを作成します。
- このテンプレートには実営業先データは入っていません。

## 1. 事前準備

以下を用意してください。

- Cloudflare アカウント
- Node.js
- GitHub の Private リポジトリ
- Wrangler CLI

Wrangler にログインします。

```bash
npx wrangler login
```

## 2. 依存関係をインストール

```bash
cd sales-manager-template
npm install
npm --prefix web install
```

## 3. Cloudflare D1 を作成

```bash
npx wrangler d1 create sales-manager-template-db
```

コマンド実行後に表示される `database_id` をコピーし、`wrangler.toml` の `database_id` を置き換えてください。

```toml
[[d1_databases]]
binding = "DB"
database_name = "sales-manager-template-db"
database_id = "ここを自分のdatabase_idに置き換える"
```

テーブル作成用の SQL 実行は不要です。初回アクセス時に自動作成されます。

## 4. ローカルで動作確認

```bash
npm run build
npm run dev
```

表示されたローカル URL を開き、営業管理画面が表示されることを確認してください。

## 5. Cloudflare Access を設定

Cloudflare ダッシュボードで以下を設定します。

1. Zero Trust を開く
2. Access → Applications を開く
3. Add an application を選ぶ
4. Self-hosted を選ぶ
5. デプロイ後の Worker URL を登録する
6. Policies で、自分のメールアドレスだけを許可する

例:

- Include: Emails
- Value: `your-email@example.com`

Access を設定しないまま社外公開しないでください。

## 6. デプロイ

```bash
npm run deploy
```

デプロイ後、Cloudflare Access の保護が効いていることを確認してください。

## 7. CSV取込

画面右上の「CSV取込」から、営業先リストを取り込めます。

対応する主な列名:

- 会社名 / 企業名 / 店舗名
- 業種 / 業種カテゴリ
- 所在地 / エリア / 住所
- 優先度 / 狙い目
- ステータス / 営業ステータス
- 電話番号
- メールアドレス
- デモサイトURL
- 保守プラン
- 月額保守料
- 保守開始日

重複は「会社名 + 所在地」で判定し、既存行はスキップします。

## 8. データの扱い

このツールのデータは、設置した人の Cloudflare D1 に保存されます。顧客名、電話番号、メールアドレスなどの個人情報を扱う場合は、アクセス制限と運用ルールを必ず確認してください。
