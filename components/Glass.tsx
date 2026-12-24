"use client";

import { COHESION } from "@/components/liquid-glass/engine";
import { GlassLayer } from "@/components/liquid-glass/glass-layer";

// 近づいたガラスのボタン同士を1つに溶け合わせる効果は切る。エンジンは画面上の位置だけで
// 判定し重なり順を見ないので、シートの主ボタンが、その裏に隠れた検索ボタンと溶けて欠ける
COHESION.on = false;

interface GlassProps {
  /** 要素自身の背景色で塗ったガラスにする(主ボタンなど、色で意味を伝える部品) */
  tinted?: boolean;
  /** 押しても膨らませない(タブバーや検索欄など、ボタンではない面) */
  still?: boolean;
}

/**
 * 浮かせる部品の地を Liquid Glass UI のガラスにする。`data-glass-host=""` を付けた要素の
 * 最初の子として置く。WebGL2 が使えない端末では何もせず、要素の元のCSSの見た目が残る。
 * 透明なガラスは後ろの文字が透けて読みにくくならないよう、ぼかしと薄い色を重ねる。
 */
export function Glass({ tinted = false, still = false }: GlassProps) {
  if (tinted) return <GlassLayer material="tinted" swell={!still} />;
  return <GlassLayer material="clear" blur={8} tint={0.5} swell={!still} />;
}
