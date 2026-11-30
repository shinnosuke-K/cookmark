"use client";

import { useMemo, useState } from "react";
import { ArchiveRecipeCard } from "@/components/ArchiveRecipeCard";
import { OptionPicker, SwitchRow, ValueRow } from "@/components/ios";
import { useMyMember } from "@/lib/board";
import { categoryOptions } from "@/lib/categories";
import type { RecipeCategory } from "@/lib/database.types";
import { useArchiveRecipes } from "@/lib/recipes";
import { useSearch } from "@/lib/search";

export default function ArchivePage() {
  const { data: member, isPending: memberLoading } = useMyMember();
  const { data: recipes, isPending: recipesLoading } = useArchiveRecipes(
    member?.board_id,
  );

  const [repeatOnly, setRepeatOnly] = useState(false);
  const [category, setCategory] = useState<RecipeCategory | null>(null);
  // 検索欄は画面下のタブバー側にあり、キーワードだけを共有する
  const { keyword } = useSearch();
  const [pickerOpen, setPickerOpen] = useState(false);

  const filtered = useMemo(() => {
    if (!recipes) return [];
    const kw = keyword.trim().toLowerCase();
    return recipes.filter((recipe) => {
      if (repeatOnly && recipe.verdict !== "repeat") return false;
      if (category && recipe.category !== category) return false;
      if (kw) {
        const haystack =
          `${recipe.title} ${recipe.ingredients ?? ""} ${recipe.memo ?? ""}`.toLowerCase();
        if (!haystack.includes(kw)) return false;
      }
      return true;
    });
  }, [recipes, repeatOnly, category, keyword]);

  if (memberLoading) {
    return (
      <div className="ck-screen ck-meta items-center justify-center">
        読み込み中...
      </div>
    );
  }

  if (!member) {
    return (
      <div className="ck-screen ck-meta items-center justify-center text-center">
        まだボードに参加していません
      </div>
    );
  }

  const listPadding = { paddingBottom: "calc(var(--tabbar-h) + 24px)" };

  return (
    <div className="ck-screen">
      <h1 className="ck-title mb-3">アーカイブ</h1>

      <div className="ck-list mb-5">
        <SwitchRow label="リピート確定のみ" checked={repeatOnly} onChange={setRepeatOnly} />
        <ValueRow
          label="カテゴリ"
          value={category}
          placeholder="すべて"
          onClick={() => setPickerOpen(true)}
        />
      </div>

      {recipesLoading ? (
        <p className="ck-meta py-8 text-center">読み込み中...</p>
      ) : filtered.length > 0 ? (
        <div style={listPadding}>
          <ul className="ck-list">
            {filtered.map((recipe) => (
              <li key={recipe.id}>
                <ArchiveRecipeCard recipe={recipe} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="ck-meta flex flex-1 items-center justify-center" style={listPadding}>
          {recipes && recipes.length > 0
            ? "条件に合うレシピがありません"
            : "作ったレシピはまだありません"}
        </p>
      )}

      {pickerOpen && (
        <OptionPicker
          title="カテゴリ"
          backLabel="アーカイブ"
          options={categoryOptions("すべて")}
          value={category}
          onSelect={setCategory}
          onBack={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
