import React from "react";
import { ShieldCheck, Trash2, Check, Maximize2 } from "lucide-react";
import { getImageUrl } from "../api";

export default function SimplePhotoCard({
  photo,
  isSelectedForDeletion,
  isRecommendedKeep = false,
  onKeepPhoto,
  onSelectForDeletion,
  onPreview,
  showSimilarity = false,
}) {
  const photoId = photo.photo_id || photo.id;

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-3xl border-2 bg-white shadow-xs transition-all duration-200 dark:bg-[#252A23] ${
        isSelectedForDeletion
          ? "border-rose-600 ring-2 ring-rose-500/20 dark:border-rose-400"
          : isRecommendedKeep
          ? "border-[#35452D] dark:border-[#A8B69A]"
          : "border-[#E9E4D5] dark:border-[#343B31]"
      }`}
    >
      {/* Image Preview */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E9E4D5]/50 dark:bg-[#1A1E18]">
        <img
          src={getImageUrl(photo.url)}
          alt={photo.filename}
          loading="lazy"
          onClick={() => onPreview?.(photo)}
          className="h-full w-full cursor-pointer object-cover transition duration-300 hover:scale-105"
        />

        {/* Recommended KEEP badge (sharpest image in duplicate group) */}
        {isRecommendedKeep && (
          <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#35452D] px-3 py-1 text-xs font-extrabold text-[#F7F5EC] shadow-md dark:bg-[#A8B69A] dark:text-[#252A23]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Sharpest • Recommended Keep
          </div>
        )}

        {/* Quick zoom */}
        <button
          type="button"
          onClick={() => onPreview?.(photo)}
          aria-label={`Preview ${photo.filename}`}
          className="absolute top-3 right-3 rounded-full bg-[#252A23]/75 p-2 text-white backdrop-blur-xs transition hover:bg-[#35452D]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Simple Metadata */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <h4
            className="truncate text-base font-bold text-[#252A23] dark:text-[#F7F5EC]"
            title={photo.filename}
          >
            {photo.filename}
          </h4>

          <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-2xl bg-[#F7F5EC] p-3 text-xs dark:bg-[#1E231C]">
            <div>
              <span className="block text-[#252A23]/60 dark:text-[#A8B69A]">File Size</span>
              <span className="font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                {photo.size_formatted}
              </span>
            </div>
            <div>
              <span className="block text-[#252A23]/60 dark:text-[#A8B69A]">Sharpness</span>
              <span className="font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                {photo.sharpness_score}
              </span>
            </div>

            {showSimilarity && photo.similarity_percent != null && (
              <div className="col-span-2 border-t border-[#E9E4D5] pt-2 dark:border-[#343B31]">
                <span className="text-[#252A23]/60 dark:text-[#A8B69A]">Similarity: </span>
                <span className="font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                  {photo.similarity_percent}% Match
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Two Large Clear Action Buttons */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onKeepPhoto(photoId)}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-xs font-extrabold transition ${
              !isSelectedForDeletion
                ? "bg-[#35452D] text-[#F7F5EC] shadow-xs dark:bg-[#A8B69A] dark:text-[#252A23]"
                : "border border-[#E9E4D5] bg-[#F7F5EC] text-[#252A23] hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            }`}
          >
            <Check className="h-4 w-4 shrink-0" />
            KEEP PHOTO
          </button>

          <button
            type="button"
            onClick={() => onSelectForDeletion(photoId)}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-xs font-extrabold transition ${
              isSelectedForDeletion
                ? "bg-rose-700 text-white shadow-xs hover:bg-rose-800"
                : "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-900/50"
            }`}
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            SELECT FOR DELETION
          </button>
        </div>
      </div>
    </div>
  );
}
