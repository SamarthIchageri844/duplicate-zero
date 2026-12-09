import React, { useRef, useState } from "react";
import {
  FolderUp,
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
  Folder,
  Image as ImageIcon,
} from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import { getImageUrl } from "../api";
import { formatBytes } from "../utils/photoHelpers";
import {
  categorizeUploadedEntries,
  collectDroppedEntries,
} from "../utils/folderUpload";

export default function ScanPhotosPage({
  queuedItems,
  phonePairings = {},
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
  const androidPairing = phonePairings?.android || null;
  const iphonePairing = phonePairings?.iphone || null;
  const syncedPhones = [
    ...(androidPairing?.photos || []).map((p) => ({
      ...p,
      deviceLabel: "Android",
    })),
    ...(iphonePairing?.photos || []).map((p) => ({
      ...p,
      deviceLabel: "iPhone",
    })),
  ];
  const syncedPhoneBytes =
    (androidPairing?.total_size_bytes || 0) +
    (iphonePairing?.total_size_bytes || 0);
  const folderInputRef = useRef(null);
  const fileInputRef = useRef(null);

  const [notices, setNotices] = useState([]);
  const [scanSummaryMsg, setScanSummaryMsg] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isReadingFolder, setIsReadingFolder] = useState(false);

  const processRawEntries = (rawEntries, fromFolder = false) => {
    const { accepted, unsupportedFiles, emptyFiles, ignoredSystemCount } =
      categorizeUploadedEntries(rawEntries);

    const nextNotices = [];

    if (unsupportedFiles.length > 0) {
      const sampleNames = unsupportedFiles
        .slice(0, 5)
        .map((f) => f.filename)
        .join(", ");
      const extraCount = unsupportedFiles.length - 5;
      nextNotices.push(
        `Ignored ${unsupportedFiles.length} unsupported non-photo file(s): ${sampleNames}${
          extraCount > 0 ? ` (+${extraCount} more)` : ""
        }. Supported formats: JPG, JPEG, PNG, WEBP, HEIC, HEIF.`
      );
    }

    if (emptyFiles.length > 0) {
      nextNotices.push(
        `Skipped ${emptyFiles.length} empty (0-byte) image file(s): ${emptyFiles
          .map((f) => f.filename)
          .slice(0, 4)
          .join(", ")}.`
      );
    }

    if (ignoredSystemCount > 0) {
      nextNotices.push(
        `Skipped ${ignoredSystemCount} hidden/system file(s) automatically.`
      );
    }

    if (accepted.length === 0 && rawEntries.length > 0) {
      nextNotices.unshift(
        fromFolder
          ? "No supported photos (JPG, JPEG, PNG, WEBP, HEIC, HEIF) were found inside the selected folder or its subfolders."
          : "None of the selected files were supported image formats."
      );
    }

    setNotices(nextNotices);

    if (accepted.length > 0) {
      const uniqueFolders = new Set(
        accepted.map((a) => a.folderPath).filter(Boolean)
      );
      setScanSummaryMsg(
        uniqueFolders.size > 0
          ? `Found ${accepted.length} photo(s) across ${uniqueFolders.size} folder(s)!`
          : `Added ${accepted.length} photo(s) ready for scanning.`
      );
      onAddFiles(accepted);
    }
  };

  const handleFolderPicked = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    const rawEntries = files.map((file) => ({
      file,
      relativePath: file.webkitRelativePath || file.name,
    }));
    processRawEntries(rawEntries, true);
  };

  const handleIndividualPicked = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    const rawEntries = files.map((file) => ({
      file,
      relativePath: file.name,
    }));
    processRawEntries(rawEntries, false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    setIsReadingFolder(true);
    try {
      const rawEntries = await collectDroppedEntries(e.dataTransfer);
      const hasFolders = rawEntries.some((entry) =>
        (entry.relativePath || "").includes("/")
      );
      processRawEntries(rawEntries, hasFolders);
    } finally {
      setIsReadingFolder(false);
    }
  };

  const totalBytes = queuedItems.reduce((sum, item) => sum + item.file.size, 0);
  const uniqueFolderCount = new Set(
    queuedItems.map((item) => item.folderPath).filter(Boolean)
  ).size;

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
        subtitle="Upload an entire folder (including subfolders), select individual photos, or drag & drop."
        onBack={onBack}
        backLabel="Back to Home"
      />

      {/* Hidden Inputs: Real Folder Picker (webkitdirectory) & Individual Photo Picker */}
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        directory=""
        multiple
        className="hidden"
        onChange={(e) => {
          handleFolderPicked(e.target.files);
          e.target.value = "";
        }}
      />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          handleIndividualPicked(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Three Clear Input Options + Drag & Drop Box */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition ${
          isDragging
            ? "border-[#35452D] bg-[#A8B69A]/25 scale-[1.01] dark:border-[#A8B69A]"
            : "border-[#A8B69A] bg-white dark:border-[#3E483A] dark:bg-[#252A23]"
        }`}
      >
        <div className="grid w-full max-w-3xl grid-cols-1 gap-3.5 sm:grid-cols-2">
          {/* BUTTON 1: UPLOAD ENTIRE FOLDER */}
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            disabled={isScanning || isReadingFolder}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#35452D] px-6 py-5 text-[#F7F5EC] shadow-md transition hover:-translate-y-0.5 hover:bg-[#2A3723] disabled:opacity-50 dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <FolderUp className="h-7 w-7" />
            <span className="text-base font-extrabold tracking-wide">
              UPLOAD ENTIRE FOLDER
            </span>
            <span className="text-xs opacity-85">
              Scans folder &amp; all nested subfolders
            </span>
          </button>

          {/* BUTTON 2: SELECT INDIVIDUAL PHOTOS */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isScanning || isReadingFolder}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-[#35452D] bg-[#E9E4D5]/70 px-6 py-5 text-[#252A23] shadow-sm transition hover:-translate-y-0.5 hover:bg-[#E9E4D5] disabled:opacity-50 dark:border-[#A8B69A] dark:bg-[#2F362C] dark:text-[#F7F5EC]"
          >
            <Upload className="h-7 w-7 text-[#35452D] dark:text-[#A8B69A]" />
            <span className="text-base font-extrabold tracking-wide">
              SELECT INDIVIDUAL PHOTOS
            </span>
            <span className="text-xs opacity-75">
              Pick one or multiple photo files
            </span>
          </button>
        </div>

        {/* BUTTON 3 / Drop Prompt + Phone Sync + Samples */}
        <div className="mt-5 flex flex-col items-center gap-2">
          {isReadingFolder ? (
            <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#35452D] dark:text-[#A8B69A]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reading folder and collecting supported photos...
            </div>
          ) : (
            <p className="text-sm font-bold text-[#252A23]/80 dark:text-[#E9E4D5]/85">
              Or Drag &amp; Drop Photos or Entire Folders Here
            </p>
          )}
          <p className="text-xs text-[#252A23]/60 dark:text-[#E9E4D5]/65">
            Supports JPG, JPEG, PNG, WEBP, HEIC, and HEIF • Ignores non-photo files automatically
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {onConnectPhone && (
            <button
              type="button"
              onClick={onConnectPhone}
              disabled={isScanning}
              className="inline-flex items-center gap-2 rounded-xl border border-[#A8B69A] bg-[#F7F5EC] px-4 py-2 text-xs font-extrabold text-[#35452D] transition hover:bg-[#E9E4D5] disabled:opacity-50 dark:border-[#495544] dark:bg-[#1E231C] dark:text-[#A8B69A]"
            >
              <Smartphone className="h-4 w-4" />
              Connect My Phone (Android / iPhone)
            </button>
          )}

          <button
            type="button"
            onClick={onLoadSamples}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E9E4D5]/75 px-4 py-2 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5] disabled:opacity-50 dark:bg-[#31382E] dark:text-[#A8B69A]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Try with 8 Sample Photos
          </button>
        </div>
      </div>

      {/* Discovery Message */}
      {scanSummaryMsg && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#A8B69A] bg-[#FAF8F1] px-4 py-3 text-xs font-extrabold text-[#35452D] dark:border-[#3A4336] dark:bg-[#252A23] dark:text-[#A8B69A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{scanSummaryMsg}</span>
        </div>
      )}

      {/* Friendly Ignored / Unsupported File Notices */}
      {notices.length > 0 && (
        <div className="rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4" />
            Folder &amp; File Notes:
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {notices.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {backendErrors.length > 0 && (
        <div className="rounded-2xl border border-rose-400/50 bg-rose-50 p-4 text-xs text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4" />
            Corrupted or unreadable photos skipped during scan:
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
      {syncedPhones.length > 0 && (
        <div className="rounded-3xl border border-[#A8B69A] bg-[#FAF8F1] p-6 shadow-xs dark:border-[#3A4336] dark:bg-[#252A23]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9E4D5] pb-3 dark:border-[#343B31]">
            <div className="flex items-center gap-2.5">
              <Smartphone className="h-5 w-5 text-[#35452D] dark:text-[#A8B69A]" />
              <h2 className="text-base font-extrabold">
                Synced from Phone ({syncedPhones.length}) •{" "}
                {formatBytes(syncedPhoneBytes)}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-extrabold">
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                Android: {androidPairing?.photo_count || 0}
              </span>
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
                iPhone: {iphonePairing?.photo_count || 0}
              </span>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {syncedPhones.map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-2xl border border-[#E9E4D5] bg-white dark:border-[#343B31] dark:bg-[#1E231C]"
              >
                <div className="relative">
                  <img
                    src={getImageUrl(photo.url)}
                    alt={photo.filename}
                    className="h-20 w-full object-cover"
                  />
                  <span
                    className={`absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                      photo.deviceLabel === "iPhone"
                        ? "bg-sky-600 text-white"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    {photo.deviceLabel}
                  </span>
                </div>
                <p className="truncate p-2 text-[11px] font-bold">{photo.filename}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upload Preview Grid + Combined Size + START SMART SCAN */}
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E4D5] pb-4 dark:border-[#343B31]">
          <div className="flex flex-wrap items-center gap-2.5">
            <Images className="h-5 w-5 text-[#35452D] dark:text-[#A8B69A]" />
            <h2 className="text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Total Laptop Photos Found: {queuedItems.length}
            </h2>
            {queuedItems.length > 0 && (
              <>
                <span className="rounded-full bg-[#E9E4D5] px-3 py-0.5 text-xs font-bold text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
                  Total Size: {formatBytes(totalBytes)}
                </span>
                {uniqueFolderCount > 0 && (
                  <span className="rounded-full bg-[#35452D]/10 px-3 py-0.5 text-xs font-bold text-[#35452D] dark:bg-[#A8B69A]/20 dark:text-[#A8B69A]">
                    {uniqueFolderCount} folder(s)
                  </span>
                )}
              </>
            )}
          </div>

          {queuedItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setNotices([]);
                setScanSummaryMsg("");
                onRemoveAll();
              }}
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
            No photos added yet. Click <strong>UPLOAD ENTIRE FOLDER</strong> or{" "}
            <strong>SELECT INDIVIDUAL PHOTOS</strong> above.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {queuedItems.map((item) => (
              <div
                key={item.key}
                className="overflow-hidden rounded-2xl border border-[#E9E4D5] bg-[#FAF8F1] shadow-xs transition hover:shadow-md dark:border-[#343B31] dark:bg-[#1E231C]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E9E4D5]/40 dark:bg-[#151914]">
                  {!item.previewFailed ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      onError={() => item.onPreviewError?.(item.key)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center">
                      <ImageIcon className="h-7 w-7 text-[#35452D] dark:text-[#A8B69A]" />
                      <span className="mt-1 text-[10px] font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                        {item.isHeic ? "HEIC / HEIF Ready" : "Image Ready"}
                      </span>
                    </div>
                  )}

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
                  {item.folderPath && (
                    <div
                      className="mb-1 flex items-center gap-1 truncate text-[10px] font-bold text-[#35452D] dark:text-[#A8B69A]"
                      title={item.relativePath}
                    >
                      <Folder className="h-3 w-3 shrink-0" />
                      <span className="truncate">{item.folderPath}</span>
                    </div>
                  )}
                  <p
                    className="truncate text-xs font-extrabold text-[#252A23] dark:text-[#F7F5EC]"
                    title={item.file.name}
                  >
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
              (queuedItems.length === 0 && syncedPhones.length === 0) ||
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
