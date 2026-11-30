"use client";

import Link from "next/link";
import { Chevron } from "./ios";
import { RecipeThumbnail } from "./RecipeThumbnail";
import type { Recipe } from "@/lib/recipes";
import { verdictText } from "@/lib/verdict";

interface ArchiveRecipeCardProps {
  recipe: Recipe;
}

/** アーカイブの1行。右端に評価(リピート確定は回数付き)を値として出す。 */
export function ArchiveRecipeCard({ recipe }: ArchiveRecipeCardProps) {
  return (
    <Link href={`/recipe/${recipe.id}`} className="ck-row py-2">
      <RecipeThumbnail photoPath={recipe.photo_path} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate">{recipe.title}</span>
        {recipe.category && <span className="ck-meta truncate">{recipe.category}</span>}
      </div>
      <span className="ck-row-value flex-none text-[15px]">
        {verdictText(recipe.verdict, recipe.cook_count)}
      </span>
      <Chevron />
    </Link>
  );
}
