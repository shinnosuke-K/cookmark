"use client";

import { Glass } from "@/components/Glass";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Chevron } from "./ios";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { uploadRecipePhoto } from "@/lib/photos";
import {
  getRecipe,
  useMarkRecipeCooked,
  useRevertRecipeToTodo,
  type Recipe,
} from "@/lib/recipes";
import type { RecipeVerdict } from "@/lib/database.types";

interface CookedSheetProps {
  recipe: Recipe;
  onClose: () => void;
}

const VERDICT_TOAST: Record<"repeat" | "meh", string> = {
  repeat: "リピート確定で保存しました",
  meh: "イマイチで保存しました",
};

/**
 * 「作った!」ボトムシート。
 * 「リピート確定」「イマイチ」どちらかを押すと、その評価 + 任意のメモ/写真を保存して
 * 即クローズする。押さずに背景タップ/Escape/ハンドルで閉じた場合も、「作った」自体は
 * ボタンタップ時点で確定しているとみなし verdict=null で保存する
 * (押下後のクローズで二重保存しないよう choiceMade で判定する)。
 */
export function CookedSheet({ recipe, onClose }: CookedSheetProps) {
  const toast = useToast();
  const router = useRouter();
  // シートは選択と同時に即クローズするため、成功時の後処理(トースト・遷移)は
  // mutate()呼び出し時ではなくフック生成時のオプションに登録する
  // (詳しい理由はuseMarkRecipeCookedOptions側のコメント参照)。
  // 「作った!」はホームの全行に並ぶ大きなボタンで誤タップが起きやすく、シートを
  // 閉じただけでもレシピはアーカイブへ移る。保存直後のトーストに「元に戻す」を
  // 付けて、未挑戦へ戻せるようにする。
  const revert = useRevertRecipeToTodo({
    onSuccess: () => toast("未挑戦に戻しました"),
    onError: () => toast("戻せませんでした。詳細画面から「未挑戦に戻す」を押してください"),
  });
  const undoAction = {
    label: "元に戻す",
    onAction: () => revert.mutate({ id: recipe.id, boardId: recipe.board_id }),
  };
  const markCooked = useMarkRecipeCooked({
    onSuccess: (variables) => {
      if (variables.verdict) {
        toast(VERDICT_TOAST[variables.verdict], undoAction);
        router.push("/archive");
      } else {
        toast("作った!を保存しました(未評価)", undoAction);
      }
    },
    onError: () => toast("保存に失敗しました。もう一度お試しください"),
  });
  const [memo, setMemo] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const choiceMadeRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handlePhotoChange(file: File | null) {
    setPhotoFile(file);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
  }

  async function handleChoice(verdict: RecipeVerdict) {
    if (choiceMadeRef.current) return;
    choiceMadeRef.current = true;

    let photoPath: string | undefined;
    if (photoFile) {
      setUploading(true);
      try {
        photoPath = await uploadRecipePhoto({
          boardId: recipe.board_id,
          recipeId: recipe.id,
          file: photoFile,
        });
      } catch {
        toast("写真のアップロードに失敗しました。他の内容は保存します");
      } finally {
        setUploading(false);
      }
    }

    // メモ欄が空なら既存のメモ(Instagramのキャプションや詳細で書いたメモ)を
    // そのまま残す(nullを渡すと上書きで消えてしまう)。入力があれば、既存メモの
    // 前に置く(キャプションは長いので、後ろに足すと埋もれて見えなくなる)。
    // 一覧の行データは古いことがある(相手が詳細で直したメモを持っていない)ので、
    // 結合の土台には今の行を取り直して使う。取れなければ手元の値で続ける。
    const typed = memo.trim();
    let mergedMemo: string | undefined;
    if (typed) {
      const existing = (await getRecipe(recipe.id).catch(() => null))?.memo ?? recipe.memo;
      mergedMemo = existing ? `${typed}\n\n${existing}` : typed;
    }

    markCooked.mutate({
      id: recipe.id,
      boardId: recipe.board_id,
      verdict,
      memo: mergedMemo,
      photoPath,
    });
    onClose();
  }

  function handleDismiss() {
    if (!choiceMadeRef.current) {
      // 選ばずに閉じた場合も「作った!」タップ自体は確定として保存する
      choiceMadeRef.current = true;
      markCooked.mutate({ id: recipe.id, boardId: recipe.board_id, verdict: null });
    }
    onClose();
  }

  const busy = markCooked.isPending || uploading;

  return (
    <Sheet
      label="また作りたい?"
      closeLabel="閉じる"
      onClose={handleDismiss}
      footer={
        <div className="flex flex-col gap-2">
          <button
            data-glass-host=""
            type="button"
            disabled={busy}
            onClick={() => handleChoice("repeat")}
            className="ck-btn ck-btn-primary"
          >
            <Glass tinted />
            リピート確定
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleChoice("meh")}
            className="ck-btn ck-btn-secondary"
          >
            イマイチ
          </button>
        </div>
      }
    >
      <div className="ck-list">
        <div className="ck-row font-semibold">
          <span className="truncate">{recipe.title}</span>
        </div>
        <div className="ck-row">
          <input
            className="ck-field"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="メモ(味付けなど)"
            aria-label="メモ(任意)"
          />
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handlePhotoChange(e.target.files?.[0] ?? null)}
        />
        <button type="button" onClick={() => fileInputRef.current?.click()} className="ck-row">
          <span className="flex-none">写真</span>
          <span className="ck-row-value">
            {uploading ? "アップロード中..." : photoFile ? "変更" : "追加"}
          </span>
          {photoPreview && (
            // 選択直後のローカルプレビュー(object URL)なのでnext/imageには載せない
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoPreview} alt="" className="size-8 flex-none rounded-md object-cover" />
          )}
          <Chevron />
        </button>
      </div>
      <p className="ck-footnote">選ばずに閉じても「作った」は保存されます(未評価)。</p>
    </Sheet>
  );
}
