"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BAR_COLOR, THEME_STORAGE_KEY, type Theme } from "./theme-init";

/**
 * 外観(ライト/ダーク)の切り替え。既定は「システム」で端末の設定に従う。設定画面で
 * ライトかダークを選ぶと、その値を localStorage に覚えて <html data-theme> に反映する
 * (配色は app/globals.css)。「システム」に戻すと保存した値を消し、また端末に従う。
 * 端末ごとの見た目の好みなので、DBには持たせない。
 */

/** 設定画面で選ぶ値。"system" は「選んでいない」状態で、保存はしない。 */
export type ThemeSetting = "system" | Theme;

export const THEME_OPTIONS: { value: ThemeSetting; label: string }[] = [
  { value: "system", label: "システム" },
  { value: "light", label: "ライト" },
  { value: "dark", label: "ダーク" },
];

const THEME_EVENT = "cookmark-theme-change";

function currentSetting(): ThemeSetting {
  const chosen = document.documentElement.dataset.theme;
  return chosen === "dark" || chosen === "light" ? chosen : "system";
}

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}

/**
 * ブラウザのバーの色(theme-color)を、選んだ配色に合わせる。metaはライト用とダーク用の
 * 2つがメディアクエリ付きで出ているので、選択があれば両方を同じ色に、「システム」なら
 * それぞれ元の色に戻す。
 */
function syncThemeColor(setting: ThemeSetting) {
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const own: Theme = (meta.getAttribute("media") ?? "").includes("dark") ? "dark" : "light";
    meta.setAttribute("content", BAR_COLOR[setting === "system" ? own : setting]);
  });
}

/** 保存済みの選択があれば、起動時にバーの色を合わせる。Providersで1回だけ呼ぶ。 */
export function useThemeColorSync() {
  useEffect(() => {
    const setting = currentSetting();
    if (setting !== "system") syncThemeColor(setting);
  }, []);
}

export function setThemeSetting(setting: ThemeSetting) {
  if (setting === "system") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = setting;
  }
  syncThemeColor(setting);
  try {
    if (setting === "system") {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, setting);
    }
  } catch {
    // 保存できない環境(プライベートブラウズ等)では、開いている間だけ反映する
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** いまの外観の設定。プリレンダー時は "system" を返す。 */
export function useThemeSetting(): ThemeSetting {
  return useSyncExternalStore(subscribe, currentSetting, () => "system");
}
