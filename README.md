# II-1 鋼構造キーワード訓練

`日経BP_鋼構造キーワード表.pdf` の勉強法を、そのままスマホでも回せるようにした静的 web アプリです。

## 使い方

1. `選定` で理解できるテーマだけ 30〜50 問選ぶ
2. `訓練` で問題を見て思い出してから `答えを開く`
3. `思い出せた` / `あやしい` を自分で判定する
4. `復習待ち` に溜まったテーマを先に潰す

## ローカル起動

```bash
cd /Users/mitani/Desktop/技術士対策/2026/02_PE_claude/04_問題II-1/webapp
python3 -m http.server 8000
```

ブラウザで `http://localhost:8000` を開きます。

同じ Wi-Fi 上のスマホから使う場合は、PC の IP アドレスに対して `http://<PCのIP>:8000` でアクセスします。

## 外出先から使う方法

ローカル起動のままだと、同じネットワーク内でしか使えません。外出先から使うなら、静的ホスティングに置きます。

### 方式1: GitHub Pages

このリポジトリには `04_問題II-1/webapp` を GitHub Pages に配信する workflow を追加してあります。

手順:

1. この repo を GitHub に push する
2. GitHub の `Settings > Pages` で `Build and deployment` を `GitHub Actions` にする
3. `main` か `master` に push する
4. Actions が通ると公開 URL が発行される

補足:

- 公開 URL は通常 `https://<ユーザー名>.github.io/<リポジトリ名>/` です
- このアプリは相対パスで組んであるので、そのままサブパス配信できます
- 学習履歴は `localStorage` 保存なので、PC とスマホで進捗は自動同期されません

### 方式2: Cloudflare Pages / Netlify

もっと簡単に公開したい場合は、デプロイ対象フォルダを `04_問題II-1/webapp` に指定するだけで配信できます。

設定の要点:

- Build command: なし
- Publish directory: `04_問題II-1/webapp`

## 注意

- PDF 由来の問題文・キーワードを公開 URL で外部公開することになるので、公開範囲は自分で判断してください
- 端末ごとの `localStorage` 保存なので、将来同期したい場合は Firebase / Supabase などの保存先追加が必要です
