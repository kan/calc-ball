# calc ball — 問題・履歴データ契約

**状態: 下書き（2026-12-17）。** ゲームのルールの正本は [`DESIGN.md`](./DESIGN.md) です。仕組みは NYORO-RIN（kan/nyoro-rin の `docs/DATA_CONTRACT.md`）に倣い、違う点と calc ball に固有の形式を書きます。

API と D1 の節は段階 2（DESIGN.md 15.2）で使います。**問題 ID、シードコード、組の列の形式は、段階 1 の端末の保存から使うので、先に決めます。**

## 盤面の表現

組数を `n` とします。

- `numbers`: 長さ `2n` の整数の配列。昇順。値は 1〜60
- `operators`: 長さ 4 の配列。`+`、`−`、`×`、`÷` の順に、それぞれの個数。合計は `n`
- `target`: 本当の目標。6〜15
- バブルの番号: 数字は `numbers` の添字（`0`〜`2n − 1`）。演算子は `2n` から、`+`、`−`、`×`、`÷` の順に並べる

保存データと Core では、この番号でバブルを指します。画面上の座標や DOM 要素を識別子にしません。

## 組の表現

消した 1 組を `[大きい数の番号, 演算子の番号, 小さい数の番号]` で表します。同じ値なら、番号の小さい方を先にします。

答えは、足し算とかけ算はそのまま、引き算と割り算は大きい数から計算します。割り切れない割り算は組になりません。

組の列を先頭から当てると、盤面を再現できます。

## 問題の同一性と再現

- シードコードは `CALC:<generatorVersion>:<difficulty>:<seed>`（案）。`difficulty` は `easy`・`normal`・`hard`、`seed` は 1〜128 UTF-16 コード単位で、URI エンコードして埋め込む。目標は含めない
- 最初の Generator の版は `c1`。版を足しても既存の版の生成処理は変えない
- 問題 ID は `p1:<SHA-256 hex>`。UTF-8 の `JSON.stringify(["p1", generatorVersion, target, numbers, operators])` から作る。シードと難易度は含めない
- 問題 ID を作る前に、値域と、全消しできる目標が 1 つだけであることを検証する
- モード（ふつう、仮の答え）は問題ではなく試行の属性。同じ問題をどちらのモードでも遊べる

## ローカル保存

| キー | 内容 |
| --- | --- |
| `calc-ball.current-game.v1` | プレイ中の問題と状態 |
| `calc-ball.results.v1` | クリア履歴 |
| `calc-ball.settings.v1` | 設定 |
| `calc-ball.choice.v1` | 新しい問題の難易度（ランダムを含む）とモードの選択 |
| `calc-ball.user-id` | 匿名のローカルユーザー ID（認証情報ではない） |
| `calc-ball.tutorial.v1` | 遊び方を見たか |

段階 2 で、送信キュー、プレイログ、感想、ID とプロフィールの写しのキーを、NYORO-RIN と同じ形で足します。

プレイ中の状態:

```json
{
  "version": 1,
  "puzzle": {
    "seedCode": "CALC:c1:easy:...",
    "generatorVersion": "c1",
    "difficulty": "easy",
    "target": 10,
    "numbers": [1, 2, 3],
    "operators": [3, 2, 1, 2]
  },
  "mode": "normal",
  "provisionalTarget": null,
  "revealed": false,
  "moves": [[15, 19, 4]],
  "redo": [],
  "timer": { "status": "ready", "elapsedMs": 0 },
  "playId": "UUID",
  "startedAt": 0,
  "hintsUsed": 0,
  "maxHintStage": 0,
  "undoCount": 0,
  "resetCount": 0
}
```

（`numbers` は途中を省いた例です。）

- `mode` は `normal` か `provisional`。`provisional` では、`revealed` が偽で `moves` が空のとき `provisionalTarget` は `null`、1 組以上消したら最初の組の答え
- 「推理し直す」は `moves` を空にして `provisionalTarget` を `null` に戻し、`resetCount` を 1 増やす。計時、ヒントの記録、`playId` は引き継ぐ。消した組は `redo` に移す
- `revealed` は「答えを見る」を使ったか。真なら、以後の目標は `target`
- `timer.status` は `ready` か `finished`。計時中は `ready` として保存し、再読み込みでは READY から再開する
- 選択中のバブル、位置、速度は保存しない
- 読み込み時は、構造と値域、`moves` を当てられること、仮の目標との整合、全部消えたことと `finished` の一致を確かめる。壊れた値は退避し、新しい問題で始める

