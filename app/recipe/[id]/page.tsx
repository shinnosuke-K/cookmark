"use client";

import { Glass } from "@/components/Glass";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CookedSheet } from "@/components/CookedSheet";
import { IngredientInput } from "@/components/IngredientInput";
import { InstagramEmbed } from "@/components/InstagramEmbed";
import { OptionPicker, PushScreen, ValueRow } from "@/components/ios";
import { useToast } from "@/components/Toast";
import { useBoardMembers } from "@/lib/recipes";
import { useMyMember } from "@/lib/board";
import { usePhotoUrl } from "@/lib/photos";
import { categoryOptions } from "@/lib/categories";
import type { RecipeCategory, RecipeVerdict } from "@/lib/database.types";
import {
  joinIngredients,
  pickIngredientAmounts,
  splitIngredients,
} from "@/lib/ingredients";
import {
  useCookAgain,
  useDeleteRecipe,
  useRecipe,
  useRevertRecipeToTodo,
  useUpdateRecipe,
} from "@/lib/recipes";
import { VERDICT_OPTIONS, verdictText } from "@/lib/verdict";

/** 編集画面からプッシュして開く下位ページ。 */
type SubPage =
  | "category"
  | "verdict"
  | "ingredients"
  | "memo"
  | "instagram";

/**
 * 材料・調味料を「名前 ... 分量」の1列で並べる行。調理中に少し離れて読むので、
 * 行は高めに取り、区切り線を入れ、分量は太字にする。
 */
function AmountRows({ items }: { items: { name: string; amount?: string | null }[] }) {
  return (
    <ul>
      {items.map((item, index) => (
        <li
          key={index}
          className="ml-4 flex min-h-11 items-center justify-between gap-3 border-t-[0.5px] border-separator py-2 pr-4 text-[16px] first:border-t-0"
        >
          <span className="min-w-0">{item.name}</span>
          {item.amount && <span className="flex-none font-semibold">{item.amount}</span>}
        </li>
      ))}
    </ul>
  );
}

