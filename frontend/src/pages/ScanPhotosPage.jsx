import React, { useRef, useState } from "react";
import {
  Upload,
  ScanLine,
  Trash2,
  X,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Loader2,
  Images,
  Smartphone,
} from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import { getImageUrl } from "../api";
import { formatBytes } from "../utils/photoHelpers";

const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];

export default function ScanPhotosPage({
  queuedItems,
  phonePairing,
  onAddFiles,
  onRemoveItem,
  onRemoveAll,
  onStartScan,
  onLoadSamples,
  onConnectPhone,
  isScanning,
  scanProgress,
  session,
  onContinueToResults,
  onBack,
  backendErrors = [],
}) {
  const fileInputRef = useRef(null);
  const [warnings, setWarnings] = useState([]);
  const [isDragging, setIsDragging] = useState(false);

  const handleFilesSelected = (fileList) => {
    const incoming = Array.from(fileList || []);
    const nextWarnings = [];
    const validFiles = [];

    incoming.forEach((file) => {
      const lower = (file.name || "").toLowerCase();
      const validExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
      if (!validExt) {
        nextWarnings.push(
          `Skipped "${file.name}": please select JPG, JPEG, PNG, or WEBP photos.`
        );
        return;
      }
      if (file.size === 0) {
        nextWarnings.push(`Skipped "${file.name}": file is empty.`);
        return;
      }
      validFiles.push(file);
    });

    setWarnings(nextWarnings);
    if (validFiles.length > 0) {
      onAddFiles(validFiles);
    }
  };

  const totalBytes = queuedItems.reduce((sum, item) => sum + item.file.size, 0);

  const friendlyScanningMessage =
    scanProgress < 35
      ? "Sending your photos safely on your device..."
      : scanProgress < 70
      ? "Looking for exact copies and similar photos..."
      : "Checking photo clarity and picking your best shots...";

  const stats = session?.stats;
  const duplicatesFound = stats
    ? stats.exact_duplicates_found + stats.near_duplicates_found
    : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Scan Photos"
        subtitle="Upload your photos below, preview them, and click Start Smart Scan."
        onBack={onBack}
        backLabel="Back to Home"
      />

      {/* Step 1: Large UPLOAD PHOTOS Button */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFilesSelected(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition ${
          isDragging
            ? "border-[#35452D] bg-[#A8B69A]/20 dark:border-[#A8B69A]"
            : "border-[#A8B69A] bg-white dark:border-[#3E483A] dark:bg-[#252A23]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            handleFilesSelected(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isScanning}
            className="inline-flex items-center gap-3 rounded-2xl bg-[#35452D] px-8 py-5 text-lg font-extrabold text-[#F7F5EC] shadow-md transition hover:-translate-y-0.5 hover:bg-[#2A3723] disabled:opacity-50 dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Upload className="h-6 w-6" />
            UPLOAD PHOTOS
          </button>

          {onConnectPhone && (
            <button
              type="button"
              onClick={onConnectPhone}
              disabled={isScanning}
              className="inline-flex items-center gap-2.5 rounded-2xl border-2 border-[#35452D] bg-[#E9E4D5]/70 px-6 py-5 text-base font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] disabled:opacity-50 dark:border-[#A8B69A] dark:bg-[#2F362C] dark:text-[#F7F5EC]"
            >
              <Smartphone className="h-5 w-5 text-[#35452D] dark:text-[#A8B69A]" />
              CONNECT MY PHONE
            </button>
          )}
        </div>

        <p className="mt-3 text-xs text-[#252A23]/65 dark:text-[#E9E4D5]/70">
          Or drag and drop multiple JPG, JPEG, PNG, WEBP, or HEIC photos into this box
        </p>

        <button
          type="button"
          onClick={onLoadSamples}
          disabled={isScanning}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#E9E4D5]/75 px-4 py-2 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5] disabled:opacity-50 dark:bg-[#31382E] dark:text-[#A8B69A]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Or try with 8 sample photos
        </button>
      </div>

      {/* Validation Notices */}
      {warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4" />
            Some files could not be added:
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {backendErrors.length > 0 && (
        <div className="rounded-2xl border border-rose-400/50 bg-rose-50 p-4 text-xs text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4" />
            Unreadable files skipped:
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {backendErrors.map((err, i) => (
              <li key={i}>
                <strong>{err.filename}:</strong> {err.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Synced Phone Photos Preview Banner */}
      {phonePairing && phonePairing.photo_count > 0 && (
        <div className="rounded-3xl border border-[#A8B69A] bg-[#FAF8F1] p-6 shadow-xs dark:border-[#3A4336] dark:bg-[#252A23]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9E4D5] pb-3 dark:border-[#343B31]">
            <div className="flex items-center gap-2.5">
              <Smartphone className="h-5 w-5 text-[#35452D] dark:text-[#A8B69A]" />
              <h2 className="text-base font-extrabold">
                Photos Synced from Phone ({phonePairing.photo_count}) •{" "}
                {phonePairing.total_size_formatted}
              </h2>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {phonePairing.photos.map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-2xl border border-[#E9E4D5] bg-white dark:border-[#343B31] dark:bg-[#1E231C]"
              >
                <img
                  src={getImageUrl(photo.url)}
                  alt={photo.filename}
                  className="h-20 w-full object-cover"
                />
                <p className="truncate p-2 text-[11px] font-bold">{photo.filename}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attractive Preview Cards & Primary START SMART SCAN Button */}
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E4D5] pb-4 dark:border-[#343B31]">
          <div className="flex items-center gap-2.5">
            <Images className="h-5 w-5 text-[#35452D] dark:text-[#A8B69A]" />
            <h2 className="text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Uploaded Photos ({queuedItems.length})
            </h2>
            {queuedItems.length > 0 && (
              <span className="rounded-full bg-[#E9E4D5] px-3 py-0.5 text-xs font-bold text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
                {formatBytes(totalBytes)}
              </span>
            )}
          </div>

          {queuedItems.length > 0 && (
            <button
              type="button"
              onClick={onRemoveAll}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-45 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove All
            </button>
          )}
        </div>

        {queuedItems.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
            No photos uploaded yet. Click <strong>UPLOAD PHOTOS</strong> above to select your pictures.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {queuedItems.map((item) => (
              <div
                key={item.key}
                className="overflow-hidden rounded-2xl border border-[#E9E4D5] bg-[#FAF8F1] shadow-xs transition hover:shadow-md dark:border-[#343B31] dark:bg-[#1E231C]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden">
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.key)}
                    aria-label={`Remove ${item.file.name}`}
                    className="absolute top-2 right-2 rounded-full bg-[#252A23]/80 p-1.5 text-white transition hover:bg-rose-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="p-3">
                  <p className="truncate text-xs font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                    {item.file.name}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#252A23]/60 dark:text-[#A8B69A]">
                    {formatBytes(item.file.size)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Large START SMART SCAN Button */}
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onStartScan}
            disabled={
              (queuedItems.length === 0 && !(phonePairing?.photo_count > 0)) ||
              isScanning
            }
            className="inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-[#35452D] px-8 py-5 text-lg font-extrabold text-[#F7F5EC] shadow-md transition hover:-translate-y-0.5 hover:bg-[#2A3723] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#A8B69A] dark:text-[#252A23] sm:w-auto sm:min-w-[320px]"
          >
            {isScanning ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <ScanLine className="h-6 w-6" />
            )}
            {isScanning ? "SCANNING PHOTOS..." : "START SMART SCAN"}
          </button>
        </div>

        {/* Simple Scanning Progress Bar & Friendly Messages */}
        {(isScanning || session) && (
          <div className="mt-6 rounded-2xl bg-[#F7F5EC] p-5 dark:bg-[#1E231C]">
            <div className="flex items-center justify-between text-sm font-extrabold">
              <span className="flex items-center gap-2 text-[#35452D] dark:text-[#A8B69A]">
                {isScanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {isScanning
                  ? friendlyScanningMessage
                  : `All done! Checked ${stats.total_photos} photo(s) — found ${duplicatesFound} duplicate/similar and ${stats.blurry_photos} blurry.`}
              </span>
              <span>{isScanning ? `${scanProgress}%` : "100%"}</span>
            </div>

            <div className="mt-3 h-3.5 w-full overflow-hidden rounded-full bg-[#E9E4D5] dark:bg-[#333A30]">
              <div
                className="h-full rounded-full bg-[#35452D] transition-all duration-300 dark:bg-[#A8B69A]"
                style={{ width: `${isScanning ? scanProgress : 100}%` }}
              />
            </div>
          </div>
        )}

        <PageFooterNav
          onBack={onBack}
          backLabel="Back"
          onContinue={onContinueToResults}
          continueLabel="Continue to Results"
          continueDisabled={!session || isScanning}
        />
      </div>
    </div>
  );
}
