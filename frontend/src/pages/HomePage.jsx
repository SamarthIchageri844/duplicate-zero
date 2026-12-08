import React from "react";
import {
  Upload,
  ScanLine,
  Images,
  PiggyBank,
  Sparkles,
  Smartphone,
} from "lucide-react";
import logoUrl from "../assets/logo.svg";

export default function HomePage({
  session,
  queuedCount,
  phonePhotoCount = 0,
  onUploadMyPhotos,
  onConnectPhone,
  onStartSmartScan,
  onViewMyResults,
  onLoadSamples,
  loadingSamples,
}) {
  const stats = session?.stats;
  const totalQueued = queuedCount + phonePhotoCount;

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-2 animate-fade-slide">
      <section className="rounded-3xl border border-[#E9E4D5] bg-white p-8 text-center shadow-sm dark:border-[#343B31] dark:bg-[#252A23] sm:p-12">
        <img
          src={logoUrl}
          alt="DuplicateZero Logo"
          className="mx-auto h-16 w-16 rounded-2xl shadow-md"
        />

        <h1 className="mt-5 font-serif text-4xl tracking-tight text-[#252A23] dark:text-[#F7F5EC] sm:text-5xl">
          Welcome to DuplicateZero
        </h1>

        <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-[#252A23]/75 dark:text-[#E9E4D5]/80">
          Your friendly photo cleaner. Upload photos from your computer or Android/iPhone, find
          exact copies, similar shots, and blurry photos, and free up storage safely.
        </p>

        {/* Four Large Action Buttons */}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={onUploadMyPhotos}
            className="flex flex-col items-center justify-center gap-2.5 rounded-3xl bg-[#35452D] px-6 py-6 text-[#F7F5EC] shadow-md transition hover:-translate-y-0.5 hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23] dark:hover:bg-[#95A686]"
          >
            <Upload className="h-8 w-8" />
            <span className="text-base font-extrabold tracking-wide">UPLOAD MY PHOTOS</span>
            <span className="text-xs opacity-80">
              {queuedCount > 0 ? `${queuedCount} photo(s) ready` : "Choose from laptop"}
            </span>
          </button>

          <button
            type="button"
            onClick={onConnectPhone}
            className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border-2 border-[#35452D] bg-[#E9E4D5]/75 px-6 py-6 text-[#252A23] shadow-sm transition hover:-translate-y-0.5 hover:bg-[#E9E4D5] dark:border-[#A8B69A] dark:bg-[#2F362C] dark:text-[#F7F5EC]"
          >
            <Smartphone className="h-8 w-8 text-[#35452D] dark:text-[#A8B69A]" />
            <span className="text-base font-extrabold tracking-wide">CONNECT MY PHONE</span>
            <span className="text-xs opacity-75">
              {phonePhotoCount > 0
                ? `${phonePhotoCount} phone photo(s) synced`
                : "Android & iPhone via QR"}
            </span>
          </button>

          <button
            type="button"
            onClick={onStartSmartScan}
            className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border-2 border-[#35452D] bg-[#FAF8F1] px-6 py-6 text-[#252A23] shadow-sm transition hover:-translate-y-0.5 hover:bg-[#E9E4D5]/70 dark:border-[#A8B69A] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <ScanLine className="h-8 w-8 text-[#35452D] dark:text-[#A8B69A]" />
            <span className="text-base font-extrabold tracking-wide">START SMART SCAN</span>
            <span className="text-xs opacity-75">
              {totalQueued > 0 ? `Scan ${totalQueued} ready photo(s)` : "Detect clutter"}
            </span>
          </button>

          <button
            type="button"
            onClick={onViewMyResults}
            disabled={!session}
            className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border-2 border-[#A8B69A] bg-[#F7F5EC] px-6 py-6 text-[#252A23] shadow-sm transition hover:-translate-y-0.5 hover:bg-[#E9E4D5]/70 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#495544] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <Images className="h-8 w-8 text-[#35452D] dark:text-[#A8B69A]" />
            <span className="text-base font-extrabold tracking-wide">VIEW MY RESULTS</span>
            <span className="text-xs opacity-75">
              {session ? `${stats.total_photos} photos checked` : "Review & clean"}
            </span>
          </button>
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={onLoadSamples}
            disabled={loadingSamples}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5]/70 disabled:opacity-50 dark:text-[#A8B69A] dark:hover:bg-[#31382E]"
          >
            <Sparkles className="h-4 w-4" />
            {loadingSamples ? "Scanning Sample Photos..." : "Want to test first? Try sample photos"}
          </button>
        </div>
      </section>

      {/* Small Storage Summary */}
      <section className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-[#E9E4D5] bg-[#FAF8F1] px-6 py-5 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] sm:flex-row">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#35452D] text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]">
            <PiggyBank className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wider text-[#35452D] uppercase dark:text-[#A8B69A]">
              Storage Summary
            </p>
            <p className="text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              {session
                ? `${stats.potential_savings_formatted} ready to save • ${stats.space_freed_formatted} recovered`
                : "Upload photos from your laptop or phone to see how much space you can free"}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
