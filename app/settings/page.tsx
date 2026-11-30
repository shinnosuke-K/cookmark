"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { OptionPicker, ValueRow } from "@/components/ios";
import { useToast } from "@/components/Toast";
import { useBoard, useMyMember, useRotateInviteToken } from "@/lib/board";
import { THEME_OPTIONS, setThemeSetting, useThemeSetting } from "@/lib/theme";

const COPIED_RESET_MS = 2400;

export default function SettingsPage() {
  const toast = useToast();
  const { data: member, isPending: memberLoading } = useMyMember();
  const { data: board, isPending: boardLoading } = useBoard(member?.board_id);
  const rotateInviteToken = useRotateInviteToken(board?.id);
  const themeSetting = useThemeSetting();
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    },
    [],
  );

  const inviteUrl = useMemo(() => {
    if (!board || typeof window === "undefined") return null;
    return `${window.location.origin}/join/${board.invite_token}`;
  }, [board]);

  async function handleCopy() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast("招待URLをコピーしました");
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => setCopied(false), COPIED_RESET_MS);
    } catch {
      toast("コピーに失敗しました。長押しで手動コピーしてください");
    }
  }

  function handleRotate() {
    if (!board) return;
    rotateInviteToken.mutate(undefined, {
      onSuccess: () => {
        setRotateConfirmOpen(false);
        // 旧URLをコピー済みでも新URLはクリップボードにないため表示をリセットする
        setCopied(false);
        toast("招待URLを再発行しました");
      },
      onError: () => {
        setRotateConfirmOpen(false);
        toast("再発行に失敗しました。もう一度お試しください");
      },
    });
  }

  // boardクエリはmemberが無い間は無効(=pendingのまま)なので、member確定後だけ見る
  if (memberLoading || (member && boardLoading)) {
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

  return (
    <div className="ck-screen">
      <h1 className="ck-title mb-3">設定</h1>

      <div className="ck-list mb-5">
        <div className="ck-row">
          <span className="flex-none">表示名</span>
          <span className="ck-row-value">{member.display_name}</span>
        </div>
        <ValueRow
          label="外観"
          value={THEME_OPTIONS.find((option) => option.value === themeSetting)?.label}
          onClick={() => setThemePickerOpen(true)}
        />
      </div>

      {/*
        招待URLはiOSでサイトデータが消えて匿名セッションを失ったときの
        唯一の復帰導線なので、設定画面に常時出しておく。
      */}
      <div className="ck-list">
        <div className="ck-row">
          <span className="flex-none">招待URL</span>
          <input
            className="ck-field text-right text-text-2"
            value={inviteUrl ?? ""}
            readOnly
            aria-label="招待URL"
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
        <button type="button" onClick={handleCopy} className="ck-row text-accent">
          {copied ? "コピーしました" : "招待URLをコピー"}
        </button>
        <button
          type="button"
          onClick={() => setRotateConfirmOpen(true)}
          disabled={rotateInviteToken.isPending}
          className="ck-row text-danger disabled:opacity-40"
        >
          招待URLを再発行
        </button>
      </div>
      <p className="ck-footnote">
        このURLをパートナーに送るとボードに参加できます。iOSでアプリのデータが消えてログインできなくなった場合も、このURLからもう一度参加できます。
      </p>

      {themePickerOpen && (
        <OptionPicker
          title="外観"
          backLabel="設定"
          options={THEME_OPTIONS}
          value={themeSetting}
          // 選択肢に「なし」は無いので null は来ない
          onSelect={(next) => next && setThemeSetting(next)}
          onBack={() => setThemePickerOpen(false)}
          // 選んだ配色をその場で見比べられるよう、選択画面に留まる
          stayOnSelect
        />
      )}

      {rotateConfirmOpen && (
        <ConfirmDialog
          title="招待URLを再発行しますか?"
          body="今の招待URLは使えなくなります"
          confirmLabel="再発行"
          isPending={rotateInviteToken.isPending}
          onConfirm={handleRotate}
          onCancel={() => setRotateConfirmOpen(false)}
        />
      )}
    </div>
  );
}
