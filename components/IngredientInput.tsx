"use client";

import { MinusCircle } from "@phosphor-icons/react/dist/csr/MinusCircle";
import { PlusCircle } from "@phosphor-icons/react/dist/csr/PlusCircle";
import { useMemo, useRef, useState } from "react";
import {
  frequentIngredients,
  normalizeIngredients,
  splitIngredients,
} from "@/lib/ingredients";
import type { IngredientAmount } from "@/lib/database.types";
import { useBoardIngredients } from "@/lib/recipes";

interface IngredientInputProps {
  /** 「よく使う:」候補チップの集計元(ボード内の全レシピ)。 */
  boardId: string | undefined;
  value: string[];
  onChange: (next: string[]) => void;
  /** 食材ごとの分量。あれば行の右側に出す(表示のみで、ここでは編集しない)。 */
  amounts?: IngredientAmount[] | null;
  /** ラベルの htmlFor と対応させるための入力欄のid。 */
  inputId: string;
}

/**
 * 食材の編集リスト(詳細画面からプッシュした先で使う)。1食材1行で、左の赤い「-」で削除、
 * 最後の行で追加する。Enter・「,」・「、」で確定し、フォーカスを外したときも未確定の
 * 入力を取りこぼさず確定する。下の緑の「+」の行は、ボード内でよく使う食材の候補。
 */
export function IngredientInput({
  boardId,
  value,
  onChange,
  amounts,
  inputId,
}: IngredientInputProps) {
  const [draft, setDraft] = useState("");
  // 日本語入力の変換中かどうか。変換中のEnterは「変換の確定」であって
  // チップの確定ではないため、ここで見分ける。
  const composingRef = useRef(false);
  const { data: allIngredients } = useBoardIngredients(boardId);
  const suggestions = useMemo(
    () => frequentIngredients(allIngredients ?? [], value),
    [allIngredients, value],
  );

  /** チップを足す。区切り文字を含んだ貼り付けは複数チップに割る(保存後の表示と揃える)。 */
  function addTokens(raw: string) {
    const tokens = splitIngredients(raw);
    if (tokens.length === 0) return;
    onChange(normalizeIngredients([...value, ...tokens]));
  }

  /** 入力中の文字列を確定してチップにする(入力欄は空に戻す)。 */
  function commitDraft(text: string) {
    setDraft("");
    addTokens(text);
  }

  /** 末尾が区切り文字なら確定する。確定したらtrueを返す。 */
  function commitOnSeparator(next: string): boolean {
    const match = next.match(/^(.*)[,、]$/);
    if (!match) return false;
    commitDraft(match[1]);
    return true;
  }

  function handleDraftChange(next: string) {
    // IME確定と同時に区切り文字が入るケースも拾えるよう、キーではなく入力値の
    // 末尾で判定する(「、」はスマホの日本語キーボードで打ちやすい)。ただし
    // 変換中の未確定文字列に含まれる「、」で切ってしまわないよう、変換が
    // 終わるまでは判定しない(compositionendで改めて見る)。
    if (composingRef.current) {
      setDraft(next);
      return;
    }
    if (commitOnSeparator(next)) return;
    setDraft(next);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    // 変換確定のEnter(keyCode 229 は古いブラウザ・一部IMEの互換用)は無視する。
    // ここを通すと未変換のかながそのままチップになり、変換もろとも失われる。
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;

    if (e.key === "Enter") {
      e.preventDefault();
      commitDraft(draft);
    } else if (e.key === "Backspace" && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ul className="ck-list">
        {value.map((item) => (
          <li key={item}>
            <div className="ck-row">
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v !== item))}
                aria-label={`${item}を削除`}
                className="-ml-2 flex size-11 flex-none items-center justify-center text-danger"
              >
                <MinusCircle size={22} weight="fill" />
              </button>
              <span className="min-w-0 flex-1 truncate">{item}</span>
              <span className="flex-none">
                {amounts?.find((amount) => amount.name === item)?.amount}
              </span>
            </div>
          </li>
        ))}
        <li>
          <div className="ck-row">
            <input
              id={inputId}
              className="ck-field"
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                composingRef.current = false;
                // 変換確定後の文字列を改めて見る。ブラウザによってcompositionendと
                // 最後のchangeの順序が違うため、両方で同じ判定を通す。
                commitOnSeparator(e.currentTarget.value);
              }}
              onBlur={() => commitDraft(draft)}
              placeholder="食材を追加"
              aria-label="食材を追加"
              enterKeyHint="done"
            />
          </div>
        </li>
      </ul>

      {suggestions.length > 0 && (
        <ul className="ck-list" aria-label="よく使う食材">
          {suggestions.map((item) => (
            <li key={item}>
              <button
                type="button"
                // 入力途中で候補をタップしたとき、blurでの確定→候補列の組み替えが
                // タップの途中で起きて別の候補に化けるのを防ぐ(blurさせない)。
                // 入力中の文字列はそのまま残す。
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addTokens(item)}
                className="ck-row text-accent"
              >
                <PlusCircle size={22} weight="fill" className="-ml-0.5 flex-none text-[var(--sys-green)]" />
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
