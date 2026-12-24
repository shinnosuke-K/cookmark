"use client";

import { Glass } from "@/components/Glass";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { useEffect } from "react";
import { createPortal } from "react-dom";

interface SheetProps {
  /** バー中央のタイトル(スクリーンリーダー向けの見出し名も兼ねる) */
  label: string;
  /** 背景タップ・Escape・左上のボタンでの「閉じる」操作 */
  onClose: () => void;
  /** 左上の丸い×ボタンの読み上げ名。既定は「キャンセル」 */
  closeLabel?: string;
  /** シート下端に固定する主ボタンなど(任意)。 */
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * 下から出る標準のシート。画面の端から少し離して浮かせ、角を大きく丸める。
 * 上端にバー(左に丸い×ボタン、中央にタイトル)を持ち、
 * 中身はグループ化リストで組む。主ボタンは footer に渡すとシート下端に固定される。
 */
export function Sheet({
  label,
  onClose,
  closeLabel = "キャンセル",
  footer,
  children,
}: SheetProps) {
  // 開いている間は背面のスクロールを止め、Escapeで閉じられるようにする
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  // シートは常にユーザー操作で開かれるため、プリレンダー時にここへは来ない
  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        className="ck-anim-fade fixed inset-0 z-40 bg-black/40"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="ck-anim-sheet fixed inset-x-2 bottom-2 z-50 flex max-h-[90dvh] flex-col rounded-[36px] bg-bg shadow-2xl"
      >
        <div className="ck-navbar flex-none px-4 pt-4">
          <button
            data-glass-host=""
            type="button"
            className="ck-barbtn ck-barbtn-icon justify-self-start"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <Glass />
            <X size={20} weight="bold" />
          </button>
          <span className="ck-navbar-title">{label}</span>
          <span />
        </div>
        <div className="flex-1 overflow-y-auto px-4 pt-3 pb-4">{children}</div>
        <div
          className="flex flex-none flex-col px-4 pt-2"
          style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), 16px)" }}
        >
          {footer}
        </div>
      </div>
    </>,
    document.body,
  );
}
