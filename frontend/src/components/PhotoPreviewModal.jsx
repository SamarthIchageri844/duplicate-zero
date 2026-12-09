import React from "react";
import { X, ShieldCheck, CheckCircle2 } from "lucide-react";
import { getImageUrl } from "../api";
import { getPlainQualityLabel, getPlainRecommendationLabel } from "./PhotoCard";

export default function PhotoPreviewModal({ photo, onClose }) {
  if (!photo) return null;

  const isBest = photo.recommendation === "KEEP" || photo.is_protected_keep;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#252A23]/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E9E4D5] bg-[#F7F5EC] shadow-2xl dark:border-[#3A4336] dark:bg-[#252A23] md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close photo details"
          className="absolute top-4 right-4 z-10 rounded-full bg-[#252A23]/80 p-2 text-white transition hover:bg-[#35452D]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Large Photo Preview */}
        <div className="flex flex-1 items-center justify-center bg-[#1C201A] p-4">
          <img
            src={getImageUrl(photo.url)}
            alt={photo.filename}
            className="max-h-[65vh] w-auto rounded-xl object-contain"
          />
        </div>

        {/* Friendly Plain-English Details */}
        <div className="w-full overflow-y-auto p-6 md:w-88">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#35452D] px-3 py-1 text-xs font-extrabold text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]">
            {isBest ? <ShieldCheck className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            {getPlainRecommendationLabel(photo)}
          </div>

          <h3 className="mt-3 break-all text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
            {photo.filename}
          </h3>

          <div className="mt-4 space-y-3 rounded-2xl bg-white p-4 text-sm dark:bg-[#1E231C]">
            <div className="flex justify-between gap-2">
              <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Source</span>
              <span className="font-extrabold">
                {photo.source_type === "phone_iphone"
                  ? "iPhone"
                  : photo.source_type === "phone_android"
                  ? "Android Phone"
                  : "Laptop"}
              </span>
            </div>
            {photo.sync_status && (
              <div className="flex justify-between gap-2">
                <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Sync Status</span>
                <span className="font-extrabold">{photo.sync_status}</span>
              </div>
            )}
            {photo.folder_path && (
              <div className="flex justify-between gap-2">
                <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Folder</span>
                <span className="truncate font-extrabold" title={photo.relative_path}>
                  {photo.folder_path}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#252A23]/65 dark:text-[#A8B69A]">File Size</span>
              <span className="font-extrabold">{photo.size_formatted}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Photo Size</span>
              <span className="font-extrabold">
                {photo.width} × {photo.height} px
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Quality Status</span>
              <span className="font-extrabold">{getPlainQualityLabel(photo.blur_category)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Clarity Score</span>
              <span className="font-extrabold">{photo.sharpness_score}</span>
            </div>
            {photo.similarity_percent != null && (
              <div className="flex justify-between">
                <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Photo Similarity</span>
                <span className="font-extrabold">{photo.similarity_percent}% match</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full rounded-2xl bg-[#35452D] py-3.5 text-sm font-extrabold text-[#F7F5EC] transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
}
