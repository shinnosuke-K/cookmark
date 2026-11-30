"use client";

import { usePathname } from "next/navigation";
import { createContext, use, useMemo, useState, useSyncExternalStore } from "react";

/**
 * 一覧画面(ホーム・アーカイブ)の検索。検索欄は画面下、タブバーの横の丸いボタンから
 * 開く(components/TabBar.tsx)。入力欄がタブバー側、絞り込みがページ側にあるので、
 * キーワードをここで共有する。画面を移ったらキーワードは捨てる。
 */

interface SearchState {
  keyword: string;
  open: boolean;
}

interface SearchContextValue extends SearchState {
  setKeyword: (keyword: string) => void;
  setOpen: (open: boolean) => void;
}

const CLOSED: SearchState = { keyword: "", open: false };
const SearchContext = createContext<SearchContextValue | null>(null);

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // どの画面で入れたキーワードかを一緒に持ち、別の画面では空として扱う
  const [state, setState] = useState<SearchState & { path: string }>({ ...CLOSED, path: pathname });
  const current = state.path === pathname ? state : CLOSED;

  const value = useMemo<SearchContextValue>(
    () => ({
      keyword: current.keyword,
      open: current.open,
      setKeyword: (keyword) => setState({ keyword, open: true, path: pathname }),
      // 閉じるときはキーワードも消して、絞り込みを解く
      setOpen: (open) => setState({ keyword: "", open, path: pathname }),
    }),
    [current.keyword, current.open, pathname],
  );

  return <SearchContext value={value}>{children}</SearchContext>;
}

export function useSearch() {
  const value = use(SearchContext);
  if (!value) throw new Error("useSearch must be used within SearchProvider");
  return value;
}

function subscribeViewport(onChange: () => void) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  viewport.addEventListener("resize", onChange);
  viewport.addEventListener("scroll", onChange);
  return () => {
    viewport.removeEventListener("resize", onChange);
    viewport.removeEventListener("scroll", onChange);
  };
}

function keyboardInset(): number {
  const viewport = window.visualViewport;
  if (!viewport) return 0;
  return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
}

/**
 * ソフトウェアキーボードが画面下を覆っている高さ(px)。iOSでは下に固定した要素が
 * キーボードの裏に隠れるため、下の検索欄をこの分だけ持ち上げる。
 */
export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribeViewport, keyboardInset, () => 0);
}