export default function RecipeDetailPage() {
  const toast = useToast();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data: recipe, isPending } = useRecipe(params.id);
  const { data: member } = useMyMember();
  const { data: members } = useBoardMembers(member?.board_id);
  const { data: photoUrl } = usePhotoUrl(recipe?.photo_path);
  const updateRecipe = useUpdateRecipe();
  const deleteRecipe = useDeleteRecipe();
  const cookAgain = useCookAgain();
  const revert = useRevertRecipeToTodo({
    onSuccess: () => {
      setRevertConfirmOpen(false);
      toast("未挑戦に戻しました");
    },
    onError: () => {
      setRevertConfirmOpen(false);
      toast("戻せませんでした。もう一度お試しください");
    },
  });

  const [title, setTitle] = useState("");
  const [memo, setMemo] = useState("");
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [category, setCategory] = useState<RecipeCategory | null>(null);
  const [verdict, setVerdict] = useState<RecipeVerdict | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cookedSheetOpen, setCookedSheetOpen] = useState(false);
  const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [subPage, setSubPage] = useState<SubPage | null>(null);

  // recipeが読み込まれた/切り替わった、またはフォーム未編集のまま新しいデータが
  // 届いたタイミングで編集フォームの初期値をセットする。
  // useEffectではなく、レンダー中に変化を検知して直接setStateする。
  const [dirty, setDirty] = useState(false);
  const [seeded, setSeeded] = useState<{
    id: string;
    title: string;
    memo: string;
    ingredients: string;
    category: RecipeCategory | null;
    verdict: RecipeVerdict | null;
  } | null>(null);
  const needsReseed =
    recipe &&
    (!seeded ||
      recipe.id !== seeded.id ||
      (!dirty &&
        (recipe.title !== seeded.title ||
          (recipe.memo ?? "") !== seeded.memo ||
          (recipe.ingredients ?? "") !== seeded.ingredients ||
          recipe.category !== seeded.category ||
          recipe.verdict !== seeded.verdict)));
  if (needsReseed && recipe) {
    setSeeded({
      id: recipe.id,
      title: recipe.title,
      memo: recipe.memo ?? "",
      ingredients: recipe.ingredients ?? "",
      category: recipe.category,
      verdict: recipe.verdict,
    });
    setTitle(recipe.title);
    setMemo(recipe.memo ?? "");
    setIngredients(splitIngredients(recipe.ingredients));
    setCategory(recipe.category);
    setVerdict(recipe.verdict);
    setDirty(false);
  }

  function handleSave() {
    if (!recipe) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast("タイトルを入力してください");
      return;
    }

    updateRecipe.mutate(
      {
        id: recipe.id,
        boardId: recipe.board_id,
        title: trimmedTitle,
        memo: memo.trim() || null,
        ingredients: joinIngredients(ingredients),
        // 分量は表示専用。チップを消した食材の分だけ落として保存する。
        ingredientAmounts: pickIngredientAmounts(ingredients, recipe.ingredient_amounts),
        category,
        ...(recipe.status === "cooked" ? { verdict } : {}),
      },
      {
        onSuccess: () => {
          setDirty(false);
          toast("保存しました");
        },
        onError: () => toast("保存に失敗しました。もう一度お試しください"),
      },
    );
  }

  function handleCookAgain() {
    if (!recipe) return;
    cookAgain.mutate(
      { id: recipe.id, currentCount: recipe.cook_count },
      {
        onSuccess: (updated) => toast(`${updated.cook_count}回目を記録しました`),
        onError: () => toast("記録に失敗しました。もう一度お試しください"),
      },
    );
  }

  /** 「未挑戦に戻す」。2回以上作っている場合は回数が消えるので確認を挟む。 */
  function handleRevertTap() {
    if (!recipe) return;
    if (recipe.cook_count >= 2) {
      setRevertConfirmOpen(true);
      return;
    }
    revert.mutate({ id: recipe.id, boardId: recipe.board_id });
  }

  /** アーカイブや今夜から来た場合はその画面へ戻る。直リンクで履歴が無ければホームへ。 */
  function handleBack() {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  }

  function handleDelete() {
    if (!recipe) return;
    deleteRecipe.mutate(
      { id: recipe.id, boardId: recipe.board_id },
      {
        onSuccess: () => {
          setConfirmOpen(false);
          toast("削除しました");
          router.push("/");
        },
        onError: () => {
          setConfirmOpen(false);
          toast("削除に失敗しました。もう一度お試しください");
        },
      },
    );
  }

  if (isPending) {
    return (
      <div className="ck-screen ck-meta items-center justify-center">
        読み込み中...
      </div>
    );
  }

  if (!recipe) {
    return (
      <div className="ck-screen items-center justify-center gap-3 text-center">
        <p className="ck-meta">レシピが見つかりません</p>
        <Link href="/" className="text-[15px] text-accent">
          ホームへ戻る
        </Link>
      </div>
    );
  }

  const adderName = members?.find((m) => m.id === recipe.added_by)?.display_name;
  const subtitle = [
    recipe.author_handle ? `@${recipe.author_handle}` : null,
    adderName ? `${adderName}が追加` : null,
    recipe.status === "cooked" ? `${recipe.cook_count}回作った` : "未挑戦",
  ]
    .filter(Boolean)
    .join(" ・ ");

  const busy = updateRecipe.isPending;
  const cooked = recipe.status === "cooked";
  const seasonings = recipe.seasonings ?? [];
  const instructions = recipe.instructions ?? [];
  const closeSubPage = () => setSubPage(null);
  const BACK = "戻る";

  const amountOf = new Map(
    (recipe.ingredient_amounts ?? []).map((item) => [item.name, item.amount]),
  );
  const ingredientItems = ingredients.map((name) => ({ name, amount: amountOf.get(name) }));
  const hasCookingInfo =
    ingredientItems.length > 0 || seasonings.length > 0 || instructions.length > 0;

  return (
    <div className="ck-screen">
      <div className="ck-navbar pb-1.5">
        <button
          data-glass-host=""
          type="button"
          onClick={handleBack}
          className="ck-barbtn ck-barbtn-icon justify-self-start"
          aria-label="戻る"
        >
          <Glass />
          <CaretLeft size={20} weight="bold" />
        </button>
        <span className="ck-navbar-title">{title}</span>
        <button
          data-glass-host=""
          type="button"
          onClick={() => setEditOpen(true)}
          className="ck-barbtn justify-self-end"
        >
          <Glass />
          編集
        </button>
      </div>

      {/* この画面を見ながら調理するので、材料・調味料・作り方をプッシュ遷移なしで
          縦1列に並べる(スクロールして読む)。タイトルやカテゴリなどの編集は「編集」の先にまとめる。 */}
      <div
        className="flex flex-col gap-3 pt-1"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 86px)" }}
      >
        {/* 料理の写真は横長に切り抜いて、下の食材と作り方が1画面に残るようにする。
            写真が無いレシピでは場所を取らない */}
        {photoUrl && (
          // 署名付きURLは1時間で失効するためnext/imageの最適化には載せない
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt=""
            className="aspect-[3/2] w-full rounded-[20px] object-cover"
          />
        )}

        {(ingredientItems.length > 0 || seasonings.length > 0) && (
          <section>
            <h2 className="mx-1 mb-2 mt-1 text-[20px] font-bold">材料</h2>
            <div className="ck-list !rounded-[20px]">
              <AmountRows items={ingredientItems} />
              {/* 調味料は見出しを分けず、同じリストの中の区切り行でまとめる */}
              {seasonings.length > 0 && (
                <>
                  <p className="bg-fill px-4 py-1.5 text-[14px] font-semibold text-text-2">
                    調味料
                  </p>
                  <AmountRows items={seasonings} />
                </>
              )}
            </div>
          </section>
        )}

        {instructions.length > 0 && (
          <section>
            <h2 className="mx-1 mb-2 mt-2 text-[20px] font-bold">作り方</h2>
            <ol className="ck-list !rounded-[20px]">
              {instructions.map((step, index) => (
                <li
                  key={index}
                  className="ml-4 flex gap-3 border-t-[0.5px] border-separator py-3.5 pr-4 text-[16px] leading-[1.55] first:border-t-0"
                >
                  <span className="mt-px grid size-[26px] flex-none place-items-center rounded-full bg-accent text-[14px] font-bold text-white tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {!hasCookingInfo && (
          <p className="ck-meta py-10 text-center">食材と作り方はまだありません</p>
        )}
      </div>

      {/* 主ボタンは下に固定する。作ったあとは、次に記録される回数を添える */}
      <div className="ck-bottombar bottom-0" style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), 16px)" }}>
        {cooked ? (
          <button
            data-glass-host=""
            type="button"
            onClick={handleCookAgain}
            disabled={cookAgain.isPending}
            className="ck-btn ck-btn-primary"
          >
            <Glass tinted />
            また作った!({recipe.cook_count + 1}回目)
          </button>
        ) : (
          // 今夜どうする→詳細と来た流れで、ホームに戻って行を探さずにここで作ったにできる
          <button
            data-glass-host=""
            type="button"
            onClick={() => setCookedSheetOpen(true)}
            className="ck-btn ck-btn-primary"
          >
            <Glass tinted />
            作った!
          </button>
        )}
      </div>

      {editOpen && (
        <PushScreen
          title="編集"
          backLabel={BACK}
          // 下位ページが開いている間のEscapeは、下位ページだけを閉じる
          onBack={() => {
            if (!subPage) setEditOpen(false);
          }}
          trailing={
            <button
              data-glass-host=""
              type="button"
              onClick={handleSave}
              disabled={busy || !dirty}
              className="ck-barbtn ck-barbtn-prominent"
            >
              <Glass tinted />
              {busy ? "保存中..." : "保存"}
            </button>
          }
        >
          <div className="flex flex-col gap-5">
            <div>
              <div className="ck-list">
                <div className="ck-row">
                  <input
                    className="ck-field font-semibold"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="タイトル"
                    aria-label="タイトル"
                  />
                </div>
                <ValueRow
                  label="カテゴリ"
                  value={category}
                  onClick={() => setSubPage("category")}
                />
                {cooked && (
                  <ValueRow
                    label="評価"
                    value={verdictText(verdict)}
                    onClick={() => setSubPage("verdict")}
                  />
                )}
              </div>
              <p className="ck-footnote">{subtitle}</p>
            </div>

            <div className="ck-list">
              <ValueRow
                label="食材"
                value={ingredients.join("、")}
                onClick={() => setSubPage("ingredients")}
              />
              <ValueRow
                label="メモ"
                value={memo.split("\n")[0]}
                onClick={() => setSubPage("memo")}
              />
              {recipe.post_shortcode && (
                <ValueRow
                  label="Instagramの投稿"
                  value=""
                  placeholder=""
                  onClick={() => setSubPage("instagram")}
                />
              )}
            </div>

            <div className="ck-list">
              {cooked && (
                <button
                  type="button"
                  onClick={handleRevertTap}
                  disabled={revert.isPending}
                  className="ck-row text-accent disabled:opacity-40"
                >
                  未挑戦に戻す
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={deleteRecipe.isPending}
                className="ck-row text-danger disabled:opacity-40"
              >
                レシピを削除
              </button>
            </div>
          </div>
        </PushScreen>
      )}

      {subPage === "category" && (
        <OptionPicker
          title="カテゴリ"
          backLabel={BACK}
          options={categoryOptions("なし")}
          value={category}
          onSelect={(next) => {
            setCategory(next);
            setDirty(true);
          }}
          onBack={closeSubPage}
        />
      )}

      {subPage === "verdict" && (
        <OptionPicker
          title="評価"
          backLabel={BACK}
          options={VERDICT_OPTIONS}
          value={verdict}
          onSelect={(next) => {
            setVerdict(next);
            setDirty(true);
          }}
          onBack={closeSubPage}
        />
      )}

      {subPage === "ingredients" && (
        <PushScreen title="食材" backLabel={BACK} onBack={closeSubPage}>
          <IngredientInput
            boardId={recipe.board_id}
            value={ingredients}
            amounts={recipe.ingredient_amounts}
            onChange={(next) => {
              setIngredients(next);
              setDirty(true);
            }}
            inputId="detail-ingredients"
          />
        </PushScreen>
      )}

      {subPage === "memo" && (
        <PushScreen title="メモ" backLabel={BACK} onBack={closeSubPage}>
          <div className="ck-list flex flex-1 flex-col">
            <textarea
              className="min-h-[50dvh] flex-1 resize-none bg-transparent px-4 py-3 text-[17px] leading-[1.4]"
              value={memo}
              onChange={(e) => {
                setMemo(e.target.value);
                setDirty(true);
              }}
              placeholder="味付けのメモなど"
              aria-label="メモ"
            />
          </div>
        </PushScreen>
      )}

      {subPage === "instagram" && recipe.post_shortcode && (
        <PushScreen
          title="Instagramの投稿"
          backLabel={BACK}
          onBack={closeSubPage}
          trailing={
            recipe.instagram_url && (
              <a
                data-glass-host=""
                href={recipe.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                className="ck-barbtn"
              >
                <Glass />
                開く
              </a>
            )
          }
        >
          {/* embedはこのページを開いたときに初めて読み込む。iframe内で投稿全体をスクロールできる */}
          <div className="relative min-h-[70dvh] flex-1 overflow-hidden rounded-[26px] bg-cell">
            <InstagramEmbed shortcode={recipe.post_shortcode} className="absolute inset-0" />
          </div>
        </PushScreen>
      )}

      {cookedSheetOpen && (
        <CookedSheet recipe={recipe} onClose={() => setCookedSheetOpen(false)} />
      )}

      {revertConfirmOpen && (
        <ConfirmDialog
          title="未挑戦に戻しますか?"
          body={`${recipe.cook_count}回作った記録と評価が消えます`}
          confirmLabel="戻す"
          isPending={revert.isPending}
          onConfirm={() =>
            revert.mutate({ id: recipe.id, boardId: recipe.board_id })
          }
          onCancel={() => setRevertConfirmOpen(false)}
        />
      )}

      {confirmOpen && (
        <ConfirmDialog
          title="このレシピを削除しますか?"
          body="元に戻せません"
          confirmLabel="削除"
          isPending={deleteRecipe.isPending}
          onConfirm={handleDelete}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </div>
  );
}
