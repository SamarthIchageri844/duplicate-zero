import React, { useRef, useState } from "react";
import { Upload, Trash2, ArrowRight, X, AlertTriangle, Sparkles, Images } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { formatBytes } from "../utils/photoHelpers";

const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp"];

export default function UploadPage({
  queuedItems,
  onAddFiles,
  onRemoveItem,
  onRemoveAll,
  onContinueToScan,
  onLoadSamples,
  onBack,
  isScanning,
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
          `Skipped "${file.name}": please choose JPG, JPEG, PNG, or WEBP photos.`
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

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Upload Photos"
        subtitle="Step 1: Choose photos from your computer. We will check them safely on your device."
        onBack={onBack}
        backLabel="Back to Home"
      />

      {/* One Large Upload Box & Button */}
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
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            handleFilesSelected(e.target.files);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isScanning}
          className="inline-flex items-center gap-3 rounded-2xl bg-[#35452D] px-8 py-5 text-lg font-extrabold text-[#F7F5EC] shadow-md transition hover:-translate-y-0.5 hover:bg-[#2A3723] disabled:opacity-50 dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          <Upload className="h-6 w-6" />
          UPLOAD MY PHOTOS
        </button>

        <p className="mt-3 text-xs text-[#252A23]/65 dark:text-[#E9E4D5]/70">
          Or drag and drop multiple JPG, JPEG, PNG, or WEBP photos right here
        </p>

        <button
          type="button"
          onClick={onLoadSamples}
          disabled={isScanning}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#E9E4D5]/70 px-4 py-2 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5] disabled:opacity-50 dark:bg-[#31382E] dark:text-[#A8B69A]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Or load 8 sample test photos
        </button>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4" />
            Some files were skipped:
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
            Unreadable photos skipped during scan:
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

      {/* Previews & Selected Count */}
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E4D5] pb-4 dark:border-[#343B31]">
          <div className="flex items-center gap-2.5">
            <Images className="h-5 w-5 text-[#35452D] dark:text-[#A8B69A]" />
            <h2 className="text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Selected Photos: {queuedItems.length}
            </h2>
            {queuedItems.length > 0 && (
              <span className="rounded-full bg-[#E9E4D5] px-3 py-0.5 text-xs font-bold text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
                {formatBytes(totalBytes)}
              </span>
            )}
          </div>
        </div>

        {queuedItems.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#252A23]/60 dark:text-[#E9E4D5]/65">
            No photos selected yet. Click <strong>UPLOAD MY PHOTOS</strong> above to pick your photos.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {queuedItems.map((item) => (
              <div
                key={item.key}
                className="relative overflow-hidden rounded-2xl border border-[#E9E4D5] bg-[#F7F5EC] dark:border-[#343B31] dark:bg-[#1E231C]"
              >
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="h-28 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.key)}
                  aria-label={`Remove ${item.file.name}`}
                  className="absolute top-2 right-2 rounded-full bg-[#252A23]/80 p-1 text-white transition hover:bg-rose-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <div className="p-2.5">
                  <p className="truncate text-xs font-bold text-[#252A23] dark:text-[#F7F5EC]">
                    {item.file.name}
                  </p>
                  <p className="text-[11px] text-[#252A23]/60 dark:text-[#A8B69A]">
                    {formatBytes(item.file.size)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E9E4D5] pt-6 dark:border-[#343B31] sm:grid-cols-2">
          <button
            type="button"
            onClick={onRemoveAll}
            disabled={queuedItems.length === 0 || isScanning}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] px-6 py-4 text-base font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <Trash2 className="h-5 w-5 text-rose-700 dark:text-rose-400" />
            REMOVE ALL
          </button>

          <button
            type="button"
            onClick={onContinueToScan}
            disabled={queuedItems.length === 0 || isScanning}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#35452D] px-6 py-4 text-base font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            CONTINUE TO SCAN
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
