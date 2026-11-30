import type { RecipeCategory } from "./database.types";

export const CATEGORIES: RecipeCategory[] = [
  "主菜",
  "副菜",
  "汁物",
  "麺・丼",
  "おやつ",
];

/** 選択リスト用の選択肢。先頭の null は「選ばない」(絞り込みなら「すべて」)。 */
export function categoryOptions(noneLabel: string) {
  return [
    { value: null, label: noneLabel },
    ...CATEGORIES.map((category) => ({ value: category, label: category })),
  ];
}
