# calc ball — 問題・履歴データ契約

**状態: 下書き（2026-12-17）。** ゲームのルールの正本は [`DESIGN.md`](./DESIGN.md) です。仕組みは NYORO-RIN（kan/nyoro-rin の `docs/DATA_CONTRACT.md`）に倣い、違う点と calc ball に固有の形式を書きます。

API と D1 の節は段階 2（DESIGN.md 15.2）で使います。**問題 ID、シードコード、組の列の形式は、段階 1 の端末の保存から使うので、先に決めます。**

## 盤面の表現

組数を `n` とします。

- `numbers`: 長さ `2n` の整数の配列。昇順。値は 1〜60
- `operators`: 長さ 4 の配列。`+`、`−`、`×`、`÷` の順に、それぞれの個数。合計は `n`
- `target`: 本当の目標。6〜20。Generator の版が `c3` までの盤面では 6〜15
- バブルの番号: 数字は `numbers` の添字（`0`〜`2n − 1`）。演算子は `2n` から、`+`、`−`、`×`、`÷` の順に並べる

保存データと Core では、この番号でバブルを指します。画面上の座標や DOM 要素を識別子にしません。

### 補充

補充（DESIGN.md 3.1）を使う盤面だけが、`refill` を持ちます。すべてのバブルを始めから出す盤面には、`refill` の項目自体を置きません。

- `refill.capacity`: 最初から盤面にある個数。3 の倍数で、全部の個数より少ない
- `refill.order`: すべてのバブルの番号を、出る順に並べた配列。先頭の `capacity` 個は始めから出ている。残りが控えで、1 組消すごとに先頭から 3 個ずつ出る
- 同じ数字どうし、同じ演算子どうしは、`order` の中で番号の小さい方を先にする。中身が同じ盤面を、1 通りの形で表すため

どのバブルが盤面に出ているかは、`order` と消した組の数から決まります。別の項目としては保存しません。

## 組の表現

消した 1 組を `[大きい数の番号, 演算子の番号, 小さい数の番号]` で表します。同じ値なら、番号の小さい方を先にします。

答えは、足し算とかけ算はそのまま、引き算と割り算は大きい数から計算します。割り切れない割り算は組になりません。

組の列を先頭から当てると、盤面を再現できます。`refill` を持つ盤面では、`i` 番目（0 から数える）の組は、`order` の先頭から `capacity + 3i` 個までのバブルだけを使えます。

## 問題の同一性と再現

- シードコードは `CALC:<generatorVersion>:<difficulty>:<seed>`（案）。`difficulty` は `easy`・`normal`・`hard`、`seed` は 1〜128 UTF-16 コード単位で、URI エンコードして埋め込む。目標は含めない
- Generator の版は、作れる難易度が決まっている。新しい問題は、難易度ごとに次の版で作る。版が作れない難易度のシードコード（`CALC:c2:hard:...` など）は断る

  | 版 | 作れる難易度 | 新しい問題に使う難易度 |
  | --- | --- | --- |
  | `c1` | `easy`（6 組）、`normal`（12 組）、`hard`（12 組）。どれも補充なし | なし |
  | `c2` | `easy`（12 組）、`normal`（18 組）。どちらも盤面に 24 個 | `normal` |
  | `c3` | `easy`（10 組）、`hard`（24 組）。どちらも盤面に 24 個 | `easy` |
  | `c4` | `hard`（24 組、盤面に 24 個、目標は 6〜20） | なし |
  | `c5` | `hard`（`c4` と同じ大きさと目標で、`×` と `÷` が多い） | なし |
  | `c6` | `hard`（30 組、盤面に 24 個、目標は 6〜20 で隠さない） | なし |
  | `c7` | `hard`（24 組、盤面に 24 個、目標は 6〜20 で隠さない） | `hard` |

- 版を足しても既存の版の生成処理は変えない
- 問題 ID は `p1:<SHA-256 hex>`。UTF-8 の `JSON.stringify(["p1", generatorVersion, target, numbers, operators])` から作る。`refill` を持つ盤面では、配列の末尾に `capacity` と `order` をこの順に足す。シードと難易度は含めない
- 問題 ID を作る前に、値域、全消しできる目標が 1 つだけであること、`refill` があれば出る順番を守っても全消しできることを検証する
- 目標を隠すかどうかは、版と難易度で決まる（`c5` までの `hard` だけが隠す）。別の項目としては保存せず、送りもしない

## ローカル保存

