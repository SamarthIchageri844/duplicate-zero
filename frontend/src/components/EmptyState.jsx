import React from "react";
import { UploadCloud, Sparkles } from "lucide-react";

export default function EmptyState({
  icon: Icon = UploadCloud,
  title = "No photos scanned yet",
  description = "Upload your photos or load the built-in sample dataset to detect duplicates, bursts, and blurry shots.",
  onGoToScan,
  onLoadSamples,
  loadingSamples = false,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#A8B69A] bg-white/70 px-6 py-16 text-center dark:border-[#3E483A] dark:bg-[#252A23]/70">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E9E4D5] text-[#35452D] dark:bg-[#35452D] dark:text-[#A8B69A]">
        <Icon className="h-8 w-8" />
      </div>
      <h3 className="mt-5 text-xl font-bold text-[#252A23] dark:text-[#F7F5EC]">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
        {description}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {onGoToScan && (
          <button
            onClick={onGoToScan}
            className="inline-flex items-center gap-2 rounded-xl bg-[#35452D] px-5 py-2.5 text-sm font-semibold text-[#F7F5EC] shadow-sm transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23] dark:hover:bg-[#95A686]"
          >
            <UploadCloud className="h-4 w-4" />
            Upload & Scan Photos
          </button>
        )}
        {onLoadSamples && (
          <button
            onClick={onLoadSamples}
            disabled={loadingSamples}
            className="inline-flex items-center gap-2 rounded-xl border border-[#A8B69A] bg-[#F7F5EC] px-5 py-2.5 text-sm font-semibold text-[#35452D] transition hover:bg-[#E9E4D5] disabled:opacity-60 dark:border-[#4B5746] dark:bg-[#2E352B] dark:text-[#F7F5EC] dark:hover:bg-[#384034]"
          >
            <Sparkles className="h-4 w-4" />
            {loadingSamples ? "Scanning Samples..." : "Try Sample Photo Set"}
          </button>
        )}
      </div>
    </div>
  );
}
