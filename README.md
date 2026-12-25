# priconne-arena-search

プリコネ（Princess Connect Re:Dive）のバトルアリーナ画面のスクリーンショットから、3 人分の防衛編成（各 5 体）のキャラクターを判定し、[pcrdfans.com](https://www.pcrdfans.com/jp/battle) の攻撃編成検索結果を表示する Web アプリです。

## 構成

```
app/                 Cloudflare Workers（静的アセット + /api/search プロキシ）
  index.html
  app.js             キャラ判定・UI・検索・PiP
  style.css
  templates.js       redive の 128px アイコン 430 体分の特徴量（16x16 グレースケール）
  worker.js          /api/search（_sign 署名 + pcrdfans へのリクエスト）
  wrangler.jsonc
cli/src/search.ts    pcrdfans 検索 CLI（署名の参照実装）
```

## Web アプリ

デプロイ先: https://priconne-arena-search.tsuuko.workers.dev/

1. バトルアリーナの対戦相手選択画面のスクショを選択（ドラッグ&ドロップ、画像選択ボタン、画面中央のタップ）。コピーした画像は Ctrl+V / ⌘V または対応ブラウザの「貼り付け」ボタンで読み込めます。
2. 3 人分のパーティ（各 5 体）のキャラクターを判定し、信頼度スコアを表示
3. 各パーティの「この編成で検索」ボタンで、攻撃編成の検索結果を展開
4. 検索結果カードの「PiP」ボタンで、攻撃編成 5 体を Picture-in-Picture 表示（ゲームに切り替えてキャラ選択する用途）

### デプロイ

```bash
cd app
wrangler deploy
```

## CLI

```bash
cd cli
pnpm install
pnpm query -- --def 112601 --region jp
```

- `--def`: キャラ ID をカンマ区切り（1〜5 体）
- `--region`: `all` / `cn` / `tw` / `jp` / `global`
- `--page`: ページ番号

## 仕組み

- **キャラ判定**: redive の 128px アイコン（`https://redive.estertion.win/icon/unit/{uid}.webp`）を 16×16 グレースケールに縮小し、スクリーンショットから切り出した ROI と正規化相互相関（NCC）で照合。430 テンプレート（星3 358 体 + 星6 72 体）を事前計算して `templates.js` に同梱。スマホ版では ROI を ±4px × 3 スケールでスライディングして最良を採用。
- **スマホ版**: スクショの解像度 2000×921 を基準に、3 パーティ × 5 体のアイコン矩形（`ICON_RECTS`, `PARTY_Y`）から ROI を切り出す。別解像度は比率でスケール。
- **PC 版**: タイトルバーを含むゲームウィンドウ全体を撮影してください。画像の横幅÷高さが 1.55〜1.78 の場合、下端に合わせた 16:9 のゲーム領域から顔を切り出し、画像幅に応じて位置とサイズを微調整します。1257×738、1132×668、889×531 で確認済みです。デスクトップや余白が写り込むと位置がずれることがあります。
- **pcrdfans 検索**: `/api/search` で `_sign`（SHA-256 ベースの独自署名）を計算して `api.pcrdfans.com/x/v1/search` を呼ぶ。CLI は IPv4 を優先（`dns.setDefaultResultOrder("ipv4first")`）。Workers からはそのまま通る。
- **PiP**: Canvas に攻撃編成を描画 → `captureStream()` → `<video>` で再生 → `webkitSetPresentationMode("picture-in-picture")`（Safari）/ `requestPictureInPicture()`（Chrome）。静止画は毎フレーム再描画して再生中扱いにする。

## 注意

- **スクショの解像度**: 実スクショ（iPhone 18 Pro Max）は 2868×1320。レイアウトの基準は 2000×921 で、比率が合っていれば解像度が変わってもスケールして動きます（2868×1320 は比率 2.1727 で基準 2.1716 とほぼ同じ）。端末比率が大きく異なる場合や別画面では、アイコン位置がずれて判定できない可能性があります。
- **キャラ名**: `templates.js` の 430 体（星3 + 星6）ベース。それ以外のキャラは ID 表示になります。
- **外部依存**: アイコン画像は redive（`redive.estertion.win`）から読み込むため、オフラインでは表示されません。
- **API 仕様**: pcrdfans の署名仕様・IPv6 の扱いは変更される可能性があります。動かなくなったらブラウザの JS から再確認してください。
- **ライセンス**: アイコンデータは redive.estertion.win の利用条件に従ってください。

## 免責事項

- 本ツールは非公式のものであり、Cygames、pcrdfans.com、redive.estertion.win とは一切関係ありません。
- pcrdfans.com の API を利用しています。API の仕様変更・停止・利用制限により、予告なく動作しなくなる可能性があります。利用は自己責任でお願いします。
- キャラクター判定はテンプレートマッチングによるもので、誤判定が発生する可能性があります。判定結果は必ず確認してください。
- スクリーンショットはブラウザ内でのみ処理され、サーバーには送信されません（検索時に防衛編成のキャラ ID のみ pcrdfans に送信されます）。
- アイコン画像は redive.estertion.win から読み込んでいます。画像の利用条件に従ってください。
- 本ツールの利用によって生じた損害について、作者は一切の責任を負いません。
