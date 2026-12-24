"use client";

import { Glass } from "@/components/Glass";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Chevron, SwitchRow } from "@/components/ios";
import { RecipeThumbnail } from "@/components/RecipeThumbnail";
import { useToast } from "@/components/Toast";
import { useMyMember } from "@/lib/board";
import {
  useArchiveRecipes,
  useBoardMembers,
  useTodoRecipes,
  type Recipe,
} from "@/lib/recipes";

type Source = "todo" | "repeat";

function pickRandom(list: Recipe[]): Recipe | null {
  if (list.length === 0) return null;
  return list[Math.floor(Math.random() * list.length)];
}

export default function TonightPage() {
  const toast = useToast();
  const { data: member, isPending: memberLoading } = useMyMember();
  const { data: todoRecipes, isPending: todoLoading } = useTodoRecipes(
    member?.board_id,
  );
  const { data: archiveRecipes, isPending: archiveLoading } = useArchiveRecipes(
    member?.board_id,
  );
  const { data: members } = useBoardMembers(member?.board_id);

  const [source, setSource] = useState<Source>("todo");
  const [pick, setPick] = useState<Recipe | null>(null);

  const repeatRecipes = useMemo(
    () => (archiveRecipes ?? []).filter((r) => r.verdict === "repeat"),
    [archiveRecipes],
  );

  const pool = source === "todo" ? (todoRecipes ?? []) : repeatRecipes;
  const poolLoading = source === "todo" ? todoLoading : archiveLoading;

  // 表示元(source)の切り替えやデータ読み込み完了でpoolの中身が変わったら選び直す。
  // useEffectではなく、レンダー中にpoolの内容を前回と比較して直接setStateする。
  // 初期値はnull(まだ一度も選んでいない)にしておく。他の画面から移ってきたときは
  // 一覧がキャッシュ済みで、最初の描画からpoolが埋まっている。初期値をpoolKeyにすると
  // 「変化なし」と判定されて何も選ばれず、候補があるのに空表示になる。
  const poolKey = pool.map((r) => r.id).join(",");
  const [prevPoolKey, setPrevPoolKey] = useState<string | null>(null);
  if (poolKey !== prevPoolKey) {
    setPrevPoolKey(poolKey);
    setPick(pickRandom(pool));
  }

  /** 直前と同じ候補は出さない。候補が1件しかなければ引き直せない旨を伝える。 */
  function handleReroll() {
    const others = pool.filter((r) => r.id !== pick?.id);
    if (others.length === 0) {
      toast("他の候補がありません");
      return;
    }
    setPick(others[Math.floor(Math.random() * others.length)]);
  }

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

  const adderName = pick
    ? members?.find((m) => m.id === pick.added_by)?.display_name
    : undefined;
  const pickMeta = [
    pick?.category,
    pick?.author_handle ? `@${pick.author_handle}` : adderName ? `${adderName}が追加` : null,
  ]
    .filter(Boolean)
    .join(" ・ ");

  return (
    <div className="ck-screen">
      <h1 className="ck-title mb-3">今夜どうする</h1>

      <div className="ck-list mb-5">
        <SwitchRow
          label="リピート確定から選ぶ"
          checked={source === "repeat"}
          onChange={(next) => setSource(next ? "repeat" : "todo")}
        />
      </div>

      {poolLoading ? (
        <p className="ck-meta py-8 text-center">読み込み中...</p>
      ) : pick ? (
        <>
          <div className="ck-list">
            <Link href={`/recipe/${pick.id}`} className="ck-row py-3">
              <RecipeThumbnail photoPath={pick.photo_path} size={88} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[20px] leading-[1.25] font-semibold">{pick.title}</span>
                {pickMeta && <span className="ck-meta truncate">{pickMeta}</span>}
              </div>
              <Chevron />
            </Link>
          </div>

          <div className="ck-bottombar" style={{ bottom: "var(--tabbar-h)" }}>
            <button type="button" onClick={handleReroll} data-glass-host="" className="ck-btn ck-btn-primary">
              <Glass tinted />
              別のにする
            </button>
          </div>
        </>
      ) : (
        <p
          className="ck-meta flex flex-1 items-center justify-center"
          style={{ paddingBottom: "calc(var(--tabbar-h) + 24px)" }}
        >
          {source === "todo"
            ? "未挑戦のレシピがありません"
            : "リピート確定のレシピがまだありません"}
        </p>
      )}
    </div>
  );
}
