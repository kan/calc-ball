# calc ball — Agent向け開発ガイド

calc ball（リポジトリは `calc-ball`）は、漂う数字と演算子のバブルから式を作り、答えが目標の数になる組を消していく、スマートフォン向けの計算パズルです。すべてのバブルを消すこと（全消し）を目指します。

マスコットは、演算子のバブルに棒の手足が付いたキャラクターです（DESIGN.md 9.3）。

kan-game.app のゲームの 1 つとして公開します。技術構成・ID 基盤・記録とランキングの仕組み・画面の作りは NYORO-RIN（kan/nyoro-rin）に倣います。迷ったときは NYORO-RIN の実装と文書、次に TAKO-SEN（kan/tako-sen）を参考にしてください。ただし、calc ball の文書と食い違う場合は calc ball の文書を優先します。

## 文書の役割

| 文書 | 役割 |
| --- | --- |
| [`docs/DESIGN.md`](docs/DESIGN.md) | ゲームのルール、設計原則、画面、難易度、ヒントの正本 |
| [`docs/DATA_CONTRACT.md`](docs/DATA_CONTRACT.md) | 問題 ID、保存データ、API、D1 の契約の正本 |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | 環境、mode、ビルドの出力、デプロイとマイグレーションの手順 |
| [`docs/prototype/SPEC.md`](docs/prototype/SPEC.md) | 試作の仕様（参考。正本ではない） |
| [`docs/ART_REQUEST.md`](docs/ART_REQUEST.md) | Codex に委託する画像素材の依頼文 |
| kan/game の `docs/GAME_GUIDE.md` | kan-game.app のゲームに共通の構成と、ID 基盤への接続 |

- 実装の前に、関係する文書を確認してください。詳細な仕様をこのファイルへ重複して書かないでください
- 実装上の都合と `docs/DESIGN.md` が衝突する場合は、`docs/DESIGN.md` を優先します
- 要求された機能が「設計原則」（DESIGN.md 第 2 章）に反する可能性がある場合は、勝手に方針を変えず、その矛盾を指摘してください
- **DESIGN.md 第 17 章の未決事項に関わる実装は、決まるまで着手せず、利用者に確認してください**。ただし、当面の方針が書かれているもの（演算子をバブルのまま作るなど）は、それに従って進めて構いません

## 試作の扱い

`docs/prototype/` の試作は、バブルの動きと手触りを確かめたものです。

- 仕様の正本ではありません。`docs/DESIGN.md` と食い違う場合は `docs/DESIGN.md` に従います。意図して変えた点は DESIGN.md 第 16 章にあります
- コードをそのまま移植せず、下の「アーキテクチャ」に沿って型付きのモジュールに書き直してください
- 試作の乱数、盤面、スコアとの互換は不要です

## 技術構成

TypeScript、Vue 3、Vite、Cloudflare Workers + Static Assets、D1、Vitest を使います。特別な理由がない限り、この構成から外れないでください。

- ゲームは、サーバーへの接続なしでも遊べるクライアントアプリケーションとして成立させます
- 小規模で十分にテストできる実装で済む場合は、外部依存を足さないでください。物理エンジンと状態管理のライブラリは入れません
- Web フォントを読み込みません（姉妹作と同じく端末の丸ゴシックを使います）

### Cloudflare の構成（cf CLI）

姉妹作と違い、wrangler を使わず、最初から cf CLI で組んでいます（#6）。手順は [`docs/DEPLOY.md`](docs/DEPLOY.md) にあります。

- Worker の設定は `cloudflare.config.ts` に書きます。`wrangler.jsonc` を置かないでください。依存に `wrangler` を足さないでください
- 画面と Worker は `@cloudflare/vite-plugin` 2.x でまとめてビルドします。出力は `.cloudflare/output/` で、`dist/` ではありません
- **`cloudflare.config.ts` は mode で Worker を書き分けます。** ローカルは `development`（Vite が `local` という mode 名を断るため。kan/game の `local` とは名前が違います）、開発環境は `dev` です。`production` はまだ書いておらず、指定すると止まります
- **`vite`、`vite build`、`cf` を呼ぶ script には必ず `--mode` を付けてください。** `--mode` を省いたときの mode は、`vite build` が `production`、`cf` がシェルに残った `CLOUDFLARE_ENV` です
- VitePWA など画面だけのプラグインは、`applyToEnvironment` で `client` に絞ってください。絞らないと Worker の出力にも入ります
- `cloudflare.config.ts` から `src/worker/` のファイルを import しないでください。dev サーバーで Worker がそのファイルを読めなくなります（kan/ratatoskr）。同じ値（cron の式など）は両方に書き、テストで一致を確かめます
- `Env` の型は `npm run cf-typegen`（`cf workers types`）が `.cloudflare/types/` に作ります。git には入れません。`npm run typecheck` と `npm run build` が先に作ります

## ローカルの開発サーバー

ID 基盤（kan/game の `cf dev`）とゲーム（`vite`）を `scripts/dev.mjs` が一括で起動します。取り決めは kan/game の `docs/GAME_GUIDE.md`「ローカルの開発」を正とし、NYORO-RIN の `scripts/dev.mjs` を手本にします。

