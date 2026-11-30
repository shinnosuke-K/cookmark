"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

interface ConfirmDialogProps {
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel?: string;
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * 削除など取り消せない操作の確認。標準のアラートと同じ体裁(大きな角丸、左寄せの
 * タイトルと本文、下に横並びのカプセル形の2ボタン。実行側は赤)にする。
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = "キャンセル",
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  // 確認ダイアログは常にユーザー操作で開かれるため、プリレンダー時にここへは来ない
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="ck-anim-dialog fixed inset-0 z-60 flex items-center justify-center bg-black/40 p-6"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-[300px] rounded-[34px] bg-cell p-5 shadow-2xl"
      >
        <div className="px-2 pt-1 pb-5">
          <p className="text-[17px] font-semibold">{title}</p>
          {body && <p className="mt-1.5 text-[15px] text-text-2">{body}</p>}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="ck-btn ck-btn-secondary min-h-12 flex-1 !px-2 whitespace-nowrap !text-text"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="ck-btn ck-btn-secondary min-h-12 flex-1 !px-2 whitespace-nowrap !text-danger"
            disabled={isPending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
