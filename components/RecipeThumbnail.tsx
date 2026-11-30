"use client";

import { Image as ImageIcon } from "@phosphor-icons/react/dist/csr/Image";
import { usePhotoUrl } from "@/lib/photos";

interface RecipeThumbnailProps {
  photoPath: string | null;
  /** 一辺のpx。リストの行は56、今夜は大きめ */
  size?: number;
  className?: string;
}

/**
 * レシピのサムネイル。ユーザーがアップロードした写真があれば署名付きURLで表示し、
 * なければグレー地にアイコンを出す(photosバケットは非公開のためgetPublicUrlは使えない)。
 */
export function RecipeThumbnail({
  photoPath,
  size = 56,
  className = "",
}: RecipeThumbnailProps) {
  const { data: url } = usePhotoUrl(photoPath);
  const iconSize = Math.max(18, Math.round(size * 0.34));

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg ${url ? "" : "ck-placeholder"} ${className}`}
      style={{ width: size, height: size }}
    >
      {url ? (
        // 署名付きURLは1時間で失効するためnext/imageの最適化には載せない
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <ImageIcon size={iconSize} className="text-text-3" />
      )}
    </div>
  );
}
