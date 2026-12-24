"use client";

import { Glass } from "@/components/Glass";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * iOS標準の画面部品(グループ化リストの行、スイッチ、プッシュ遷移の画面、選択リスト)。
 * 見た目は app/globals.css の ck-list / ck-row などのクラスが持ち、ここは構造だけを担う。
 */

/** 行の右端の「>」。プッシュ遷移する行に付ける。 */
export function Chevron() {
  return <CaretRight size={14} weight="bold" className="ck-chevron" />;
}

interface ValueRowProps {
  label: string;
  /** 選択中の値。未選択なら placeholder を薄く出す。 */
  value?: string | null;
  placeholder?: string;
  onClick: () => void;
}

/** 「ラベル ... 選択中の値 >」の行。タップでプッシュ遷移して選ぶ。 */
export function ValueRow({ label, value, placeholder = "なし", onClick }: ValueRowProps) {
  return (
    <button type="button" className="ck-row" onClick={onClick}>
      <span className="flex-none">{label}</span>
      <span className="ck-row-value">{value || placeholder}</span>
      <Chevron />
    </button>
  );
}

interface SwitchRowProps {
  label: string;
  /** ラベルの下に小さく添える補足(任意)。 */
  detail?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

/** 「ラベル ... スイッチ」の行。行全体がタップ領域になる。 */
export function SwitchRow({ label, detail, checked, onChange }: SwitchRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="ck-row"
      onClick={() => onChange(!checked)}
    >
      <span className="flex min-w-0 flex-1 flex-col py-1.5">
        <span>{label}</span>
        {detail && <span className="text-[13px] text-text-2">{detail}</span>}
      </span>
      <span className="ck-switch" aria-checked={checked} />
    </button>
  );
}

interface PushScreenProps {
  title: string;
  /** 丸い戻るボタンの読み上げ名。 */
  backLabel?: string;
  onBack: () => void;
  /** バー右側の操作(任意)。 */
  trailing?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * 右からスライドして重なる画面(プッシュ遷移)。選択リストや、詳細の下位ページに使う。
 * ルートは変えず、開いている間だけ全画面を覆う。Escapeでも戻れる。
 */
export function PushScreen({
  title,
  backLabel = "戻る",
  onBack,
  trailing,
  children,
}: PushScreenProps) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onBack();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  // 常にユーザー操作で開かれるため、プリレンダー時にここへは来ない
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="ck-anim-push fixed inset-0 z-[55] flex flex-col overflow-y-auto bg-bg"
      style={{
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)",
      }}
    >
      <div className="ck-navbar sticky top-0 z-10 bg-bg px-4 py-1.5">
        <button
          data-glass-host=""
          type="button"
          className="ck-barbtn ck-barbtn-icon justify-self-start"
          aria-label={backLabel}
          onClick={onBack}
        >
          <Glass />
          <CaretLeft size={20} weight="bold" />
        </button>
        <span className="ck-navbar-title">{title}</span>
        <span className="justify-self-end">{trailing}</span>
      </div>
      <div className="flex flex-1 flex-col px-4 pt-3">{children}</div>
    </div>,
    document.body,
  );
}

interface OptionPickerProps<T extends string> {
  title: string;
  backLabel?: string;
  options: { value: T | null; label: string }[];
  value: T | null;
  /** 選ぶと即座に反映する。 */
  onSelect: (next: T | null) => void;
  onBack: () => void;
  /**
   * 選んだあともこの画面に留まる(既定は前の画面へ戻る)。外観のように、選んだ結果を
   * その場で見比べたい設定に使う。
   */
  stayOnSelect?: boolean;
}

/** プッシュ遷移先の単一選択リスト。選択中の行にチェックを付ける。 */
export function OptionPicker<T extends string>({
  title,
  backLabel,
  options,
  value,
  onSelect,
  onBack,
  stayOnSelect = false,
}: OptionPickerProps<T>) {
  return (
    <PushScreen title={title} backLabel={backLabel} onBack={onBack}>
      <div className="ck-list" role="radiogroup" aria-label={title}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value ?? "__none"}
              type="button"
              role="radio"
              aria-checked={selected}
              className="ck-row"
              onClick={() => {
                onSelect(option.value);
                if (!stayOnSelect) onBack();
              }}
            >
              <span className="flex-1">{option.label}</span>
              {selected && <Check size={18} weight="bold" className="flex-none text-accent" />}
            </button>
          );
        })}
      </div>
    </PushScreen>
  );
}
