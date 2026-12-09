import React, { useState } from "react";
import { History, FolderOpen, HardDrive, Upload } from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";

export default function CleaningHistoryPage({
  sessions = [],
  activeSessionId,
  onRefreshHistory,
  onOpenSession,
  onGoToUpload,
  onContinueToScheduler,
  onBack,
}) {
  const [loading, setLoading] = useState(false);

  const handleViewHistory = async () => {
    setLoading(true);
    try {
      await onRefreshHistory();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Cleaning History"
        subtitle="See your past photo scans, cleaning dates, and how much storage you recovered."
        onBack={onBack}
        backLabel="Back"
      />

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E9E4D5] bg-white p-5 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <p className="text-sm font-semibold text-[#252A23]/80 dark:text-[#E9E4D5]/80">
          {sessions.length} scan session(s) recorded in this run.
        </p>

        <button
          type="button"
          onClick={handleViewHistory}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-6 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] disabled:opacity-50 dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          <History className="h-5 w-5" />
          {loading ? "LOADING..." : "VIEW MY HISTORY"}
        </button>
      </div>

      {sessions.length === 0 ? (
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <HardDrive className="mx-auto h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h3 className="mt-4 text-lg font-extrabold">No cleaning history yet</h3>
          <p className="mt-1.5 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Once you scan and clean photos, your dates and recovered storage will appear here.
          </p>
          <button
            type="button"
            onClick={onGoToUpload}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-7 py-4 text-base font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Upload className="h-5 w-5" />
            UPLOAD MY PHOTOS
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {sessions.map((item) => {
            const isCurrent = item.session_id === activeSessionId;
            const scanDate = new Date(item.created_at).toLocaleString();
            const s = item.stats;

            return (
              <div
                key={item.session_id}
                className={`flex flex-col justify-between gap-4 rounded-3xl border-2 bg-white p-6 shadow-xs dark:bg-[#252A23] sm:flex-row sm:items-center ${
                  isCurrent
                    ? "border-[#35452D] dark:border-[#A8B69A]"
                    : "border-[#E9E4D5] dark:border-[#343B31]"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#E9E4D5] px-3 py-1 text-xs font-extrabold text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
                      {item.source === "samples"
                        ? "Sample Photos Scan"
                        : item.source === "mixed"
                        ? "Laptop + Phone Mixed Scan"
                        : item.source === "phone_android"
                        ? "Android Phone Scan"
                        : item.source === "phone_iphone"
                        ? "iPhone Scan"
                        : "My Photo Scan"}
                    </span>
                    {s.initial_source_counts && (
                      <>
                        {s.initial_source_counts.laptop > 0 && (
                          <span className="rounded-full bg-[#FAF8F1] px-2.5 py-0.5 text-[11px] font-bold text-[#35452D] ring-1 ring-[#E9E4D5] dark:bg-[#1E231C] dark:text-[#A8B69A] dark:ring-[#343B31]">
                            Laptop: {s.initial_source_counts.laptop}
                          </span>
                        )}
                        {s.initial_source_counts.android > 0 && (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                            Android: {s.initial_source_counts.android}
                          </span>
                        )}
                        {s.initial_source_counts.iphone > 0 && (
                          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
                            iPhone: {s.initial_source_counts.iphone}
                          </span>
                        )}
                      </>
                    )}
                    {isCurrent && (
                      <span className="rounded-full bg-[#35452D] px-3 py-1 text-xs font-extrabold text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]">
                        Currently Open
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-[#252A23] dark:text-[#F7F5EC]">
                    Scanned on {scanDate}
                  </p>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-semibold text-[#252A23]/75 dark:text-[#E9E4D5]/80">
                    <span>Photos Scanned: {s.initial_total_photos}</span>
                    <span>
                      Duplicates Found: {s.exact_duplicates_found + s.near_duplicates_found}
                    </span>
                    <span>Photos Removed: {s.deleted_count}</span>
                    <span className="font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                      Storage Recovered: {s.space_freed_formatted}
                    </span>
                  </div>
                </div>

                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() => onOpenSession(item.session_id)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#35452D] px-5 py-3 text-xs font-extrabold text-[#F7F5EC] transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
                  >
                    <FolderOpen className="h-4 w-4" />
                    OPEN THIS SCAN
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <PageFooterNav
        onBack={onBack}
        backLabel="Back to Home"
        onContinue={onContinueToScheduler}
        continueLabel="Continue to Scan Scheduler"
      />
    </div>
  );
}
