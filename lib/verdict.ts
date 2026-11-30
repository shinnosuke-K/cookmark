import type { RecipeVerdict } from "./database.types";

export const VERDICT_LABEL: Record<RecipeVerdict, string> = {
  repeat: "リピート確定",
  meh: "イマイチ",
};

/** 選択リスト用の選択肢。null は未評価。 */
export const VERDICT_OPTIONS: { value: RecipeVerdict | null; label: string }[] = [
  { value: "repeat", label: VERDICT_LABEL.repeat },
  { value: "meh", label: VERDICT_LABEL.meh },
  { value: null, label: "未評価" },
];

/** 評価の表示名。リピート確定で2回以上作っていれば回数を添える。 */
export function verdictText(verdict: RecipeVerdict | null, count?: number): string {
  if (!verdict) return "未評価";
  const label = VERDICT_LABEL[verdict];
  return verdict === "repeat" && count !== undefined && count >= 2
    ? `${label} ×${count}`
    : label;
}
