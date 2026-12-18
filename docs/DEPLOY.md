# calc ball — デプロイの手順

calc ball の画面と Worker を Cloudflare へ出す手順です。設定は `cloudflare.config.ts` にあり、cf CLI（`cf`）でデプロイ、D1 の操作、型の生成をします。wrangler は使いません。

**デプロイ、リモートの D1 への操作、secret の登録、kan/game の変更は、利用者の承認を得てから行います。**

## 環境

| mode | Worker | ホスト | D1 | ID 基盤（`ID` binding） |
| --- | --- | --- | --- | --- |
| `development`（`test` と mode なしも同じ） | `calc-local` | `localhost`（`npm run dev:*`） | `calc-local`（ID は `00000000-0000-4000-8000-000000000000`） | `kan-game-local` |
| `dev` | `calc-dev` | `calc-dev.kan-game.app` | `calc-dev`（`b9944284-e475-4ed2-b7ee-85d2049b87d0`） | `kan-game-dev` |
| `production` | 未定 | 未定（DESIGN.md 第 17 章） | 未作成 | `kan-game` |

- `production` は公開のときに書きます。今は、指定すると `cloudflare.config.ts` が例外を投げます
- 開発環境に届く経路は Custom Domain だけです。`workers.dev` と preview URL は閉じています
- 開発環境の画面には `X-Robots-Tag: noindex` が付きます（`public/_headers`）
- secret はまだありません。`bindings.secret()` を足したら、最初のデプロイで `cf deploy --secrets-file <ファイル>` で渡します。宣言した secret が無いと、デプロイが止まります

## mode の選ばれ方

`cloudflare.config.ts` は関数で、mode を受け取って Worker を返します。

- `vite` と `vite build` は Vite の mode を渡します。既定は `vite` が `development`、`vite build` が `production` です
- `cf` は `--mode` の値を使います。省くと、シェルに残った `CLOUDFLARE_ENV` を mode として読みます（kan/game#23）
- Vitest（`@cloudflare/vitest-plugin`）は `test` を渡します
- ローカルの mode 名を `local` にできないのは、Vite が `.env.local` と紛れる名前を断るためです

**package.json の script は、どれも `--mode` を付けています。** 手で `cf` や `vite build` を実行するときも付けてください。

## ビルドの出力

`@cloudflare/vite-plugin` 2.x が、画面と Worker を `.cloudflare/output/v1/` に書き出します。

| パス | 中身 |
| --- | --- |
| `workers/default/assets/` | 画面（Static Assets）。Service Worker と `licenses.json` もここに入る |
| `workers/default/bundle/` | Worker |
| `workers/default/worker.config.json` | ビルドした mode の設定。`cf deploy --prebuilt` はこれを上げる |

ビルドした mode の設定は、出力に書き込まれます。**`npm run build`（`development`）の出力を、そのまま `cf deploy --prebuilt` で上げないでください。** `deploy:dev` は自分で `--mode dev` のビルドからやり直します。

## 開発環境へ出す

```sh
npm run deploy:dev
```

次の順に実行されます。

1. `npm run build:dev`: 型を作り、型検査し、`--mode dev` でビルドし、Service Worker のライセンス一覧を確かめる
2. `npm run db:migrate:dev`: `calc-dev` に未適用のマイグレーションを当てる
3. `cf deploy --prebuilt --mode dev --no-provision`: ビルドした出力を上げる。`--no-provision` で、足りないリソースを自動で作らせず、失敗させる

出した後に確かめること:

- `https://calc-dev.kan-game.app` で問題を解ける
- 応答に `X-Robots-Tag: noindex` が付く
- `POST /api/id/session` が 200 を返し、ID が発行される（画面を開くと呼ばれる）

## マイグレーション

```sh
npm run db:migrate:local   # ローカル（.cloudflare/state/）
npm run db:migrate:dev     # 開発環境
```

- `cf d1 migrations apply` は、D1 を名前ではなく ID で受け取ります。ID は `cloudflare.config.ts` と `package.json` の両方にあり、一致を `tests/cloudflare-config.test.ts` で確かめています
- `--local` を付けないとリモートに当たります
- 適用済みのマイグレーションは書き換えず、新しい番号のファイルを足します

## 最初に開発環境を作ったときの手順（2026-12-18）

記録として残します。本番を作るときも同じ順にします。

1. D1 を作る: `npx cf d1 create --name calc-dev`。返った ID を `cloudflare.config.ts` の mode `dev` と、`package.json` の `db:migrate:dev` に書く
2. `npm run deploy:dev` で Worker を出す
3. kan/game の `cloudflare.config.ts` の mode `dev` を変える。`allowedOrigins` に `https://calc-dev.kan-game.app` を、`games` に `GAME_CALC: "calc-dev"` を足す。kan/game の `npm run deploy:dev` で出す。**2 と 3 の順番を逆にしない。** binding の先の Worker が無いと、kan/game のデプロイか退会の処理が失敗する
4. 開発環境のポータル（`https://dev.kan-game.app/account`）で退会し、`calc-dev` の `deleted_accounts` に行が入ることを確かめる

   ```sh
   npx cf d1 query b9944284-e475-4ed2-b7ee-85d2049b87d0 --sql "SELECT COUNT(*) FROM deleted_accounts"
   ```

## 鍵の入れ替え

`ID_PUBLIC_KEYS` は kan/game の公開鍵の写しです。kan/game が鍵を入れ替えるときは、kan/game の `docs/ID_DESIGN.md`「鍵の管理」に従い、新しい一覧を `cloudflare.config.ts` に写して出し直します。
