"use client";

import { Glass } from "@/components/Glass";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AmountList } from "./AmountList";
import { OptionPicker, PushScreen, ValueRow } from "./ios";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { categoryOptions } from "@/lib/categories";
import { joinIngredients, pickIngredientAmounts } from "@/lib/ingredients";
import {
  fetchOgData,
  ogAuthHeaders,
  parseInstagramUrl,
  type OgData,
} from "@/lib/instagram";
import { uploadRecipePhoto } from "@/lib/photos";
import {
  useAddRecipe,
  useRecipeByShortcode,
  useUpdateRecipe,
  type Recipe,
} from "@/lib/recipes";
import type { IngredientAmount, RecipeCategory } from "@/lib/database.types";

const OG_CAPTION_MAX_LENGTH = 2000;

/**
 * Unicodeのコードポイント単位で文字列を切り詰める。`string.slice()` はUTF-16
 * コード単位で切るため、絵文字などのサロゲートペアの境界で分断してしまうことがあり、
 * その半端な文字列はPostgRESTにJSONとして拒否され、レシピ登録ごと失敗してしまう。
 */
function truncateToCodePoints(text: string, maxLength: number): string {
  const chars = Array.from(text);
  return chars.length > maxLength ? chars.slice(0, maxLength).join("") : text;
}

export interface AddRecipeFormInitial {
  url: string;
  title: string;
  authorHandle: string;
  category: RecipeCategory | null;
}

interface AddRecipeFormProps {
  boardId: string;
  memberId: string;
  initial: AddRecipeFormInitial;
  onClose: () => void;
  /** 追加確定時に呼ばれる(URLがInstagram投稿として解析できていればそのshortcode、
   *  できていなければnull)。呼び出し元が「直前に追加したのと同じ投稿の再流し込みを
   *  防ぐ」用途に使う。 */
  onAdded?: (shortcode: string | null) => void;
}

/**
 * 貼り付けピル・共有シート受け(share_target)の両方から開かれる追加ボトムシート。
 * InstagramのURLが解析できてもできなくても、タイトルさえ入れれば追加できる。
 */
