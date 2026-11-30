"use client";

import Link from "next/link";
import { useState } from "react";
import { CookedSheet } from "./CookedSheet";
import { RecipeThumbnail } from "./RecipeThumbnail";
import type { Recipe } from "@/lib/recipes";

interface RecipeCardProps {
  recipe: Recipe;
  adderName: string | undefined;
  /** グループ表示中は見出しと重複するため、投稿者・追加者を出さない。 */
  hideSubtitle?: boolean;
}

/**
 * 未挑戦リストの1行(グループ化リストの行)。行全体のタップで詳細へ
 * (リンクを疑似要素で行いっぱいに広げる)、右端の「作った!」だけはその上に
 * 重ねてシートを開く。補足は1行だけ(カテゴリ・投稿者・追加者)。
 */
export function RecipeCard({
  recipe,
  adderName,
  hideSubtitle = false,
}: RecipeCardProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  const subtitle = [
    recipe.category,
    ...(hideSubtitle
      ? []
      : [
          recipe.author_handle ? `@${recipe.author_handle}` : null,
          adderName ? `${adderName}が追加` : null,
        ]),
  ]
    .filter(Boolean)
    .join(" ・ ");

  return (
    <div className="ck-row py-2">
      <RecipeThumbnail photoPath={recipe.photo_path} />

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link
          href={`/recipe/${recipe.id}`}
          className="truncate after:absolute after:inset-0 after:content-['']"
        >
          {recipe.title}
        </Link>
        {subtitle && <span className="ck-meta truncate">{subtitle}</span>}
      </div>

      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        className="ck-btn ck-btn-secondary ck-btn-small relative z-10 flex-none"
      >
        作った!
      </button>

      {sheetOpen && (
        <CookedSheet recipe={recipe} onClose={() => setSheetOpen(false)} />
      )}
    </div>
  );
}
