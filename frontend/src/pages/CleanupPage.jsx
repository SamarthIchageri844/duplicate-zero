import React, { useState } from "react";
import {
  Trash2,
  ArrowLeft,
  ShieldAlert,
  CheckCircle2,
  Images,
  HardDrive,
} from "lucide-react";
import { getImageUrl } from "../api";
import { formatBytes } from "../utils/photoHelpers";

export default function CleanupPage({
  session,
  selectedIds,
  onKeepPhoto,
  onCancel,
  onConfirmDelete,
  isDeleting,
  lastCleanupResult,
  onGoToUpload,
}) {
  const [askConfirmation, setAskConfirmation] = useState(false);

  if (!session) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <HardDrive className="mx-auto h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
        <h2 className="mt-4 font-serif text-3xl text-[#252A23] dark:text-[#F7F5EC]">
          Nothing to Clean Up Yet
        </h2>
        <p className="mt-2 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
          Upload and scan photos first, then select any duplicate or blurry photos you want to remove.
        </p>
        <button
          type="button"
          onClick={onGoToUpload}
          className="mt-6 rounded-2xl bg-[#35452D] px-7 py-4 text-base font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          UPLOAD PHOTOS
        </button>
      </div>
    );
  }

  const selectedPhotos = session.photos.filter((p) => selectedIds.includes(p.id));
  const totalRecoverableBytes = selectedPhotos.reduce((sum, p) => sum + p.size_bytes, 0);
  const selectedKeepCount = selectedPhotos.filter((p) => p.is_protected_keep).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-4 animate-fade-slide">
      <div className="text-center">
        <h1 className="font-serif text-3xl text-[#252A23] dark:text-[#F7F5EC] sm:text-4xl">
          Cleanup Summary
        </h1>
        <p className="mt-1.5 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
          Review the photos you selected before permanently deleting them.
        </p>
      </div>

      {/* Joyful Success Banner after Deletion */}
      {lastCleanupResult && (
        <div className="flex items-center justify-between gap-4 rounded-3xl border border-[#35452D]/30 bg-[#35452D] p-5 text-[#F7F5EC] shadow-md dark:bg-[#2C3A25]">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-7 w-7 shrink-0 text-[#A8B69A]" />
            <div>
              <p className="text-base font-extrabold">Cleanup Completed Successfully!</p>
              <p className="text-sm opacity-90">
                Removed {lastCleanupResult.deleted_count} photo(s) and recovered{" "}
                <strong>{lastCleanupResult.freed_formatted}</strong> of storage.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Two Big Clear Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 text-center shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <Images className="mx-auto h-8 w-8 text-[#35452D] dark:text-[#A8B69A]" />
          <p className="mt-2 text-xs font-bold tracking-wider text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
            Selected Photos
          </p>
          <p className="mt-1 text-4xl font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
            {selectedPhotos.length}
          </p>
        </div>

        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 text-center shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <HardDrive className="mx-auto h-8 w-8 text-[#35452D] dark:text-[#A8B69A]" />
          <p className="mt-2 text-xs font-bold tracking-wider text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
            Storage That Can Be Recovered
          </p>
          <p className="mt-1 text-4xl font-extrabold text-[#35452D] dark:text-[#A8B69A]">
            {formatBytes(totalRecoverableBytes)}
          </p>
        </div>
      </div>

      {/* Selected Photos Preview */}
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        {selectedPhotos.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-base font-bold text-[#252A23] dark:text-[#F7F5EC]">
              No photos are currently selected for deletion.
            </p>
            <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
              Go back to Results and click <strong>SELECT FOR DELETION</strong> on any photo you want to remove.
            </p>
          </div>
        ) : (
          <>
            {selectedKeepCount > 0 && (
              <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-xs font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <span>
                  Heads up: {selectedKeepCount} selected photo(s) were originally recommended as the
                  sharpest KEEP image. Double-check below before confirming deletion.
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
              {selectedPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-2xl border border-[#E9E4D5] bg-[#F7F5EC] dark:border-[#343B31] dark:bg-[#1E231C]"
                >
                  <img
                    src={getImageUrl(photo.url)}
                    alt={photo.filename}
                    className="h-28 w-full object-cover"
                  />
                  <div className="p-2.5">
                    <p className="truncate text-xs font-bold text-[#252A23] dark:text-[#F7F5EC]">
                      {photo.filename}
                    </p>
                    <p className="text-[11px] text-[#252A23]/65 dark:text-[#A8B69A]">
                      {photo.size_formatted}
                    </p>
                    <button
                      type="button"
                      onClick={() => onKeepPhoto(photo.id)}
                      className="mt-2 w-full rounded-lg bg-[#E9E4D5] py-1.5 text-[11px] font-bold text-[#35452D] transition hover:bg-[#d8d1be] dark:bg-[#31382E] dark:text-[#A8B69A]"
                    >
                      Keep Instead
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* CANCEL & CONFIRM DELETE Large Buttons */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E9E4D5] pt-6 dark:border-[#343B31] sm:grid-cols-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] px-6 py-4 text-base font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <ArrowLeft className="h-5 w-5" />
            CANCEL
          </button>

          <button
            type="button"
            disabled={selectedPhotos.length === 0 || isDeleting}
            onClick={() => setAskConfirmation(true)}
            className="flex items-center justify-center gap-2 rounded-2xl bg-rose-700 px-6 py-4 text-base font-extrabold text-white shadow-md transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-5 w-5" />
            CONFIRM DELETE
          </button>
        </div>
      </div>

      {/* Explicit Confirmation Dialog before Deleting Any Files */}
      {askConfirmation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#252A23]/70 p-4 backdrop-blur-sm"
          onClick={() => !isDeleting && setAskConfirmation(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#E9E4D5] bg-[#F7F5EC] p-6 shadow-2xl dark:border-[#3A4336] dark:bg-[#252A23]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-400">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-center text-xl font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Delete {selectedPhotos.length} Photo(s)?
            </h3>
            <p className="mt-2 text-center text-sm text-[#252A23]/75 dark:text-[#E9E4D5]/80">
              This will permanently remove the selected photo(s) from your workspace and recover{" "}
              <strong>{formatBytes(totalRecoverableBytes)}</strong>. This action cannot be undone.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setAskConfirmation(false)}
                className="rounded-xl border border-[#E9E4D5] bg-white py-3 text-sm font-extrabold text-[#252A23] hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              >
                No, Go Back
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  await onConfirmDelete();
                  setAskConfirmation(false);
                }}
                className="rounded-xl bg-rose-700 py-3 text-sm font-extrabold text-white hover:bg-rose-800 disabled:opacity-60"
              >
                {isDeleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
