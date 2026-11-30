/**
 * ダークモードの選択のうち、サーバーコンポーネント(app/layout.tsx)からも読める部分。
 * フックを含む本体は lib/theme.ts("use client")にある。
 */

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "cookmark-theme";
/** ブラウザのバーの色(theme-color)。背景色(--sys-bg)と揃える。 */
export const BAR_COLOR: Record<Theme, string> = { light: "#f2f2f7", dark: "#000000" };

/**
 * 描画前に保存済みの選択を <html> へ反映するインラインスクリプト(app/layout.tsx)。
 * Reactの読み込みを待つと、開いた瞬間に一度だけ端末側の配色で描かれてしまうため。
 * バーの色(theme-color)はReactがmetaを描いたあとに lib/theme.ts の useThemeColorSync が合わせる。
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}})()`;