export function AddRecipeForm({
  boardId,
  memberId,
  initial,
  onClose,
  onAdded,
}: AddRecipeFormProps) {
  const toast = useToast();
  const [url, setUrl] = useState(initial.url);
  const [title, setTitle] = useState(initial.title);
  const [authorHandle, setAuthorHandle] = useState(initial.authorHandle);
  const [category, setCategory] = useState<RecipeCategory | null>(
    initial.category,
  );
  // 食材と分量は自動取得の結果をそのまま保存する。このシートでは
  // 読み取り専用の一覧で見せるだけで、手入力や削除は詳細画面で行う。
  const [ingredients, setIngredients] = useState<IngredientAmount[]>([]);
  // シートの上にプッシュして開く下位ページ(カテゴリの選択 / 取得した食材の一覧)
  const [subPage, setSubPage] = useState<"category" | "ingredients" | null>(null);
  const addRecipe = useAddRecipe();
  const updateRecipe = useUpdateRecipe();

  // 重複検出。夫婦が同じ投稿をそれぞれ保存するのは一番起きやすいケースなので、
  // URLのshortcodeがボード内の既存レシピ(未挑戦・作った両方)と一致したら知らせる。
  // 追加自体は止めない(あえて二重に持ちたい場合もありうる)。
  const shortcodeInUrl = parseInstagramUrl(url)?.shortcode ?? null;
  const { data: duplicate } = useRecipeByShortcode(boardId, shortcodeInUrl);

  // Instagram自動取得(ベストエフォート)。フォームが開いた時点のURLにshortcodeが
  // 含まれていれば、フォームをブロックせずバックグラウンドで取得する。結果は
  // タイトル・投稿者・カテゴリ・食材が未入力のときだけ流し込み、キャプション・画像URLは追加確定時の
  // 後処理(handleSubmit)で使うためrefに保持しておく。
  const ogDataRef = useRef<OgData | null>(null);
  // 直近に取得済み(または取得中)のshortcode。同じshortcodeへの再取得や、
  // 後から来た古いリクエストのレスポンスで新しい入力を上書きしてしまうのを防ぐ。
  const lastFetchedShortcodeRef = useRef<string | null>(null);
  // タイトル・投稿者ハンドル・カテゴリ・食材について「直近に自動入力した値」。ユーザーが
  // この値から手で書き換えていない(=フィールドの現在値がこの値と一致している)間だけ、
  // 次の自動取得結果で上書きしてよいと判断する。手で編集した時点でユーザー所有になり、
  // 以降どのfetchが完了しても上書きしない。
  const autoFilledTitleRef = useRef<string | null>(null);
  const autoFilledAuthorHandleRef = useRef<string | null>(null);
  const autoFilledCategoryRef = useRef<RecipeCategory | null>(null);
  // 自動取得が(成功・失敗を問わず)終わったshortcode。URL欄のshortcodeがこれと
  // 違う間は取得待ちとみなしてスピナーを出す。Claudeでの構造化に数秒かかるため、
  // その間に画面が何も変わらないと、動いているのか分からない。
  const [settledShortcode, setSettledShortcode] = useState<string | null>(null);
  const fetching = shortcodeInUrl !== null && shortcodeInUrl !== settledShortcode;

  const applyOgData = useCallback((data: OgData) => {
    ogDataRef.current = data;
    setTitle((prev) => {
      const ownedByUser = prev.trim() !== "" && prev !== autoFilledTitleRef.current;
      if (ownedByUser) return prev;
      autoFilledTitleRef.current = data.title;
      return data.title;
    });
    const handle = data.authorHandle;
    if (handle) {
      setAuthorHandle((prev) => {
        const ownedByUser =
          prev.trim() !== "" && prev !== autoFilledAuthorHandleRef.current;
        if (ownedByUser) return prev;
        autoFilledAuthorHandleRef.current = handle;
        return handle;
      });
    }
    const suggestedCategory = data.category;
    if (suggestedCategory) {
      setCategory((prev) => {
        const ownedByUser = prev !== null && prev !== autoFilledCategoryRef.current;
        if (ownedByUser) return prev;
        autoFilledCategoryRef.current = suggestedCategory;
        return suggestedCategory;
      });
    }
    if (data.ingredients.length > 0) {
      setIngredients(data.ingredients);
    }
  }, []);

  useEffect(() => {
    const parsed = parseInstagramUrl(initial.url);
    if (!parsed) return;
    lastFetchedShortcodeRef.current = parsed.shortcode;

    let cancelled = false;
    fetchOgData(parsed.shortcode).then((data) => {
      // URL欄が編集されてshortcodeが変わった/解析不能になった後に届いた
      // 遅延レスポンスは捨てる(効果2と同じガード)
      if (cancelled || lastFetchedShortcodeRef.current !== parsed.shortcode) return;
      setSettledShortcode(parsed.shortcode);
      if (data) applyOgData(data);
    });

    return () => {
      cancelled = true;
    };
  }, [initial.url, applyOgData]);

  // 手動入力・貼り付けによるURL欄の変更を検知した自動取得。連打のたびに叩かない
  // よう600msデバウンスし、直近に扱ったshortcodeと同じ間は何もしない。デバウンス後
  // 実際にfetchを開始する直前にlastFetchedShortcodeRefを更新しておくことで、後から
  // 別のURLに変わった場合に古いレスポンスが新しい入力を上書きしないようにする。
  useEffect(() => {
    const parsed = parseInstagramUrl(url);
    const shortcode = parsed?.shortcode ?? null;

    // URLが変わってshortcodeが変化した(または解析できなくなった)場合、古い
    // shortcode向けに取得したOGデータ(キャプション・画像URL)を追加確定時に
    // 使い回してしまわないよう、ここで即座に破棄する。
    if (shortcode !== lastFetchedShortcodeRef.current) {
      lastFetchedShortcodeRef.current = null;
      ogDataRef.current = null;
    }

    if (!parsed || shortcode === lastFetchedShortcodeRef.current) return;
    const targetShortcode = parsed.shortcode;

    let cancelled = false;
    const timer = setTimeout(() => {
      lastFetchedShortcodeRef.current = targetShortcode;
      fetchOgData(targetShortcode).then((data) => {
        if (cancelled || lastFetchedShortcodeRef.current !== targetShortcode) return;
        setSettledShortcode(targetShortcode);
        if (data) applyOgData(data);
      });
    }, 600);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [url, applyOgData]);

  // 追加確定後、自動取得した画像があればダウンロード→圧縮アップロード→photo_path更新まで
  // バックグラウンドで行う。どこで失敗してもレシピ自体は正常に登録済みなので握りつぶす。
  async function attachOgPhoto(recipe: Recipe, imageUrl: string) {
    try {
      const res = await fetch(`/api/og/image?url=${encodeURIComponent(imageUrl)}`, {
        headers: await ogAuthHeaders(),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const file = new File([blob], "instagram.jpg", { type: blob.type || "image/jpeg" });
      const photoPath = await uploadRecipePhoto({
        boardId: recipe.board_id,
        recipeId: recipe.id,
        file,
      });
      // photo_pathだけを更新する。title/memo/categoryを渡さないのは、アップロード
      // 待ちの間にユーザーが詳細画面で編集していた場合、その内容を巻き戻さないため。
      updateRecipe.mutate({
        id: recipe.id,
        boardId: recipe.board_id,
        photoPath,
      });
    } catch (err) {
      console.warn("Instagramの画像取得に失敗しました", err);
    }
  }

  function handleSubmit() {
    const trimmedTitle = title.trim();
    const ingredientNames = ingredients.map((item) => item.name);
    if (!trimmedTitle) {
      toast("タイトルを入力してください");
      return;
    }

    const parsed = parseInstagramUrl(url);
    const ogData = ogDataRef.current;
    addRecipe.mutate(
      {
        boardId,
        addedBy: memberId,
        title: trimmedTitle,
        authorHandle: authorHandle.trim() || null,
        category,
        instagramUrl: parsed?.cleanUrl ?? null,
        postShortcode: parsed?.shortcode ?? null,
        // DBでは、食材名を検索用のカンマ区切りの列に、分量のある食材だけを別の列に持つ。
        ingredients: joinIngredients(ingredientNames),
        ingredientAmounts: pickIngredientAmounts(ingredientNames, ingredients),
        // 調味料と作り方はフォームには出さず、キャプションと同じく自動取得の結果をそのまま保存する。
        seasonings: ogData?.seasonings.length ? ogData.seasonings : null,
        instructions: ogData?.instructions.length ? ogData.instructions : null,
        memo: ogData?.caption
          ? truncateToCodePoints(ogData.caption, OG_CAPTION_MAX_LENGTH)
          : null,
      },
      {
        onSuccess: (recipe) => {
          toast("レシピを追加しました");
          onClose();
          onAdded?.(parsed?.shortcode ?? null);
          if (ogData?.imageUrl) {
            void attachOgPhoto(recipe, ogData.imageUrl);
          }
        },
        onError: () => toast("追加に失敗しました。もう一度お試しください"),
      },
    );
  }

  function handleEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    // 日本語入力の変換確定のEnter(keyCode 229 は互換用)で送信してしまわない。
    // タイトルは日本語で入力されるのが前提のため、ここは必須のガード。
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  }

  return (
    <Sheet
      label="レシピを追加"
      onClose={onClose}
      footer={
        <button
          data-glass-host=""
          type="button"
          onClick={handleSubmit}
          disabled={addRecipe.isPending}
          className="ck-btn ck-btn-primary"
        >
          <Glass tinted />
          {addRecipe.isPending ? "追加中..." : duplicate ? "それでも追加" : "追加"}
        </button>
      }
    >
      <div className="ck-list">
        <div className="ck-row">
          <input
            className="ck-field"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={handleEnter}
            placeholder="InstagramのURL"
            aria-label="InstagramのURL(任意)"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
          />
          {fetching && (
            <span className="ck-spinner" role="status" aria-label="レシピ情報を取得中" />
          )}
        </div>
        <div className="ck-row">
          <input
            className="ck-field"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={handleEnter}
            placeholder={
              fetching ? "レシピ情報を取得中…" : "タイトル(例: 鶏むね肉のねぎ塩レモン)"
            }
            aria-label="タイトル(必須)"
            autoFocus
          />
        </div>
        <ValueRow label="カテゴリ" value={category} onClick={() => setSubPage("category")} />
        <div className="ck-row">
          <span className="flex-none">投稿者</span>
          <input
            className="ck-field text-right"
            value={authorHandle}
            onChange={(e) => setAuthorHandle(e.target.value)}
            onKeyDown={handleEnter}
            placeholder="foodie_taro"
            aria-label="投稿者ハンドル(任意)"
            autoCapitalize="none"
            autoCorrect="off"
          />
        </div>
        {ingredients.length > 0 && (
          <ValueRow
            label="食材"
            value={ingredients.map((item) => item.name).join("、")}
            onClick={() => setSubPage("ingredients")}
          />
        )}
      </div>

      {duplicate && (
        <p className="ck-footnote">
          この投稿は追加済みです({duplicate.status === "cooked" ? "作った" : "未挑戦"}:{" "}
          {duplicate.title})。
          <Link href={`/recipe/${duplicate.id}`} onClick={onClose} className="text-accent">
            開く
          </Link>
        </p>
      )}

      {subPage === "category" && (
        <OptionPicker
          title="カテゴリ"
          backLabel="追加"
          options={categoryOptions("なし")}
          value={category}
          onSelect={setCategory}
          onBack={() => setSubPage(null)}
        />
      )}

      {subPage === "ingredients" && (
        <PushScreen title="食材" backLabel="追加" onBack={() => setSubPage(null)}>
          <AmountList items={ingredients} />
        </PushScreen>
      )}
    </Sheet>
  );
}
