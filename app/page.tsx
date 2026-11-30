"use client";

import { ForkKnife } from "@phosphor-icons/react/dist/csr/ForkKnife";
import { useEffect, useMemo, useRef, useState } from "react";
import { AddRecipeForm, type AddRecipeFormInitial } from "@/components/AddRecipeForm";
import { OptionPicker, ValueRow } from "@/components/ios";
import { PasteBanner } from "@/components/PasteBanner";
import { RecipeCard } from "@/components/RecipeCard";
import { useToast } from "@/components/Toast";
import { useCreateBoard, useMyMember } from "@/lib/board";
import { categoryOptions } from "@/lib/categories";
import type { RecipeCategory } from "@/lib/database.types";
import { extractAuthorHandle, parseInstagramUrl } from "@/lib/instagram";
import { useBoardMembers, useTodoRecipes, type Recipe } from "@/lib/recipes";
import { useSearch } from "@/lib/search";

/** ホームのグループ表示。null=グループなし。 */
type GroupBy = "handle" | "adder";

const GROUP_OPTIONS: { value: GroupBy | null; label: string }[] = [
  { value: null, label: "なし" },
  { value: "handle", label: "投稿者ごと" },
  { value: "adder", label: "追加した人ごと" },
];

const EMPTY_FORM: AddRecipeFormInitial = {
  url: "",
  title: "",
  authorHandle: "",
  category: null,
};

