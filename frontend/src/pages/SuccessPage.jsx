import React from "react";
import {
  CheckCircle2,
  Home,
  CheckSquare,
  History,
  Smartphone,
  AlertTriangle,
} from "lucide-react";

export default function SuccessPage({
  cleanupResult,
  onGoHome,
  onBackToReview,
  onGoToHistory,
}) {
  const phoneSummary = cleanupResult?.phone_sync_summary;
  const report = cleanupResult?.deletion_report || [];
  const phoneReports = report.filter((item) =>
    item.source_type?.startsWith("phone_")
  );

  return (
    <div className="mx-auto max-w-3xl py-6 animate-fade-slide">
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-8 text-center shadow-sm dark:border-[#343B31] dark:bg-[#252A23] sm:p-12">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#35452D] text-[#F7F5EC] shadow-md dark:bg-[#A8B69A] dark:text-[#252A23]">
          <CheckCircle2 className="h-10 w-10" />
        </div>

        <h1 className="mt-6 font-serif text-4xl text-[#252A23] dark:text-[#F7F5EC]">
          Cleanup Complete!
        </h1>

        <p className="mx-auto mt-3 max-w-lg text-base text-[#252A23]/75 dark:text-[#E9E4D5]/80">
          {cleanupResult
            ? `Removed ${cleanupResult.deleted_count} laptop copy/copies and recovered ${cleanupResult.freed_formatted} on your MacBook.`
            : "Your selected clutter has been removed safely."}
        </p>

        {cleanupResult && (
          <div className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-4 rounded-2xl bg-[#F7F5EC] p-4 dark:bg-[#1E231C]">
            <div>
              <span className="block text-xs font-bold text-[#252A23]/60 uppercase dark:text-[#A8B69A]">
                Deleted on Laptop
              </span>
              <span className="text-2xl font-extrabold">{cleanupResult.deleted_count}</span>
            </div>
            <div>
              <span className="block text-xs font-bold text-[#252A23]/60 uppercase dark:text-[#A8B69A]">
                Laptop Space Freed
              </span>
              <span className="text-2xl font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                {cleanupResult.freed_formatted}
              </span>
            </div>
          </div>
        )}

        {/* Honest Two-Way Phone Sync Outcome */}
        {phoneReports.length > 0 && (
          <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-[#E9E4D5] bg-[#FAF8F1] p-5 text-left dark:border-[#343B31] dark:bg-[#1E231C]">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#35452D] dark:text-[#A8B69A]">
              <Smartphone className="h-4 w-4" />
              Phone Synchronization Status
            </div>

            {phoneSummary && phoneSummary.phone_targeted === 0 ? (
              <p className="mt-2 text-xs text-[#252A23]/75 dark:text-[#E9E4D5]/80">
                You chose <strong>Delete Laptop Copy Only</strong>. Original photos on your phone
                were kept safe and tombstoned so they will not reappear on reconnect.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {phoneReports.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-1 rounded-xl bg-white p-3 text-xs dark:bg-[#252A23]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold">{item.filename}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          item.sync_status === "Deleted on source device"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : item.sync_status === "Pending deletion"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}
                      >
                        {item.sync_status}
                      </span>
                    </div>
                    {item.phone_message && (
                      <p className="flex items-start gap-1.5 text-[11px] text-[#252A23]/70 dark:text-[#E9E4D5]/75">
                        {item.sync_status === "Deletion failed" && (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                        )}
                        <span>{item.phone_message}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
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
