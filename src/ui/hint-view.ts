/** The words of the hints (DESIGN.md chapter 11). */
import { type Hint, type HintStage, lastStage } from "../core/hint";
import { type Formula } from "../core/rules";

function written({ large, operator, small }: Formula, target: number): string {
  return `${large} ${operator} ${small} = ${target}`;
}

/** How many of the numbers to look at are lit; some may still wait. */
function numbersShown(which: string, count: number, lit: number): string {
  if (lit === count) return `${which}を光らせました。`;
  return lit === 0
    ? `${which}は、どれもまだ控えにあります。「控え」で見られます。`
    : `${which}のうち、盤面にある ${lit} 個を光らせました。残りは「控え」で見られます。`;
}

/** `target` is the one aimed at, if it is decided. */
export function hintText(
  hint: Hint,
  stage: HintStage,
  target: number | undefined,
): string {
  switch (hint.kind) {
    case "technique": {
      const { technique, formula, queued } = hint;
      const counted = queued ? "控えも含めて " : "";
      const result = written(formula, target!);
      if (technique.id === "ONLY_OPERATOR") {
        return stage === 1
          ? `「${technique.operator}」に注目してください。${target} を作れる組はいくつありますか？`
          : `「${technique.operator}」で ${target} を作れるのは、${counted}${formula.large} と ${formula.small} だけです。${result}`;
      }
      const { number, largeNumber } = technique;
      if (stage === 1) {
        return largeNumber
          ? `大きい数から見てみましょう。${number} の相手はどれですか？`
          : `${number} に注目してください。相手はどれですか？`;
      }
      const other = formula.large === number ? formula.small : formula.large;
      const partner = other === number ? `もう 1 つの ${number}` : `${other}`;
      const reason = largeNumber
        ? "目標より大きい数は、足し算とかけ算に使えません。"
        : "";
      return `${reason}${number} の相手は${queued ? "、" : " "}${counted}${partner} だけです。${result}`;
    }
    case "solver":
      return stage === 1
        ? `${hint.queued ? "定石で決まり、いま消せる組はありません" : "定石だけで決まる組はありません"}。${hint.formula.large} に注目してください。`
        : `定石では決まらないので、全部消せる手順を調べました。その中の 1 組です。${written(hint.formula, target!)}`;
    case "dead":
      if (stage === 1) {
        return "この盤面からは全部消せません。どこかで読み違えています。";
      }
      return hint.wrongTarget
        ? `仮の目標 ${target} では、どう消しても全部は消せません。最初まで戻して、答えを推理し直しましょう。`
        : `${hint.undoCount} 組戻すと、全部消せる盤面になります。`;
    case "deduce": {
      const { clue, operator, count, numberCount, queued } = hint;
      const { min, max } = hint.targets;
      const range = `${min}〜${max}`;
      if (stage === 1) {
        return `答えは ${range} です。「${operator}」は${queued ? "、控えも含めて" : ""} ${count} 個あります。${
          operator === "+"
            ? "「+」の組の数は、どちらも答えより小さくなります。"
            : "「÷」の組の大きい数は、答えの 2〜4 倍です。"
        }`;
      }
      const [which, how] = {
        sums: [
          `${max} より小さい ${numberCount} 個の数`,
          `足すと同じ答えになる組を、${range} の中でいちばん多く作れる数が有力です。`,
        ],
        multiples: [
          `${min * 2} 以上の ${numberCount} 個の数`,
          `${range} のうち、2 倍、3 倍、4 倍の数がいちばん多くあるものが有力です。`,
        ],
        largest: [
          `大きいほうから ${numberCount} 個の数`,
          `2、3、4 で割って ${range} になる答えのうち、多くの数に共通するものが有力です。`,
        ],
      }[clue];
      return `${numbersShown(which, numberCount, hint.numbers.length)}${how}`;
    }
  }
}

/** What the button to the next stage says; undefined at the end. */
export function nextHintLabel(
  hint: Hint,
  stage: HintStage,
): string | undefined {
  if (stage >= lastStage(hint)) return undefined;
  if (hint.kind === "dead") {
    if (stage === 1) return "どこまで戻すか見る";
    return hint.wrongTarget ? "推理し直す" : `${hint.undoCount} 組戻す`;
  }
  if (hint.kind === "deduce") return "見る場所を知る";
  return stage === 1 ? "理由を見る" : "この組を消す";
}
