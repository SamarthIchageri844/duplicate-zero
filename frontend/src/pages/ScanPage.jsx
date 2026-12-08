import React from "react";
import {
  CheckCircle2,
  ScanLine,
  Images,
  CopyCheck,
  Sparkles,
  Upload,
  Loader2,
  PieChart,
  Award,
} from "lucide-react";
import PageHeader from "../components/PageHeader";

export default function ScanPage({
  isScanning,
  scanProgress,
  session,
  queuedCount,
  onStartScan,
  onGoToSelection,
  onGoToAutopsy,
  onGoToRanking,
  onGoToUpload,
  onBack,
}) {
  const stats = session?.stats;
  const duplicatesFound = stats
    ? stats.exact_duplicates_found + stats.near_duplicates_found
    : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Smart Scan"
        subtitle="Step 2: DuplicateZero automatically checks for exact copies, similar photos, and blur."
        onBack={onBack}
        backLabel="Back to Upload"
      />

      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-sm dark:border-[#343B31] dark:bg-[#252A23] sm:p-8">
        <div className="flex items-center justify-between text-sm font-extrabold">
          <span className="flex items-center gap-2 text-[#35452D] dark:text-[#A8B69A]">
            {isScanning ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : session ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <ScanLine className="h-5 w-5" />
            )}
            {isScanning
              ? scanProgress < 65
                ? "Sending photos to local scanner..."
                : "Finding similar photos and checking photo blur..."
              : session
              ? "Scan finished! Your results are ready."
              : queuedCount > 0
              ? `${queuedCount} photo(s) waiting to be scanned`
              : "Upload photos first to run a scan"}
          </span>
          <span>{isScanning ? `${scanProgress}%` : session ? "100%" : "0%"}</span>
        </div>

        {/* Simple Progress Bar */}
        <div className="mt-3 h-4 w-full overflow-hidden rounded-full bg-[#E9E4D5] dark:bg-[#333A30]">
          <div
            className="h-full rounded-full bg-[#35452D] transition-all duration-300 dark:bg-[#A8B69A]"
            style={{ width: `${isScanning ? scanProgress : session ? 100 : 0}%` }}
          />
        </div>

        {/* 3 Clear Result Counters */}
        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#F7F5EC] p-5 text-center dark:bg-[#1E231C]">
            <Images className="mx-auto h-7 w-7 text-[#35452D] dark:text-[#A8B69A]" />
            <p className="mt-2 text-xs font-bold tracking-wide text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
              Photos Scanned
            </p>
            <p className="mt-1 text-3xl font-extrabold">
              {stats ? stats.total_photos : isScanning ? queuedCount : 0}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F7F5EC] p-5 text-center dark:bg-[#1E231C]">
            <CopyCheck className="mx-auto h-7 w-7 text-amber-700 dark:text-amber-400" />
            <p className="mt-2 text-xs font-bold tracking-wide text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
              Duplicate &amp; Similar Found
            </p>
            <p className="mt-1 text-3xl font-extrabold">{duplicatesFound}</p>
          </div>

          <div className="rounded-2xl bg-[#F7F5EC] p-5 text-center dark:bg-[#1E231C]">
            <Sparkles className="mx-auto h-7 w-7 text-rose-700 dark:text-rose-400" />
            <p className="mt-2 text-xs font-bold tracking-wide text-[#252A23]/65 uppercase dark:text-[#A8B69A]">
              Blurry Photos Found
            </p>
            <p className="mt-1 text-3xl font-extrabold">
              {stats ? stats.blurry_photos : 0}
            </p>
          </div>
        </div>

        {/* Friendly Plain-English Checklist */}
        <div className="mt-6 grid grid-cols-1 gap-2.5 rounded-2xl bg-[#E9E4D5]/55 p-4 text-xs font-bold text-[#252A23] dark:bg-[#2C3329] dark:text-[#E9E4D5] sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            Finding Exact Photo Copies
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            Finding Similar Photos
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            Checking Photo Blur
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            Picking Your Sharpest Best Shot
          </div>
        </div>

        {/* Next-Step Large Buttons */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {!isScanning && session && (
            <>
              <button
                type="button"
                onClick={onGoToSelection}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-7 py-4 text-base font-extrabold text-[#F7F5EC] shadow-md transition hover:-translate-y-0.5 hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
              >
                <Images className="h-5 w-5" />
                FIND PHOTOS TO CLEAN
              </button>

              <button
                type="button"
                onClick={onGoToAutopsy}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] px-6 py-4 text-sm font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              >
                <PieChart className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
                CHECK MY STORAGE
              </button>

              <button
                type="button"
                onClick={onGoToRanking}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] px-6 py-4 text-sm font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              >
                <Award className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
                FIND MY BEST PHOTO
              </button>
            </>
          )}

          {!isScanning && queuedCount > 0 && (
            <button
              type="button"
              onClick={onStartScan}
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#35452D] bg-[#E9E4D5]/60 px-7 py-4 text-base font-extrabold text-[#35452D] transition hover:bg-[#E9E4D5] dark:border-[#A8B69A] dark:bg-[#2F362C] dark:text-[#A8B69A]"
            >
              <ScanLine className="h-5 w-5" />
              START SMART SCAN ({queuedCount})
            </button>
          )}

          {!isScanning && !session && queuedCount === 0 && (
            <button
              type="button"
              onClick={onGoToUpload}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-8 py-4 text-base font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
            >
              <Upload className="h-5 w-5" />
              UPLOAD MY PHOTOS
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
