"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BAR_COLOR, THEME_STORAGE_KEY, type Theme } from "./theme-init";

/**
 * ダークモードの切り替え。既定は端末の設定に従い、設定画面のスイッチで選んだら
 * その値を localStorage に覚えて <html data-theme> に反映する(配色は app/globals.css)。
 * 端末ごとの見た目の好みなので、DBには持たせない。
 */

const THEME_EVENT = "cookmark-theme-change";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function isDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "dark") return true;
  if (chosen === "light") return false;
  return window.matchMedia(DARK_QUERY).matches;
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener("change", onChange);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    media.removeEventListener("change", onChange);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}

/** ブラウザのバーの色を、選んだ配色に合わせる(端末の設定と逆を選んだときにずれないように)。 */
function syncThemeColor(theme: Theme) {
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute("content", BAR_COLOR[theme]));
}

/** 保存済みの選択があれば、起動時にバーの色を合わせる。Providersで1回だけ呼ぶ。 */
export function useThemeColorSync() {
  useEffect(() => {
    const chosen = document.documentElement.dataset.theme;
    if (chosen === "dark" || chosen === "light") syncThemeColor(chosen);
  }, []);
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  syncThemeColor(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // 保存できない環境(プライベートブラウズ等)では、開いている間だけ反映する
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** いまダークで表示しているか。プリレンダー時は false を返す。 */
export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, isDark, () => false);
}