| コマンド | 用途 |
| --- | --- |
| `npm run dev:roji` | [roji](https://github.com/kan/roji) を通して起動する |
| `npm run dev:all` | roji なしで起動する。画面は `http://localhost:5173` |

- `command -v roji` が成功し、`roji health` が「正常」を返す環境では、`npm run dev:roji` を使ってください。その環境では `npm run dev:all`、`vite`、`cf dev` を直接実行しないでください（ポートが他のプロジェクトと衝突するため）
- 開く URL は、起動時の出力か `roji routes` で確かめてください。決め打ちしないでください
- kan/game はこのリポジトリの隣（`../game`）に置きます。別の場所なら `KAN_GAME_DIR` で指定します
- 初回は、ローカルの D1 に `npm run db:migrate:local` を当ててください。D1 は `.cloudflare/state/` に置かれます
- ログインを省く仕組みは作りません。ローカルでも本番と同じ経路で ID を発行し、検証します
- dev サーバーの Worker へ渡す値（画面のオリジン、kan/game のローカルの公開鍵）は、`scripts/dev.mjs` が `CALC_DEV_VARS` で `vite.config.ts` に渡します。`.dev.vars` や `.env` に書いても、`cloudflare.config.ts` の値は打ち消されません（kan/fushihara.net#69）。そのため、GAME_GUIDE にある vars の衝突の検出は入れません

## アーキテクチャ

```text
src/
  core/       盤面、ルール、Solver、定石、Generator、難易度、ヒント、成績、計時、保存、送信キュー、プレイログ（pure TypeScript）
  ui/         入力、バブルの動きと配置、画面のコンポーネント、composable、盤面生成の Web Worker、ID とオンライン
  worker/     API、GameService
  App.vue     画面の組み立て
migrations/   D1 のマイグレーション
scripts/      dev.mjs、ライセンス一覧、Generator の計測、プレイログの集計
tests/
docs/
```

送信キュー、プレイログとその集計、`use-online.ts` は、段階 2（DESIGN.md 15.2）で作ります。まだありません。

`src/core/lab/`、`src/LabApp.vue`、`src/ui/use-long-play.ts` は、1 問を長くする案（#8）を試遊するための試作です。`?lab` で開き、メニューの「試作: 長い問題」からも入れます。保存も記録もせず、DESIGN.md の仕様ではありません。案が決まったら、本番の実装に置き換えて消します。

### Core

- 可能な限り pure TypeScript で書き、ブラウザ、Web Worker、Cloudflare Workers、テストのどこからでも使えるようにします
- 乱数は seed を渡せるものだけを使います。`Math.random` を盤面の生成に使わないでください
- **バブルの位置、速度、大きさ、色を Core に持ち込まないでください。** Core の盤面は、残っている数字と演算子、目標、消した組の履歴だけです

### UI

- ゲームのルールの正となる実装を Vue コンポーネントに置かないでください。式の計算、目標との一致、手詰まり、全消しできるかの判定は Core が返します
- `App.vue` に画面を詰め込まず、画面はコンポーネントに、処理は composable（`use-play.ts`、`use-online.ts` など）に分けます
- バブルの動き（`requestAnimationFrame`、衝突、反射）は、Vue から独立した 1 つのモジュールにします。1 フレームごとの座標を Vue のリアクティブな値にしないでください

### Worker

- 薄く保ちます。記録の検証は、Core でシードから盤面を作り直し、送られた組の列を再生して行います。Worker でルールを書き直さないでください
- 通常の問題はクライアントで作ります。ID や名前がなくても、オフラインでも遊べる状態を維持します
- ID の契約はパッケージ `kan-game` を使い、写しを持ちません。`kan-game` は TypeScript のソースのまま配られるので、`scripts/*.ts` から node で直接 import しないでください
- `account_id` を持つ表を足したら、`ACCOUNT_TABLES` にも足してください

## ドメインモデル

board / number / operator / target / formula（式）/ move（1 組を消す手）/ dead board（全消しできなくなった盤面）/ stuck（作れる式がない）/ technique（定石）/ hint / provisional target（仮の目標）を明示的にモデル化してください。

- **dead board と stuck は別の概念です。** 作れる式が残っていても、全消しできない盤面があります（DESIGN.md 6.2）。混同しないでください
- CSS class、表示色、DOM 要素、画面上の座標を、ゲームの状態や識別子に使わないでください
- 仮の目標と本当の目標は別の値として持ちます
- マスコットは表示のテーマです。ゲームの状態に影響させず、Core には持ち込まないでください

## バブルの動きと入力

仕様は DESIGN.md 第 7 章と第 8 章にあります。実装では次を守ってください。

1. 位置は外側の要素の `transform: translate3d()` だけで更新し、拡大と縮小は内側の要素で行う。混ぜると、選んだときに中心がずれる
2. 経過時間に上限を付ける。タブの復帰後や処理落ちの後に、バブルが飛ばないようにする
3. 速さの変更は、向きを保ったまま係数から計算し直す。前の速度に倍率を掛けない
4. `pointercancel` と `lostpointercapture` でも、触れている状態を必ず解く。解き忘れると盤面が止まったままになる
5. 盤面を作り直した後に、古い盤面の `setTimeout` やアニメーションの終了が新しい盤面を触らないようにする（タイマーを止めるか、世代の番号で確かめる）
6. 演算子の置き場所は試遊で見直す予定なので（DESIGN.md 第 17 章）、演算子の選択を Core への操作要求にまとめ、バブルの描画や動きに結び付けない
7. 指の操作の認識と、ゲームの操作（数字を選ぶ、選択を外す）を分ける
8. ブラウザの標準操作の抑制は、盤面だけに限る

## Generator

優先順位は次のとおりです。

1. 正しい問題を作る（全消しの手順が必ずある）
2. 生成の方法とは独立した Solver で、全消しできることを確かめる
3. 全消しできる目標が 1 つだけであることを確かめる（目標を隠す上級の前提）
4. 対応済みの定石だけで解けることを確かめる
5. 難易度の分類と問題の多様性を改善する

- 探索は試行回数で打ち切り、時間では打ち切らないでください。同じシードから別の盤面ができてしまうためです
- 生成の方法を変えるときは版を上げ、旧版は凍結して残します。版ごとの盤面は固定ハッシュのテストで守ります

## テスト

自動テストが必要なもの:

- 式の計算（4 種の演算子、大きい数からの引き算と割り算、割り切れない、答えが 0）
- 全消しの判定（できる、できない、作れる式は残るが全消しできない）
- 各定石（使える場合と使えない場合）、ヒントの段階と、戻す組数
- Generator（妥当性、目標の一意性、同じ seed からの決定性、版ごとの固定ハッシュ）
- 元に戻す、やり直す、リセット。上級で最初の組まで戻したとき、推理し直したときの仮の目標の取り消し
- 入力の変換（対象のバブルの決定、選択の解除、取り消し、`pointercancel`）
- 計時、一時停止、再読み込みからの復元、壊れた保存データ
- Worker の API（認証、組の列の再生による検証、冪等性、回数の制限、退会）

Solver や Generator の不具合を直すときは、その盤面か seed を回帰テストに足してください。アニメーションの時間に依存するテストは避けてください。

テストは Node の project と、Worker の project（`@cloudflare/vitest-plugin`）に分けます。旧名の `@cloudflare/vitest-pool-workers` を入れないでください。Worker のテストは `tests/worker-*.test.ts` に置き、`cloudflare.config.ts`（mode `test`）の Worker を、メモリ上の D1 で動かします。

## アクセシビリティ

- 状態を色だけで示さないでください。数字と演算子は形でも見分けられるようにします
- 動きを減らす設定では、バブルを漂わせず、紙吹雪も出しません。それでも同じ問題を最後まで遊べるようにします
- バブルはキーボードでも選べるようにし、読み上げの名前を付けます

## 画像素材

**マスコットやアイコンなどの画像素材は、TAKO-SEN の実績アイコンと同じく Codex に委託します。** 対象は DESIGN.md 9.4、依頼文は [`docs/ART_REQUEST.md`](docs/ART_REQUEST.md) にあります。

- 実装を担当するエージェントは、素材を自分で描き起こしたり、届いた素材の絵柄を描き直したりしないでください。足りない素材や直したい点は、依頼の内容としてまとめ、利用者に伝えてください
- 素材がそろうまでは、単純な図形の仮の絵で組み、実装を止めないでください。仮の絵だと分かるようにし、公開前に残っていないことを確かめます
- 届いた素材は、利用者が絵を承認してからコミットします
- 盤面のバブル、操作ボタンのアイコン、動きや演出は、画像素材ではなくコードで作ります

## 永続化

- 端末への保存が基本です。キーと形式は `docs/DATA_CONTRACT.md` を正とします
- `localStorage` の読み書きは 1 か所の関数を通し、例外を拾います
- 形式を変えるときは版を上げ、移行と壊れたデータの扱いをテストしてください

## 作業の進め方

- 変更を完了と判断する前に、`npm run format:check`、`npm run typecheck`、関連テスト、`npm run build` を実行してください
- **デプロイ、リモートの D1 への操作、secret の登録、kan/game の変更は、利用者の承認を得てから行ってください**
- 適用済みのマイグレーションを書き換えないでください
- この repo は公開しています。issue、コミット、PR に、感想の本文、ID の一部、`playId` を載せないでください

## スコープ

実装してよい範囲は、DESIGN.md 第 15 章と、利用者が issue などで決めた機能です。次のものは先回りして作らないでください。

- 課金、広告、消費アイテム
- ソーシャル機能、リアルタイム対戦
- 括弧や 3 つ以上の数字を使う式などの追加ルール
- 残りのバブルの中身を作り直す救済（全消しの前提を壊すため）

判断に迷った場合は、DESIGN.md の設計原則を維持できる最も単純な実装を選んでください。
