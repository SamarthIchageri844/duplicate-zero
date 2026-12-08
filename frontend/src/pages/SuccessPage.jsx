import React from "react";
import { CheckCircle2, Home, CheckSquare, History } from "lucide-react";

export default function SuccessPage({
  cleanupResult,
  onGoHome,
  onBackToReview,
  onGoToHistory,
}) {
  return (
    <div className="mx-auto max-w-3xl py-6 animate-fade-slide">
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-8 text-center shadow-sm dark:border-[#343B31] dark:bg-[#252A23] sm:p-12">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#35452D] text-[#F7F5EC] shadow-md dark:bg-[#A8B69A] dark:text-[#252A23]">
          <CheckCircle2 className="h-10 w-10" />
        </div>

        <h1 className="mt-6 font-serif text-4xl text-[#252A23] dark:text-[#F7F5EC]">
          Cleanup Successful!
        </h1>

        <p className="mx-auto mt-3 max-w-lg text-base text-[#252A23]/75 dark:text-[#E9E4D5]/80">
          {cleanupResult
            ? `You safely removed ${cleanupResult.deleted_count} photo(s) and recovered ${cleanupResult.freed_formatted} of storage space.`
            : "Your selected clutter has been removed safely."}
        </p>

        {cleanupResult && (
          <div className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-4 rounded-2xl bg-[#F7F5EC] p-4 dark:bg-[#1E231C]">
            <div>
              <span className="block text-xs font-bold text-[#252A23]/60 uppercase dark:text-[#A8B69A]">
                Photos Removed
              </span>
              <span className="text-2xl font-extrabold">{cleanupResult.deleted_count}</span>
            </div>
            <div>
              <span className="block text-xs font-bold text-[#252A23]/60 uppercase dark:text-[#A8B69A]">
                Space Recovered
              </span>
              <span className="text-2xl font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                {cleanupResult.freed_formatted}
              </span>
            </div>
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#35452D] px-5 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Home className="h-4 w-4" />
            BACK TO HOME
          </button>

          <button
            type="button"
            onClick={onBackToReview}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] px-5 py-4 text-sm font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <CheckSquare className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            REVIEW MORE
          </button>

          <button
            type="button"
            onClick={onGoToHistory}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] px-5 py-4 text-sm font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <History className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            CLEANING HISTORY
          </button>
        </div>
      </div>
    </div>
  );
}