| キー | 内容 |
| --- | --- |
| `calc-ball.current-game.v1` | プレイ中の問題と状態 |
| `calc-ball.results.v1` | クリア履歴 |
| `calc-ball.settings.v1` | 設定 |
| `calc-ball.choice.v1` | 新しい問題の難易度の選択（ランダムを含む） |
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
  "resetCount": 0,
  "missCount": 0
}
```

（`numbers` は途中を省いた例です。）

`refill` を持つ盤面では、`puzzle` に `"refill": { "capacity": 24, "order": [...] }` を足します。補充を足す前に保存したデータは、形が変わらず、そのまま読めます。そのため `version` は上げず、キーも変えません。

- `provisionalTarget` は、目標を隠す盤面で `revealed` が偽のとき、1 組以上消していれば最初の組の答え。それ以外は `null`
- 「推理し直す」は `moves` を空にして `provisionalTarget` を `null` に戻し、`resetCount` を 1 増やす。計時、ヒントの記録、`playId` は引き継ぐ。消した組は `redo` に移す
- `revealed` は「答えを見る」を使ったか。真なら、以後の目標は `target`。目標を隠さない盤面では常に偽
- `timer.status` は `ready` か `finished`。計時中は `ready` として保存し、再読み込みでは READY から再開する
- `missCount` は計算ミスの回数（DESIGN.md 15.4）。クリア履歴の完了した記録にも持つ。回数を数える前に始めた記録には項目がなく、そのまま読んで、途中からも数えない。`version` は上げない
- スコアは保存しない。時間、ヒント、計算ミスの回数から計算する。`missCount` がない記録にはスコアを出さない
- 選択中のバブル、位置、速度は保存しない
- 読み込み時は次の点を確かめる。壊れた値は退避し、新しい問題で始める
  - 構造と値域
  - 版と難易度に合う組数、`capacity`
  - `moves` を当てられること
  - 仮の目標との整合
  - 全部消えたことと `finished` の一致

設定は `{ motion, sound, haptics }` とします。`motion` は `0`・`1`・`1.5`・`2.5`・`4` のどれかです。保存がなければ、動きを減らす設定の端末では `0`、ほかは `1.5` とします。

## API（段階 2）

共通の規則（`Origin`、`Cache-Control: no-store`、エラーの形、回数の制限、ID の Cookie の検証）は、kan/game の `docs/GAME_GUIDE.md`「Worker の API」に従います。

| API | 認証 | 内容 |
| --- | --- | --- |
| `/api/id/*` | — | ID 基盤へそのまま中継する |
| `GET /api/profile`、`POST /api/profile` | ID | プレイヤー名と公開への同意 |
| `GET /api/plays`、`POST /api/plays` | ID | 完了記録の一覧と登録 |
| `GET /api/leaderboards/:puzzleId` | 不要 | 問題別ランキング |
| `GET /api/next-puzzle?difficulty=` | ID | 次の問題の候補 |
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
  "revealed": false,
  "startedAt": 0,
  "completedAt": 0,
  "elapsedSeconds": 0,
  "hintsUsed": 0,
  "maxHintStage": 0,
  "undoCount": 0,
  "resetCount": 0,
  "missCount": 0,
  "moves": [[15, 19, 4]]
}
```

サーバーは次を確かめます。

1. 形式と値域
2. シードコードから作り直した盤面の問題 ID が `puzzleId` と一致すること
3. `moves` を先頭から当てると、すべての組の答えが目標と一致し、まだ出ていないバブルを使わず、バブルが 1 つも残らないこと

- 時間、ヒント、計算ミス、戻した回数、答えを見たかどうかは端末の申告値。組の列は Solver でも作れるので、実際に遊んだかどうかは確かめられない
- 保存済みの `playId` の再送は、作り直さずに答える。新しい記録だけ、盤面を作り直す前に回数を数える（60 秒に 10 件）

### 問題別ランキング

- 各プレイヤーの、その問題の**最初のクリア 1 件**だけをランキングに載せる。一度解いて手順や隠れた目標を知った後に、上位を取れないようにするため
- 各記録に、動きの設定（DESIGN.md 第 8 章）の印を付ける。送る項目の形は、ランキングを作るとき（#3）に決める
- 公開の応答に、ID、`playId`、`moves`、目標を含めない
- `GET /api/next-puzzle` は、本人がクリアした問題を候補から外す。候補の応答に目標を含めない

### 退会

`GameService.deleteAccount` で、`deleted_accounts` への記録と、`ACCOUNT_TABLES` の表からの削除を 1 つの `batch` で行います。

## D1（段階 2）

`completed_plays`、`profiles`、`first_ranked_plays`（主キーは `(account_id, puzzle_id)`）、`deleted_accounts`、`rate_limits`、`play_logs`、`feedback` を作ります。列の詳細はマイグレーションを正とします。

## 回帰テストにする境界条件

1. 同じ版、目標、数字、演算子から同じ問題 ID を得る。シードと難易度では変わらない
2. `c1` のシードコードは、版を足した後も同じ盤面に復元できる
3. 3 と 13 と `−` は、どの順に選んでも同じ組になる。割り切れない割り算と、答えが 0 の引き算は、どの目標でも消えない
4. 作れる式が残るが全消しできない盤面を、全消しできないと判定する
5. 目標を隠す盤面で最初の組まで戻すか「推理し直す」を選ぶと、仮の目標が `null` に戻る。やり直すと同じ値に戻る
6. 組の列の順番が違っても、全部消えれば受け付ける。1 つでも残る列、同じバブルを 2 度使う列、控えのバブルを出る前に使う列は断る
7. 同じ `playId` の再送は重複しない。違う内容は上書きしない
8. 壊れた保存データからでもゲームを始められる
9. ID がなくても、オフラインでも、遊んで保存できる
10. 数字と演算子が同じでも、出る順番が違えば違う問題 ID になる。`refill` を持たない盤面の問題 ID は、補充を足す前と変わらない
11. 数字と演算子だけなら全消しできるが、出る順番を守ると全消しできない盤面を、全消しできないと判定する
