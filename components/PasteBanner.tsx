"use client";

import { extractAuthorHandle, parseInstagramUrl } from "@/lib/instagram";
import type { AddRecipeFormInitial } from "./AddRecipeForm";
import { Glass } from "./Glass";

interface PasteBannerProps {
  onOpen: (initial: AddRecipeFormInitial) => void;
}

/**
 * ホーム下部(タブバー直上)に固定する「貼り付けて追加」の主ボタン。
 * navigator.clipboard.readText() はユーザー操作起点でしか呼べない(iOSは毎回
 * ネイティブの許可UIが出る)ため、このタップハンドラの中でのみ呼び出す。
 * 拒否・失敗時もエラーにはせず、URL欄が空の追加フォームを開いて手動入力に
 * フォールバックする。
 */
export function PasteBanner({ onOpen }: PasteBannerProps) {
  async function handleTap() {
    let url = "";
    let authorHandle = "";
    try {
      const text = await navigator.clipboard.readText();
      const parsed = parseInstagramUrl(text);
      url = parsed?.cleanUrl ?? "";
      authorHandle = extractAuthorHandle(text) ?? "";
    } catch {
      // 読み取り拒否・未対応ブラウザ → フォームのURL欄で手動入力してもらう
    }
    onOpen({ url, title: "", authorHandle, category: null });
  }

  return (
    <div className="ck-bottombar" style={{ bottom: "var(--tabbar-h)" }}>
      <button type="button" data-glass-host="" onClick={handleTap} className="ck-btn ck-btn-primary">
        <Glass tinted />
        貼り付けて追加
      </button>
    </div>
  );
}
