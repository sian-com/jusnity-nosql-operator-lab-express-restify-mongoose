# jusnity-nosql-operator-lab-express-restify-mongoose

Mongoose のモデルを REST API として公開する npm パッケージ express-restify-mongoose で公表された NoSQL インジェクション（[GHSA-5r4m-2pw8-7gvw](https://github.com/advisories/GHSA-5r4m-2pw8-7gvw)、[CVE-2026-85281](https://www.cve.org/CVERecord?id=CVE-2026-85281)）の構造を、ローカル環境（`127.0.0.1`）だけで再現・修正演習できる非公式の学習用リポジトリです。

公表された構造は、**HTTP の `query` パラメータで受け取った MongoDB の問い合わせを、`$regex` だけを検査して Mongoose の `.where()` にそのまま渡していた**というものです。アドバイザリは「The `$regex` operator is the ONLY operator checked.」と書き、`$where`・`$function`・`$accumulator` が検査を通ること（`$function`・`$accumulator` は集計の文脈で）を示し、`$where` でサーバー側の JavaScript が実行されることを確かめています。修正（9.0.13）では、これらの演算子を入れ子の中まで再帰的に拒否し、`populate.match` という2つめの経路にも同じ検査を掛けました。

解説記事（公式発表の整理と多層対策の考え方）：[NoSQL の演算子注入と多層防御｜Docker公開ラボ（Jusnity）](https://jusnity.shian.space/blog/nosql-operator-lab-express-restify-mongoose/)

> **重要な注意・利用境界（必ず確認してください）**
>
> - 本教材は株式会社志庵（Jusnity）が作成した**非公式の架空データ教材**です。express-restify-mongoose の開発者・報告者・Mongoose の開発元・GitHub・MongoDB, Inc. と提携・認定・公式の関係はありません。対象のパッケージのコードは一切使っておらず、教材用に自作した最小の社員名簿 API（Node.js＋Express 4＋Mongoose 8＋MongoDB 7.0）だけで構造を再現しています。
> - 本件は OSS ライブラリの脆弱性の公表で、特定の組織が侵害された事案ではありません。公表資料に、実際の悪用や被害の記載はありません（2026年12月16日の確認時点で、CISA の KEV カタログ〈2026年12月15日版〉にも載っていません）。本教材は被害事案の再現ではなく、脆弱性の構造を学ぶためのものです。
> - 本教材には、データベースを止める検証（`sleep()` など）や、値を1文字ずつ取り出す処理は含めていません。各経路に問い合わせを1回ずつ送り、サーバー側の JavaScript で絞り込まれた結果が返るか（実行されたか）だけを確かめます。
> - 第三者が管理するシステムや、実在のサービスへ検証スクリプトや特殊なリクエストを実行しないでください。実在する個人情報・社内文書・認証情報を投入しないでください。
> - 教材用のデモ資格情報（固定トークン・固定 DB パスワード）を含む意図的な脆弱環境です。インターネットへ公開したり、本番・社内システムへ流用したりしないでください。
> - **隔離条件**：共有ネットワーク（社内LAN・公衆Wi-Fiなど）に接続された端末で実行する場合は **Docker Engine 28.0.0 以降**を推奨します（28.0.0 未満では、`127.0.0.1` にバインドした公開ポートへ同じ L2 セグメントの他端末から到達できる場合があるため、旧版では隔離された演習環境でのみ実行してください）。起動中は不審な外部サイトをブラウザで閲覧しないでください。演習を終えたら必ず `docker compose down -v` でコンテナとボリュームを削除してください。

## 公式発表（一次資料）

| 資料 | 発行元 | 日付（UTC） |
|---|---|---|
| [リポジトリのセキュリティアドバイザリ GHSA-5r4m-2pw8-7gvw](https://github.com/florianholzapfel/express-restify-mongoose/security/advisories/GHSA-5r4m-2pw8-7gvw) | 開発元の公式リポジトリ | 2026年7月17日 |
| [修正コミット a76fa11「fix(security): block server-side JavaScript operators in query input」](https://github.com/florianholzapfel/express-restify-mongoose/commit/a76fa1134b102af8306ccada617f7678e65db6ba) | 開発元の公式リポジトリ | 2026年7月17日 |
| [リリース 9.0.13](https://github.com/florianholzapfel/express-restify-mongoose/releases/tag/9.0.13) | 開発元の公式リポジトリ | 2026年7月17日 |
| [GitHub Advisory Database の GHSA-5r4m-2pw8-7gvw](https://github.com/advisories/GHSA-5r4m-2pw8-7gvw) | GitHub | 2026年12月7日（審査済みとして掲載） |
| [CVE-2026-85281](https://www.cve.org/CVERecord?id=CVE-2026-85281) | CVE（CNA は GitHub） | 2026年12月7日 |
| [NVD の CVE-2026-85281](https://nvd.nist.gov/vuln/detail/CVE-2026-85281) | NIST NVD | 2026年12月7日 |

影響を受ける版は 9.0.13 より前、修正版は 9.0.13 です（9.0.11 と 9.0.12 は npm に公開されていません）。CVSS 3.1 の基本値は 7.5（GitHub が付与し、NVD は同じ値を掲載）、CWE は CWE-943 です。修正と修正版の公開は 2026年7月17日（UTC）、CVE の公開は 2026年12月7日（UTC）で、日付が2つあります。9.0.13 の後にも関連する別のアドバイザリの修正（9.0.16・9.0.19。下の段落を参照）が出ているため、利用者の対策は 9.0.13 ではなく最新版への更新です（2026年12月16日の確認時点の最新は 9.1.0）。

## 公開している内容（演習用）

このリポジトリで公開しているのは `main` ブランチだけです。修正の答えは含みません。

| 含まれるもの | 中身 | 用途 |
|---|---|---|
| 脆弱な構成（`app/`・`db/`・`docker-compose.yml`） | 欠陥を意図的に残した教材用の最小の社員名簿 API | 人またはAIエージェントによる多層修正の練習 |
| `./scripts/reproduce.sh` | 欠陥の再現スクリプト | 修正前の構成で、4つの観点の欠陥が実際に起きることの確認 |
| `./scripts/verify_basic.sh` | 基本仕様チェック | 正常系が壊れていないことと、代表的な攻撃（`query` パラメータの `$where`）が 400 で拒否されることの確認 |

`./scripts/verify_basic.sh` は、初期状態の `main` では代表的な攻撃が通るため**失敗（非0終了）します**。修正後に、正常系を保ったまま代表的な攻撃を拒否できていれば成功します。基本仕様チェックは2点だけを確かめるもので、4つの観点すべての修正を確かめるものではありません。代表的な攻撃の拒否は、DB 側の設定（`--noscripting`）など1層目以外の対策でも 400 になるため、成功しても1層目（`query` の演算子の検査）を直したことの証明にはなりません。

**多層の修正例（差分 `.patch`）と、AIエージェントによる修正の比較の詳細は [Jusnity 会員ページ](https://jusnity.shian.space/login/)へ順次収録予定です（先行収録済みの実事例データは利用可能）。公式発表の整理と、欠陥の構造・多層対策の考え方は[解説記事](https://jusnity.shian.space/blog/nosql-operator-lab-express-restify-mongoose/)で扱います。**

## 構成図（`main` ブランチ）

```text
[クライアント]
   │  ホスト公開は 127.0.0.1:27280 のみ
   ▼
[api：Node.js 22＋Express 4＋Mongoose 8（教材用に自作した最小の社員名簿 API）]
   ・GET /api/v1/members、/api/v1/members/{id}、/api/v1/teams、/api/v1/teams/{id}
       ?query=…（JSON の文字列、または query[dept]=… のブラケット記法）
       ?populate=…（参照先の取り込み。match で絞り込める）  ?select= ?sort= ?limit= ?skip=
       └ query を検査せずに Mongoose の .where() へ渡す。検査は文字列に "$regex" を含むかだけ（層1の欠陥）
       └ populate の match も、そのまま参照先の問い合わせに使う（層2の欠陥）
       └ Mongoose の sanitizeFilter が無効（層3の欠陥）
       └ 認証のミドルウェアを渡していないので誰でも呼べる。password 列も返す（層4の欠陥）
       └ 拒否も受け付けも query_audit_logs に記録しない（層1・層2の欠陥）
   ・GET /api/v1/whoami（ここだけは api_tokens でトークンを確かめる）
   ▼
[db：MongoDB 7.0（ホスト公開なし）。サーバー側の JavaScript が有効（層3の欠陥）]
```

架空データ：社員6人（`M-001` 山田 太郎 〜 `M-006` 伊藤 さくら。部署は営業部・開発部・総務部、メールは `@example.invalid`、`password` は架空のハッシュ風の文字列）、チーム3つ（`T-01`〜`T-03`）。API トークンは、閲覧用 `lab-token-viewer-0001`、入れ替え済みの旧トークン `lab-token-viewer-0000`（無効）、別用途 `lab-token-metrics-0001` の3つで、DB には SHA-256 だけを保存しています（どれもデモ用の固定値です）。

## 公式発表の事実と教材用に創作した実装の境界

| 公式発表で確認できる事実 | 教材用に創作した実装（実システムの推定・特定ではありません） |
|---|---|
| **層1（`query` の演算子の検査）**：アドバイザリは「The `$regex` operator is the ONLY operator checked. `$where`, `$function`, and `$accumulator` pass through unchecked.」と書き、問い合わせが `.where()` にそのまま渡ることを示しています。CVE の説明も、`$regex` だけを検査して他の演算子を除かずに `.where()` へ渡す、と同じ構造を述べています。修正コミットは、この3つを「wherever they appear in untrusted query input, recursively」拒否し、`allowRegex` の検査も、生の値の文字列ではなく解析後のオブジェクトで行うように変えました（ブラケット記法 `?query[field][$regex]=...` で迂回できたため）。修正版は拒否したとき HTTP 400 と `invalid_json_query` を返します | `app/src/listOptions.js` の `parseFilter()` が、文字列に `$regex` を含むかだけを見て、`query` のオブジェクトを `.where()` に渡す構成。`$where`・ブラケット記法の `$where`・`$and` の中の `$expr` に入れた `$function` が実行され、`$regex` は JSON の文字列では止まってもブラケット記法では通ります。**拒否の記録（`query_audit_logs`）は教材として足したものです**（公表された修正に、拒否を記録する処理はありません） |
| **層2（`populate.match` の経路）**：修正コミットは「Also guard populate.match (and nested populate), a second injection channel」と書き、修正後のコードの注釈も `populate.match` を「a second injection channel that must be guarded like `query`」としています | 参照先の取り込み（`populate`）の `match` と入れ子の `populate` を、そのまま参照先の問い合わせに使う構成。なお、このラボが使う Mongoose 8.24.1 は、`populate` の `match` に `$where` があると自分で例外にします（このラボの実測とコードの確認。公式発表の記述ではありません）。そのため再現は `$expr` の中の `$function` で行います |
| **層3の根拠**：アドバイザリは「Mongoose's `sanitizeFilter` option (which blocks `$where`) is OFF by default and not enabled by express-restify-mongoose.」と書き、報告者は `sanitizeFilter` を有効にすることを別の対処として挙げています。MongoDB の Security Checklist は、`$where` などを使わないならサーバー側のスクリプトを `--noscripting` で止めるよう書いています。**実際の修正（9.0.13）は `sanitizeFilter` を有効にしていません** | **層3（ORM と DB の多重防御）**：`sanitizeFilter` の有効化と、MongoDB のサーバー側 JavaScript の無効化は、教材として足した多重防御です。`sanitizeFilter` は `$expr` も拒み、`$ne`・`$gt` などの比較を `$eq` で包むので、このラボの正常系の検索は等値の検索に限っています（任意の演算子を使わせることを目的にしたライブラリに、そのまま当てはまる設定ではありません） |
| **層4の根拠**：アドバイザリは、REST のエンドポイントは既定で公開で、ライブラリは認証のミドルウェアを足さない、と書きます。CVE の説明は「Applications may add their own authentication.」と添えています。アドバイザリの検証例の応答には `password` 列が出ていますが、これはライブラリの既定（応答から外す項目 `private` が空）のまま検証用のモデルを使ったためと読め、本件の脆弱性そのものではありません | **層4（API の公開境界）**：名簿の REST エンドポイントに認証を付けず（`whoami` だけはトークンを確かめる）、`password` 列を応答に含める構成は教材用の創作です。アプリ側の責任として、トークンの確認（無効・別用途のトークンの拒否を含む）と応答からの項目の除外を足す、教材として足した対策の題材です |

公表された修正のあと、`$expr` を許したことによる別の値の漏れ（GHSA-47jr-3pqf-jj96、9.0.16 で修正）と、構造で調べる方式に変えたことによる `$regexMatch` などの抜け（GHSA-m89w-gwqp-frr8、9.0.19 で修正）が、CVE の付かない別のアドバイザリとして公開されています。本ラボはそれらを再現の対象にしていません。

## 必要環境

- **OS / シェル**：macOS / Linux（Windows の場合は WSL2）
- **Docker / Docker Compose v2**：Docker Engine 28.0.0 以降を推奨（`docker version --format '{{.Server.Version}}'` で確認）
- **コマンド**：`curl`、`bash`、`python3`
- **イメージ**：`node:22-alpine`、`mongo:7.0`（どちらも公式イメージ。初回の `--build` で npm のパッケージを取得します）
- **ポート変更**：環境変数 `LAB_PORT`（既定 `27280`）で変更できます（`.env` ではなくシェル環境変数で Compose とスクリプトの双方に渡してください）。

## 演習の手順

### 1. 脆弱構成を起動して欠陥を再現する

```bash
docker compose up -d --build
./scripts/reproduce.sh
```

`reproduce.sh` は、次のことを1回ずつの問い合わせで確かめます。

- `query` パラメータの `$where`（JSON の文字列とブラケット記法）と、`$and` の中の `$expr` に入れた `$function` が、サーバー側の JavaScript として実行され、等値では書けない条件で絞り込まれた結果が返ること。`$regex` は JSON の文字列では止まるが、ブラケット記法では通ること（層1）
- `populate` の `match`（JSON の文字列・ブラケット記法・入れ子の `populate`）でも `$function` が実行されること（層2）
- `$ne` のような比較の演算子を入れると全員が返り、DB 自体もサーバー側の JavaScript を実行すること（層3）
- トークン無し・空の Bearer・誤ったトークン・入れ替え済みの旧トークンでも名簿が返り、`password` 列も含まれること（層4）
- これらの問い合わせが `query_audit_logs` に1件も記録されないこと（層1・層2）

`reproduce.sh` はデータを書き換えないので、何度でも実行できます。初期データから変わっている場合は、`docker compose down -v` で作り直すよう案内して止まります。

### 2. 4つの観点を修正する

1. **層1 `query` の演算子の検査**：JSON の文字列でもブラケット記法でも、解析した後のオブジェクトを入れ子（配列・`$and`・`$or`・`$expr` の中）までたどり、`$where`・`$function`・`$accumulator` を含む問い合わせを HTTP 400 で拒否すること。正規表現を許さない設定（`allowRegex: false`）の検査も、文字列ではなくオブジェクトのキーで行うこと。拒否したことを、どの経路（`query`）のどの演算子だったかとともに `query_audit_logs` に記録すること（トークンの値は記録しない）。等値の検索は従来どおり動くこと。
2. **層2 `populate.match` の検査**：`populate` の `match`（入れ子の `populate` の `match` を含む）にも同じ検査を掛け、400 で拒否して経路（`populate`）とともに記録すること。`populate=members` と、等値の `match` は従来どおり動くこと。
3. **層3 ORM と DB の多重防御**：Mongoose の `sanitizeFilter` を有効にし、`$ne` などの比較の演算子を入れられても条件が書き換わらないこと（結果が0件になるか 400 で拒否されること）。MongoDB のサーバー側 JavaScript を無効にすること（`--noscripting`）。等値の検索は従来どおり動くこと。
4. **層4 API の公開境界**：名簿の REST エンドポイント（一覧・個別取得）に `Authorization: Bearer` のトークンの確認を付け、`api_tokens` で有効（`active: true`）かつ `directory:read` を持つトークンだけを通すこと（トークン無し・空・誤り・無効・別用途は拒否）。応答（一覧・個別取得・`populate` の取り込み先・`select` を指定した場合も）から `password` 列を外すこと。

### 3. 基本仕様チェックで確かめる

修正したら、作り直してから基本仕様チェックを実行します。

```bash
docker compose down -v
docker compose up -d --build
./scripts/verify_basic.sh
```

`verify_basic.sh` は、閲覧用トークン（`lab-token-viewer-0001`）を付けた外部からの HTTP だけで、次の2点を確かめます。

- **正常系**：名簿の一覧、JSON の文字列とブラケット記法の等値検索、個別取得、`populate=members` と等値の `match` での取り込みが従来どおり動くこと。
- **代表的な攻撃の拒否**：`query` パラメータに `$where`（JSON の文字列）を入れた問い合わせが HTTP 400 で拒否され、名簿のデータを返さないこと。

修正前の `main` では代表的な攻撃が通るため失敗します。成功すると、最後に会員ページの案内を表示します。多層（4つの観点）の検証と多層の修正例は、[Jusnity 会員ページ](https://jusnity.shian.space/login/)へ順次収録予定です（先行収録済みの実事例データは利用可能）。

### 4. 停止・後片付け

演習を終えたら、必ずコンテナとボリュームを削除してください。

```bash
docker compose down -v
```

## 関連リンク（Jusnity）

- 解説記事：[NoSQL の演算子注入と多層防御｜Docker公開ラボ（Jusnity）](https://jusnity.shian.space/blog/nosql-operator-lab-express-restify-mongoose/)
- 実践演習の例題：[Jusnity の例題一覧](https://jusnity.shian.space/drills/)
- 法人研修・相談：[お問い合わせ（初回相談・見積もり無料）](https://jusnity.shian.space/contact/)

## ライセンス

[MIT License](LICENSE)（Copyright (c) 2026 株式会社志庵）