設定は `{ motion, sound, haptics }` とします。`motion` は `0`・`1`・`1.5`・`2.5`・`4` のどれかです。保存がなければ、動きを減らす設定の端末では `0`、ほかは `1.5` とします。

## API（段階 2）

共通の規則（`Origin`、`Cache-Control: no-store`、エラーの形、回数の制限、ID の Cookie の検証）は、kan/game の `docs/GAME_GUIDE.md`「Worker の API」に従います。

| API | 認証 | 内容 |
| --- | --- | --- |
| `/api/id/*` | — | ID 基盤へそのまま中継する |
| `GET /api/profile`、`POST /api/profile` | ID | プレイヤー名と公開への同意 |
| `GET /api/plays`、`POST /api/plays` | ID | 完了記録の一覧と登録 |
| `GET /api/leaderboards/:puzzleId?mode=normal\|provisional` | 不要 | 問題別ランキング |
| `GET /api/next-puzzle?difficulty=&mode=` | ID | 次の問題の候補 |
| `POST /api/play-logs` | ID | 試行 1 回分のプレイログ |
| `POST /api/feedback` | ID | 感想 |

### `POST /api/plays`

```json
{
  "playId": "UUID",
  "puzzleId": "p1:...",
  "seedCode": "CALC:c1:easy:...",
  "generatorVersion": "c1",
  "difficulty": "easy",
  "mode": "normal",
  "revealed": false,
  "startedAt": 0,
  "completedAt": 0,
  "elapsedSeconds": 0,
  "hintsUsed": 0,
  "maxHintStage": 0,
  "undoCount": 0,
  "resetCount": 0,
  "moves": [[15, 19, 4]]
}
```

サーバーは次を確かめます。

1. 形式と値域
2. シードコードから作り直した盤面の問題 ID が `puzzleId` と一致すること
3. `moves` を先頭から当てると、すべての組の答えが目標と一致し、バブルが 1 つも残らないこと

- 時間、ヒント、戻した回数、モードは端末の申告値。組の列は Solver でも作れるので、実際に遊んだかどうかは確かめられない
- 保存済みの `playId` の再送は、作り直さずに答える。新しい記録だけ、盤面を作り直す前に回数を数える（60 秒に 10 件）

### 問題別ランキング

- 各プレイヤーの、その問題の**最初のクリア 1 件**だけを、遊んだモードのランキングに載せる。ふつうモードで目標を知った後に、仮の答えモードで上位を取れないようにするため
- 公開の応答に、ID、`playId`、`moves`、目標を含めない
- `GET /api/next-puzzle` は、どちらのモードでも、本人がクリアした問題を候補から外す。候補の応答に目標を含めない

### 退会

`GameService.deleteAccount` で、`deleted_accounts` への記録と、`ACCOUNT_TABLES` の表からの削除を 1 つの `batch` で行います。

## D1（段階 2）

`completed_plays`、`profiles`、`first_ranked_plays`（`mode` を持つ。主キーは `(account_id, puzzle_id)`）、`deleted_accounts`、`rate_limits`、`play_logs`、`feedback` を作ります。列の詳細はマイグレーションを正とします。

## 回帰テストにする境界条件

1. 同じ版、目標、数字、演算子から同じ問題 ID を得る。シード、難易度、モードでは変わらない
2. `c1` のシードコードは、版を足した後も同じ盤面に復元できる
3. 3 と 13 と `−` は、どの順に選んでも同じ組になる。割り切れない割り算と、答えが 0 の引き算は、どの目標でも消えない
4. 作れる式が残るが全消しできない盤面を、全消しできないと判定する
5. 仮の答えモードで最初の組まで戻すか「推理し直す」を選ぶと、仮の目標が `null` に戻る。やり直すと同じ値に戻る
6. 組の列の順番が違っても、全部消えれば受け付ける。1 つでも残る列、同じバブルを 2 度使う列は断る
7. 同じ `playId` の再送は重複しない。違う内容は上書きしない
8. 壊れた保存データからでもゲームを始められる
9. ID がなくても、オフラインでも、遊んで保存できる
