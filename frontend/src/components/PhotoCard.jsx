import React from "react";
import { Check, Trash2, Scale, Eye, ShieldCheck, Folder, Smartphone, Laptop } from "lucide-react";
import { getImageUrl } from "../api";

export function getPlainQualityLabel(blurCategory) {
  if (blurCategory === "Clear") return "Sharp & Clear";
  if (blurCategory === "Slightly Blurry") return "Slightly Soft";
  return "Blurry Photo";
}

export function getPlainRecommendationLabel(photo) {
  if (photo.recommendation === "KEEP" || photo.is_protected_keep) {
    return "Recommended: Keep Best Shot";
  }
  if (photo.exact_group_id) return "Exact Duplicate Copy";
  if (photo.near_group_id) {
    return photo.similarity_percent
      ? `${photo.similarity_percent}% Similar Photo`
      : "Similar Photo";
  }
  if (photo.is_blurry) return "Blurry Photo";
  return "Unique Sharp Photo";
}

export default function PhotoCard({
  photo,
  isSelectedForDeletion = false,
  onKeepPhoto,
  onSelectForDeletion,
  onCompare,
  onViewDetails,
  rankNumber = null,
  rankExplanation = null,
}) {
  const photoId = photo.photo_id || photo.id;
  const isBestShot = photo.recommendation === "KEEP" || photo.is_protected_keep;
  const qualityText = getPlainQualityLabel(photo.blur_category);
  const recText = getPlainRecommendationLabel(photo);

  const qualityBadgeClass =
    photo.blur_category === "Clear"
      ? "bg-[#35452D]/10 text-[#35452D] dark:bg-[#A8B69A]/20 dark:text-[#A8B69A]"
      : photo.blur_category === "Slightly Blurry"
      ? "bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"
      : "bg-rose-500/15 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300";

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-3xl border-2 bg-white shadow-xs transition-all duration-200 dark:bg-[#252A23] ${
        isSelectedForDeletion
          ? "border-rose-600 ring-2 ring-rose-500/20 dark:border-rose-400"
          : isBestShot
          ? "border-[#35452D] dark:border-[#A8B69A]"
          : "border-[#E9E4D5] hover:border-[#A8B69A] dark:border-[#343B31]"
      }`}
    >
      {/* Large Photo Preview */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E9E4D5]/50 dark:bg-[#1A1E18]">
        <img
          src={getImageUrl(photo.url)}
          alt={photo.filename}
          loading="lazy"
          onClick={() => onViewDetails?.(photo)}
          className="h-full w-full cursor-pointer object-cover transition duration-300 hover:scale-105"
        />

        {rankNumber !== null && (
          <div
            className={`absolute top-3 left-3 rounded-full px-3.5 py-1 text-xs font-extrabold shadow-md ${
              rankNumber === 1
                ? "bg-[#35452D] text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]"
                : "bg-[#252A23]/80 text-[#F7F5EC]"
            }`}
          >
            Rank #{rankNumber}
          </div>
        )}

        {rankNumber === null && isBestShot && (
          <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#35452D] px-3 py-1 text-xs font-extrabold text-[#F7F5EC] shadow-md dark:bg-[#A8B69A] dark:text-[#252A23]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Best Photo (Keep)
          </div>
        )}

        {isSelectedForDeletion && (
          <div className="absolute top-3 right-3 rounded-full bg-rose-700 px-3 py-1 text-xs font-extrabold text-white shadow-md">
            Marked for Cleanup
          </div>
        )}
      </div>

      {/* Simple Metadata */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          {photo.folder_path && (
            <div
              className="mb-1 flex items-center gap-1 truncate text-[11px] font-bold text-[#35452D] dark:text-[#A8B69A]"
              title={photo.relative_path || photo.folder_path}
            >
              <Folder className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{photo.folder_path}</span>
            </div>
          )}
          <h4
            className="truncate text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]"
            title={photo.filename}
          >
            {photo.filename}
          </h4>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            {photo.source_type === "phone_iphone" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
                <Smartphone className="h-3 w-3" />
                iPhone
              </span>
            ) : photo.source_type === "phone_android" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                <Smartphone className="h-3 w-3" />
                Android
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E9E4D5]/90 px-2.5 py-0.5 text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
                <Laptop className="h-3 w-3" />
                Laptop
              </span>
            )}
            {photo.sync_status && (
              <span className="rounded-full bg-[#F7F5EC] px-2 py-0.5 text-[#252A23]/70 dark:bg-[#1E231C] dark:text-[#A8B69A]">
                {photo.sync_status}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#252A23]/65 dark:text-[#A8B69A]">
              File Size: <strong className="text-[#252A23] dark:text-[#F7F5EC]">{photo.size_formatted}</strong>
            </span>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${qualityBadgeClass}`}>
              {qualityText}
            </span>
          </div>

          <div className="mt-2.5 rounded-2xl bg-[#F7F5EC] px-3.5 py-2.5 text-xs dark:bg-[#1E231C]">
            <span className="block font-bold text-[#35452D] dark:text-[#A8B69A]">{recText}</span>
            {rankExplanation && (
              <p className="mt-1 text-[11px] leading-relaxed text-[#252A23]/75 dark:text-[#E9E4D5]/75">
                {rankExplanation}
              </p>
            )}
          </div>
        </div>

        {/* 4 Clear Action Buttons */}
        <div className="mt-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onKeepPhoto?.(photoId)}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-extrabold transition ${
                !isSelectedForDeletion
                  ? "bg-[#35452D] text-[#F7F5EC] shadow-xs dark:bg-[#A8B69A] dark:text-[#252A23]"
                  : "border border-[#E9E4D5] bg-[#F7F5EC] text-[#252A23] hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              KEEP PHOTO
            </button>

            <button
              type="button"
              onClick={() => onSelectForDeletion?.(photoId, isBestShot)}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-extrabold transition ${
                isSelectedForDeletion
                  ? "bg-rose-700 text-white shadow-xs hover:bg-rose-800"
                  : "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
              }`}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              SELECT TO DELETE
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onCompare?.(photo)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-white px-2.5 py-2 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5]/60 dark:border-[#384035] dark:bg-[#1E231C] dark:text-[#A8B69A]"
            >
              <Scale className="h-3.5 w-3.5 shrink-0" />
              COMPARE
            </button>

            <button
              type="button"
              onClick={() => onViewDetails?.(photo)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-white px-2.5 py-2 text-xs font-bold text-[#252A23] transition hover:bg-[#E9E4D5]/60 dark:border-[#384035] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              VIEW DETAILS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
