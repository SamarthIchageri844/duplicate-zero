import React, { useState } from "react";
import { ShieldAlert, Trash2, ArrowLeft, X } from "lucide-react";
import { getImageUrl } from "../api";

export default function ConfirmCleanupModal({
  isOpen,
  selectedPhotos = [],
  totalSelectedFormatted = "0 B",
  onCancel,
  onConfirm,
  isDeleting = false,
}) {
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);

  if (!isOpen) return null;

  const protectedKeepCount = selectedPhotos.filter(
    (p) => p.is_protected_keep || p.recommendation === "KEEP"
  ).length;
  const needsOverride = protectedKeepCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#252A23]/75 p-4 backdrop-blur-sm"
      onClick={() => !isDeleting && onCancel()}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-3xl border border-[#E9E4D5] bg-[#F7F5EC] shadow-2xl dark:border-[#3A4336] dark:bg-[#252A23]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#E9E4D5] bg-white px-6 py-5 dark:border-[#343B31] dark:bg-[#1E231C]">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                Confirm Photo Cleanup
              </h3>
              <p className="text-xs text-[#252A23]/70 dark:text-[#E9E4D5]/75">
                Please double-check the photos below before deleting them.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[#252A23]/60 hover:bg-[#E9E4D5] dark:text-[#E9E4D5]/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Selected Photo Summary & Previews */}
        <div className="max-h-72 overflow-y-auto p-6">
          <div className="mb-4 grid grid-cols-2 gap-3 rounded-2xl bg-[#E9E4D5]/75 p-4 text-center dark:bg-[#2F362C]">
            <div>
              <span className="block text-xs font-bold text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
                Selected Photos
              </span>
              <span className="text-2xl font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                {selectedPhotos.length}
              </span>
            </div>
            <div>
              <span className="block text-xs font-bold text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
                Storage to Recover
              </span>
              <span className="text-2xl font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                {totalSelectedFormatted}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {selectedPhotos.map((photo) => {
              const isBest = photo.is_protected_keep || photo.recommendation === "KEEP";
              return (
                <div
                  key={photo.id}
                  className={`overflow-hidden rounded-2xl border bg-white dark:bg-[#1E231C] ${
                    isBest ? "border-amber-500 ring-1 ring-amber-400" : "border-[#E9E4D5] dark:border-[#343B31]"
                  }`}
                >
                  <img
                    src={getImageUrl(photo.url)}
                    alt={photo.filename}
                    className="h-24 w-full object-cover"
                  />
                  <div className="p-2">
                    <p className="truncate text-[11px] font-bold text-[#252A23] dark:text-[#F7F5EC]">
                      {photo.filename}
                    </p>
                    <p className="text-[10px] text-[#252A23]/65 dark:text-[#A8B69A]">
                      {photo.size_formatted}
                    </p>
                    {isBest && (
                      <span className="mt-1 inline-block rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800 dark:text-amber-300">
                        Best Shot
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Safety Check & Big CANCEL / CONFIRM DELETE Buttons */}
        <div className="border-t border-[#E9E4D5] bg-white px-6 py-5 dark:border-[#343B31] dark:bg-[#1E231C]">
          {needsOverride && (
            <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-amber-500/50 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
              <input
                type="checkbox"
                checked={overrideConfirmed}
                onChange={(e) => setOverrideConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#35452D]"
              />
              <span>
                <strong>Warning:</strong> You selected {protectedKeepCount} photo(s) recommended as
                the sharpest <strong>Best Photo</strong> in a duplicate group. Check this box to
                confirm you still want to delete them.
              </span>
            </label>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setOverrideConfirmed(false);
                onCancel();
              }}
              disabled={isDeleting}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] py-3.5 text-sm font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#252A23] dark:text-[#F7F5EC]"
            >
              <ArrowLeft className="h-4 w-4" />
              CANCEL
            </button>

            <button
              type="button"
              disabled={isDeleting || (needsOverride && !overrideConfirmed)}
              onClick={async () => {
                await onConfirm(needsOverride);
                setOverrideConfirmed(false);
              }}
              className="flex items-center justify-center gap-2 rounded-2xl bg-rose-700 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" />
              {isDeleting ? "DELETING..." : "CONFIRM DELETE"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
