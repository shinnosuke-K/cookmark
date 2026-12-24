"use client";

import { Glass } from "@/components/Glass";
import { EnvelopeOpen } from "@phosphor-icons/react/dist/csr/EnvelopeOpen";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "./Toast";
import { useJoinBoard } from "@/lib/board";

interface JoinScreenProps {
  /** 招待URLのトークン(ルートの動的セグメント) */
  inviteToken: string;
}

/**
 * 招待URLからボードに参加する単独画面(タブバーなし)。モック4e。
 * iOSでサイトデータが消えて匿名セッションを失った場合も、同じURLから
 * 同じボードへ入り直せる(join_board RPCは既存メンバーなら表示名を更新する)。
 */
export function JoinScreen({ inviteToken }: JoinScreenProps) {
  const toast = useToast();
  const router = useRouter();
  const joinBoard = useJoinBoard();
  const [name, setName] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast("名前を入力してください");
      return;
    }

    joinBoard.mutate(
      { token: inviteToken, name: trimmed },
      {
        onSuccess: () => {
          toast("ボードに参加しました!");
          router.replace("/");
        },
        onError: () =>
          toast("参加に失敗しました。招待URLをもう一度確認してください"),
      },
    );
  }

  return (
    <div className="flex flex-1 flex-col justify-center px-4 text-center">
      <EnvelopeOpen size={56} weight="fill" className="mx-auto text-accent" />

      <h1 className="ck-title mt-4 text-[28px]">
        招待されたボードに
        <br />
        参加します
      </h1>
      <p className="ck-meta mt-2 mb-8">
        夫婦でInstagramのレシピを共有・管理するアプリです
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col text-left">
        <div className="ck-list">
          <div className="ck-row">
            <input
              className="ck-field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="あなたの名前(例: 夫、妻)"
              aria-label="あなたの名前"
              autoFocus
            />
          </div>
        </div>
        <button
          data-glass-host=""
          type="submit"
          disabled={joinBoard.isPending}
          className="ck-btn ck-btn-primary mt-6"
        >
          <Glass tinted />
          {joinBoard.isPending ? "参加中..." : "参加する"}
        </button>
      </form>
    </div>
  );
}
