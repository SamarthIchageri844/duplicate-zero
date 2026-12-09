import React, { useState } from "react";
import { ShieldAlert, Trash2, ArrowLeft, X, Smartphone, Laptop, Info } from "lucide-react";
import { getImageUrl } from "../api";

export default function ConfirmCleanupModal({
  isOpen,
  selectedPhotos = [],
  totalSelectedFormatted = "0 B",
  phonePairings = {},
  onCancel,
  onConfirm,
  isDeleting = false,
}) {
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [deleteScope, setDeleteScope] = useState("laptop_only");
  const [confirmPhoneDelete, setConfirmPhoneDelete] = useState(false);

  if (!isOpen) return null;

  const protectedKeepCount = selectedPhotos.filter(
    (p) => p.is_protected_keep || p.recommendation === "KEEP"
  ).length;
  const needsOverride = protectedKeepCount > 0;

  const androidPhotos = selectedPhotos.filter(
    (p) => p.source_type === "phone_android"
  );
  const iphonePhotos = selectedPhotos.filter(
    (p) => p.source_type === "phone_iphone"
  );
  const laptopPhotos = selectedPhotos.filter(
    (p) => !p.source_type?.startsWith("phone_")
  );
  const phonePhotos = [...androidPhotos, ...iphonePhotos];
  const hasPhonePhotos = phonePhotos.length > 0;

  const androidSupportsRemote = Boolean(phonePairings?.android?.supports_remote_delete);
  const iphoneSupportsRemote = Boolean(phonePairings?.iphone?.supports_remote_delete);
  const isBrowserOnlyPhone =
    (androidPhotos.length > 0 && !androidSupportsRemote) ||
    (iphonePhotos.length > 0 && !iphoneSupportsRemote);

  const phoneConfirmBlocked =
    hasPhonePhotos && deleteScope === "laptop_and_phone" && !confirmPhoneDelete;

  const resetAndCancel = () => {
    setOverrideConfirmed(false);
    setConfirmPhoneDelete(false);
    setDeleteScope("laptop_only");
    onCancel();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#252A23]/75 p-4 backdrop-blur-sm"
      onClick={() => !isDeleting && resetAndCancel()}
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
                Review which copies will be deleted before confirming.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={resetAndCancel}
            className="rounded-lg p-1.5 text-[#252A23]/60 hover:bg-[#E9E4D5] dark:text-[#E9E4D5]/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Selected Photo Summary & Source Breakdown */}
        <div className="max-h-96 overflow-y-auto p-6 space-y-4">
          <div className="space-y-3 rounded-2xl bg-[#E9E4D5]/75 p-4 dark:bg-[#2F362C]">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/80 p-2.5 dark:bg-[#252A23]">
                <span className="block text-[10px] font-bold text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
                  Laptop Selected
                </span>
                <span className="text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                  {laptopPhotos.length}
                </span>
              </div>
              <div className="rounded-xl bg-white/80 p-2.5 dark:bg-[#252A23]">
                <span className="block text-[10px] font-bold text-emerald-800 uppercase dark:text-emerald-300">
                  Android Selected
                </span>
                <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                  {androidPhotos.length}
                </span>
              </div>
              <div className="rounded-xl bg-white/80 p-2.5 dark:bg-[#252A23]">
                <span className="block text-[10px] font-bold text-sky-800 uppercase dark:text-sky-300">
                  iPhone Selected
                </span>
                <span className="text-lg font-extrabold text-sky-700 dark:text-sky-300">
                  {iphonePhotos.length}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#252A23]/10 pt-3 text-center dark:border-white/10">
              <div>
                <span className="block text-xs font-bold text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
                  Total Photos Selected
                </span>
                <span className="text-2xl font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                  {selectedPhotos.length}
                </span>
              </div>
              <div>
                <span className="block text-xs font-bold text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
                  Estimated Storage to Free
                </span>
                <span className="text-2xl font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                  {totalSelectedFormatted}
                </span>
              </div>
            </div>
          </div>

          {hasPhonePhotos && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <span>
                <strong>Browser Upload Safety Note:</strong> Uploaded copies from{" "}
                <strong>Android</strong> ({androidPhotos.length}) and{" "}
                <strong>iPhone</strong> ({iphonePhotos.length}) are removed from this DuplicateZero
                session &amp; laptop folder. Ordinary web browsers cannot delete original photos
                from your phone gallery automatically.
              </span>
            </div>
          )}

          {/* Two-Way Sync Scope Choice when Phone Photos are Included */}
          {hasPhonePhotos && (
            <div className="space-y-2.5 rounded-2xl border border-[#A8B69A] bg-white p-4 dark:border-[#3A4336] dark:bg-[#1E231C]">
              <p className="flex items-center gap-2 text-xs font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                <Smartphone className="h-4 w-4" />
                {phonePhotos.length} selected photo(s) came from your phone. Choose what to delete:
              </p>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] p-3 text-xs dark:border-[#343B31] dark:bg-[#252A23]">
                <input
                  type="radio"
                  name="delete_scope"
                  value="laptop_only"
                  checked={deleteScope === "laptop_only"}
                  onChange={() => {
                    setDeleteScope("laptop_only");
                    setConfirmPhoneDelete(false);
                  }}
                  className="mt-0.5 accent-[#35452D]"
                />
                <span>
                  <strong>Delete Laptop Copy Only</strong> — Removes the synced copy from this
                  laptop and keeps the original photo safe on your phone.
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] p-3 text-xs dark:border-[#343B31] dark:bg-[#252A23]">
                <input
                  type="radio"
                  name="delete_scope"
                  value="laptop_and_phone"
                  checked={deleteScope === "laptop_and_phone"}
                  onChange={() => setDeleteScope("laptop_and_phone")}
                  className="mt-0.5 accent-[#35452D]"
                />
                <span>
                  <strong>Delete on Laptop AND Request Phone Deletion</strong> — Removes the
                  laptop copy and sends a deletion request to your authorized phone companion.
                </span>
              </label>

              {deleteScope === "laptop_and_phone" && isBrowserOnlyPhone && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Notice: Your phone uploaded these photos through Chrome/Safari. Browsers cannot
                    delete originals from your phone gallery automatically — unless an authorized
                    DuplicateZero Companion app (Android MediaStore / iOS PhotoKit) or USB bridge
                    is connected, phone deletion will report <strong>Deletion failed</strong> honestly.
                  </span>
                </div>
              )}

              {deleteScope === "laptop_and_phone" && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-bold text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <input
                    type="checkbox"
                    checked={confirmPhoneDelete}
                    onChange={(e) => setConfirmPhoneDelete(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-rose-700"
                  />
                  <span>
                    I confirm I want to delete the original photo(s) on my phone in addition to the
                    laptop copy.
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Thumbnails */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {selectedPhotos.map((photo) => {
              const isBest = photo.is_protected_keep || photo.recommendation === "KEEP";
              const isPhone = photo.source_type?.startsWith("phone_");
              return (
                <div
                  key={photo.id}
                  className={`overflow-hidden rounded-2xl border bg-white dark:bg-[#1E231C] ${
                    isBest
                      ? "border-amber-500 ring-1 ring-amber-400"
                      : "border-[#E9E4D5] dark:border-[#343B31]"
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
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                          photo.source_type === "phone_android"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                            : photo.source_type === "phone_iphone"
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                            : "bg-[#E9E4D5]/80 text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]"
                        }`}
                      >
                        {isPhone ? (
                          <Smartphone className="h-2.5 w-2.5" />
                        ) : (
                          <Laptop className="h-2.5 w-2.5" />
                        )}
                        {photo.source_type === "phone_android"
                          ? "Android"
                          : photo.source_type === "phone_iphone"
                          ? "iPhone"
                          : "Laptop"}
                      </span>
                      {isBest && (
                        <span className="inline-block rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800 dark:text-amber-300">
                          Best Shot
                        </span>
                      )}
                    </div>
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
              onClick={resetAndCancel}
              disabled={isDeleting}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] py-3.5 text-sm font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#252A23] dark:text-[#F7F5EC]"
            >
              <ArrowLeft className="h-4 w-4" />
              CANCEL
            </button>

            <button
              type="button"
              disabled={
                isDeleting ||
                (needsOverride && !overrideConfirmed) ||
                phoneConfirmBlocked
              }
              onClick={async () => {
                await onConfirm({
                  allowKeepOverride: needsOverride,
                  deleteScope: hasPhonePhotos ? deleteScope : "laptop_only",
                  confirmPhoneDelete:
                    hasPhonePhotos && deleteScope === "laptop_and_phone"
                      ? confirmPhoneDelete
                      : false,
                });
                setOverrideConfirmed(false);
                setConfirmPhoneDelete(false);
                setDeleteScope("laptop_only");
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
