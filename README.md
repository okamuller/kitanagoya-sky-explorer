# 北名古屋 Sky Explorer

ブラウザで北名古屋市の簡易3Dマップを飛行するプロトタイプ。

- MapLibre GL JS 5.6.1 (BSD-3-Clause) と OpenFreeMap/OpenMapTiles を使用。
- WebGL が利用できない場合は、実際のベクトルタイルから前処理した建物・道路などを Canvas 2D で透視投影する簡易3Dモードへフォールバック。建物の屋根、外装、標高、衝突判定は未再現。高さは元データの render_height、欠落時は推定値。
- 地理院の全国最新写真（seamlessphoto）タイルによる航空写真表示。
- キーボード (WASD/QE/左右キー/Shift)、マウスドラッグ、ホイール、タッチ操作、自動遊覧。
- API キー不要。3Dマップの外部タイルと航空写真はネットワーク接続を要する。

## 開発
`dist/` は静的サイト。Webサーバーから配信する。例えば `python -m http.server 8000 --directory dist`。
Canvas の地図データ再生成: `python scripts/prepare-map.py`（curl が必要）。

## データ出典・ライセンス
- city-data.json は OpenFreeMap / OpenMapTiles / OpenStreetMap contributors の2026-12-27版ベクトルタイルを加工したデータ。地理データは ODbL 1.0。https://www.openstreetmap.org/copyright
- 地理院タイル: https://maps.gsi.go.jp/development/ichiran.html
- MapLibre: dist/vendor/LICENSE.txt
- プロトタイプ表示範囲の外では簡易3Dモードのデータが欠ける。

## Cloudflare Pages へのデプロイ

Cloudflare ダッシュボードの Workers & Pages から Pages プロジェクトを作成し、GitHub のこのリポジトリを接続します。

| 項目 | 値 |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | リポジトリルート |

依存パッケージやAPIキーは不要です。ビルドで同梱の圧縮地図データを展開します。
ローカルでの動作確認は `npm run build` を実行後、上記のHTTPサーバーで `dist` を配信してください。

地図データを更新する場合は `python scripts/prepare-map.py` を実行し、`gzip -n -c dist/city-data.json > data/city-data.json.gz` で圧縮ファイルを更新します。