export default function Home() {
  const toast = useToast();
  const { data: member, isPending } = useMyMember();
  const createBoard = useCreateBoard();
  const [name, setName] = useState("");

  const { data: recipes, isPending: recipesLoading } = useTodoRecipes(
    member?.board_id,
  );
  const { data: members } = useBoardMembers(member?.board_id);

  // 検索欄は画面下のタブバー側にあり、キーワードだけを共有する
  const { keyword } = useSearch();
  const [category, setCategory] = useState<RecipeCategory | null>(null);
  const [groupBy, setGroupBy] = useState<GroupBy | null>(null);
  const [picker, setPicker] = useState<"category" | "group" | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formInitial, setFormInitial] = useState<AddRecipeFormInitial>(EMPTY_FORM);
  // 直前に追加確定した投稿のshortcode。クリップボードに同じURLが残ったまま
  // 「貼り付けて追加」を連打すると、そのままでは今しがた追加した内容が再び
  // 流し込まれて「入力が残っている」ように見えてしまうため、一致する間は
  // 空のフォームを開く(手動入力にフォールバックする)。
  const lastAddedShortcodeRef = useRef<string | null>(null);

  const memberNames = useMemo(
    () => new Map((members ?? []).map((m) => [m.id, m.display_name])),
    [members],
  );

  // 検索語・カテゴリはAND条件。検索はタイトル・食材・メモを横断する。
  const filtered = useMemo(() => {
    if (!recipes) return [];
    const kw = keyword.trim().toLowerCase();
    return recipes.filter((recipe) => {
      if (category && recipe.category !== category) return false;
      if (kw) {
        const haystack =
          `${recipe.title} ${recipe.ingredients ?? ""} ${recipe.memo ?? ""}`.toLowerCase();
        if (!haystack.includes(kw)) return false;
      }
      return true;
    });
  }, [recipes, category, keyword]);

  // グループ表示。件数の多い順に並べ、グループ内は元の並び(新着順)を保つ。
  // 投稿者ごとの場合、handle未設定のレシピは追加者名でまとめる。
  const groups = useMemo(() => {
    if (!groupBy) return null;
    const byKey = new Map<string, Recipe[]>();
    for (const recipe of filtered) {
      const adder = memberNames.get(recipe.added_by);
      const key =
        groupBy === "adder"
          ? (adder ?? "追加者不明")
          : recipe.author_handle
            ? `@${recipe.author_handle}`
            : `${adder ?? "追加者不明"}が追加`;
      const bucket = byKey.get(key);
      if (bucket) bucket.push(recipe);
      else byKey.set(key, [recipe]);
    }
    return [...byKey.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [filtered, groupBy, memberNames]);

  function handleOpenForm(initial: AddRecipeFormInitial) {
    const parsed = parseInstagramUrl(initial.url);
    if (parsed && parsed.shortcode === lastAddedShortcodeRef.current) {
      setFormInitial(EMPTY_FORM);
    } else {
      setFormInitial(initial);
    }
    setFormOpen(true);
  }

  // Android share_target受け: ?url= / ?text= / ?title= があれば追加フォームを
  // 開いて流し込み、URLバーからクエリを消す。マウント時に一度だけ実行する。
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get("url");
    const sharedText = params.get("text");
    const sharedTitle = params.get("title");
    if (!sharedUrl && !sharedText && !sharedTitle) return;

    const combined = [sharedUrl, sharedText].filter(Boolean).join(" ");
    const parsed = parseInstagramUrl(combined);
    // window.location はSSR/静的生成時に存在しないため、useStateの初期化子では
    // なくここ(マウント後のみ実行される)で一度だけ読み、フォームへ反映する。
    /* eslint-disable react-hooks/set-state-in-effect --
       ブラウザのクエリ文字列という外部システムからの一度きりの読み込みであり、
       useEffectの正当な用途(サーバー出力とズレないよう、マウント後にのみ
       状態を同期する)にあたるため許容する。 */
    setFormInitial({
      url: parsed?.cleanUrl ?? sharedUrl ?? "",
      title: sharedTitle ?? "",
      authorHandle: extractAuthorHandle(combined) ?? "",
      category: null,
    });
    setFormOpen(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  function handleCreateBoard(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast("名前を入力してください");
      return;
    }
    createBoard.mutate(trimmed, {
      onSuccess: () => toast("ボードを作成しました!"),
      onError: () => toast("ボードの作成に失敗しました。もう一度お試しください"),
    });
  }

  // isLoadingではなくisPendingを見る。永続化キャッシュの復元中はfetchStatusが
  // idleになりisLoadingがfalseになるため、isLoadingだと一瞬ウェルカム画面が出てしまう。
  if (isPending) {
    return (
      <div className="ck-screen ck-meta items-center justify-center">
        読み込み中...
      </div>
    );
  }

  // まだどのボードにも参加していないとき。招待参加(4e)と同じ体裁で
  // 「新しくボードを作る」導線を出す。
  if (!member) {
    return (
      <div className="flex flex-1 flex-col justify-center px-4 text-center">
        <ForkKnife size={56} weight="fill" className="mx-auto text-accent" />
        <h1 className="ck-title mt-4 text-[28px]">Cookmarkへようこそ</h1>
        <p className="ck-meta mt-2 mb-8">
          夫婦でInstagramのレシピを共有・管理するアプリです
        </p>

        <form onSubmit={handleCreateBoard} className="flex flex-col text-left">
          <div className="ck-list">
            <div className="ck-row">
              <input
                className="ck-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="あなたの名前(例: 夫、妻)"
                aria-label="あなたの名前"
              />
            </div>
          </div>
          <p className="ck-footnote">
            パートナーがすでにボードを作っている場合は、届いた招待URLを開いて参加してください。
          </p>
          <button
            type="submit"
            disabled={createBoard.isPending}
            className="ck-btn ck-btn-primary mt-6"
          >
            {createBoard.isPending ? "作成中..." : "新しくボードを作る"}
          </button>
        </form>
      </div>
    );
  }

  // 下に固定した「貼り付けて追加」とタブバーの分だけ、リストの末尾を空ける
  const listPadding = { paddingBottom: "calc(var(--tabbar-h) + 94px)" };
  const noRecipesAtAll = !recipes || recipes.length === 0;

  return (
    <>
      <div className="ck-screen">
        <h1 className="ck-title mb-3">Cookmark</h1>

        {/* 絞り込みは選択中のものだけを1行で見せ、タップでプッシュ遷移して選ぶ */}
        <div className="ck-list mb-5">
          <ValueRow
            label="カテゴリ"
            value={category}
            placeholder="すべて"
            onClick={() => setPicker("category")}
          />
          <ValueRow
            label="まとめ方"
            value={GROUP_OPTIONS.find((option) => option.value === groupBy)?.label}
            onClick={() => setPicker("group")}
          />
        </div>

        {recipesLoading ? (
          <p className="ck-meta py-8 text-center">読み込み中...</p>
        ) : filtered.length === 0 ? (
          <div
            className="flex flex-1 flex-col items-center justify-center gap-1 text-center"
            style={listPadding}
          >
            <p className="text-[20px] font-semibold">
              {noRecipesAtAll ? "レシピはまだありません" : "一致するレシピはありません"}
            </p>
            <p className="ck-meta">
              {noRecipesAtAll
                ? "下のボタンから追加しましょう"
                : "検索語や絞り込みを見直してみてください"}
            </p>
          </div>
        ) : groups ? (
          <div className="flex flex-col gap-5" style={listPadding}>
            {groups.map(([groupName, items]) => (
              <section key={groupName}>
                {/* まとめ方を選んだときだけ、グループ名を小さく添える */}
                <h2 className="px-4 pb-1.5 text-[13px] text-text-2">
                  {groupName}({items.length})
                </h2>
                <ul className="ck-list">
                  {items.map((recipe) => (
                    <li key={recipe.id}>
                      <RecipeCard
                        recipe={recipe}
                        adderName={memberNames.get(recipe.added_by)}
                        hideSubtitle
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <div style={listPadding}>
            <ul className="ck-list">
              {filtered.map((recipe) => (
                <li key={recipe.id}>
                  <RecipeCard
                    recipe={recipe}
                    adderName={memberNames.get(recipe.added_by)}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {picker === "category" && (
        <OptionPicker
          title="カテゴリ"
          backLabel="Cookmark"
          options={categoryOptions("すべて")}
          value={category}
          onSelect={setCategory}
          onBack={() => setPicker(null)}
        />
      )}

      {picker === "group" && (
        <OptionPicker
          title="まとめ方"
          backLabel="Cookmark"
          options={GROUP_OPTIONS}
          value={groupBy}
          onSelect={setGroupBy}
          onBack={() => setPicker(null)}
        />
      )}

      <PasteBanner onOpen={handleOpenForm} />

      {formOpen && (
        <AddRecipeForm
          boardId={member.board_id}
          memberId={member.id}
          initial={formInitial}
          onClose={() => setFormOpen(false)}
          onAdded={(shortcode) => {
            lastAddedShortcodeRef.current = shortcode;
          }}
        />
      )}
    </>
  );
}
