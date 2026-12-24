"use client";

import { Books } from "@phosphor-icons/react/dist/csr/Books";
import { ForkKnife } from "@phosphor-icons/react/dist/csr/ForkKnife";
import { Gear } from "@phosphor-icons/react/dist/csr/Gear";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { MoonStars } from "@phosphor-icons/react/dist/csr/MoonStars";
import { X } from "@phosphor-icons/react/dist/csr/X";
import type { Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Glass } from "@/components/Glass";
import { GlassLens } from "@/components/liquid-glass/glass-lens";
import { useKeyboardInset, useSearch } from "@/lib/search";

const TABS: { href: string; label: string; icon: Icon }[] = [
  { href: "/", label: "ホーム", icon: ForkKnife },
  { href: "/archive", label: "アーカイブ", icon: Books },
  { href: "/tonight", label: "今夜", icon: MoonStars },
  { href: "/settings", label: "設定", icon: Gear },
];

/** 検索できる一覧画面。ここではタブバーの右に丸い検索ボタンを出す。 */
const SEARCHABLE = ["/", "/archive"];

/**
 * 画面下部に浮かせるカプセル形のタブバー。選択中のタブはカプセル形の地とティント色の
 * 塗りアイコンで示す。タブを切り替えると、選択の地が Liquid Glass UI のレンズ
 * (components/liquid-glass、WebGL2)になって次のタブへ滑る。WebGL2 が使えない端末や
 * 「視差効果を減らす」設定では、地がそのまま切り替わる。
 * 一覧画面では右に丸い検索ボタンを並べ、押すとタブバーが検索欄と閉じるボタンに替わる。
 */
export function TabBar() {
  const pathname = usePathname();
  const search = useSearch();
  const keyboardInset = useKeyboardInset();

  // 招待参加は単独完結の画面、詳細はプッシュした画面(下に主ボタンを固定する)なので
  // どちらもタブバーは出さない
  if (pathname.startsWith("/join") || pathname.startsWith("/recipe")) return null;

  if (search.open) {
    return (
      <div
        className="ck-tabbar-wrap"
        // キーボードが出ている間は、その上端のすぐ上まで持ち上げる
        style={keyboardInset > 0 ? { bottom: keyboardInset + 8 } : undefined}
      >
        <div data-glass-host="" className="ck-bottomsearch">
          <Glass still />
          <MagnifyingGlass size={18} className="flex-none text-text-2" />
          <input
            value={search.keyword}
            onChange={(e) => search.setKeyword(e.target.value)}
            placeholder="検索"
            aria-label="タイトル・食材・メモで検索"
            type="search"
            enterKeyHint="search"
            autoFocus
          />
        </div>
        <button
          type="button"
          data-glass-host=""
          className="ck-roundbtn"
          aria-label="検索を閉じる"
          onClick={() => search.setOpen(false)}
        >
          <Glass />
          <X size={20} weight="bold" />
        </button>
      </div>
    );
  }

  const activeHref =
    TABS.find((tab) =>
      tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href),
    )?.href ?? null;

  return (
    <div className="ck-tabbar-wrap">
      <nav data-glass-host="" className="ck-tabbar">
        <Glass still />
        {/* レンズは role="tab" の要素と data-glass-highlight の地を目印に動く */}
        <div role="tablist" data-glass-host="" className="ck-tablist">
          <GlassLens value={activeHref} />
          {TABS.map((tab) => {
            const active = tab.href === activeHref;
            const TabIcon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                role="tab"
                aria-selected={active}
                aria-current={active ? "page" : undefined}
                className="ck-tab"
              >
                {active && (
                  <span aria-hidden data-glass-highlight="" className="ck-tab-highlight" />
                )}
                <span className="ck-tab-content">
                  <TabIcon size={24} weight={active ? "fill" : "regular"} />
                  <span>{tab.label}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
      {SEARCHABLE.includes(pathname) && (
        <button
          type="button"
          data-glass-host=""
          className="ck-roundbtn"
          aria-label="検索"
          onClick={() => search.setOpen(true)}
        >
          <Glass />
          <MagnifyingGlass size={22} weight="bold" />
        </button>
      )}
    </div>
  );
}
