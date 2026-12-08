import React from "react";
import { History, Download, FolderOpen, Sparkles } from "lucide-react";
import EmptyState from "../components/EmptyState";
import { getExportCsvUrl } from "../api";

export default function ScanHistoryPage({
  sessions = [],
  activeSessionId,
  onSelectSession,
  onNavigate,
  onLoadSamples,
  loadingSamples,
}) {
  if (!sessions.length) {
    return (
      <EmptyState
        icon={History}
        title="No scan history in this session"
        description="Every photo scan you run during this application session is recorded here with counts, timestamps, and CSV exports."
        onGoToScan={() => onNavigate("scan")}
        onLoadSamples={onLoadSamples}
        loadingSamples={loadingSamples}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
            Scan History
          </h2>
          <p className="mt-1 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Previous scanning sessions recorded during your current DuplicateZero run.
          </p>
        </div>

        <button
          onClick={() => onNavigate("scan")}
          className="inline-flex items-center gap-2 rounded-xl bg-[#35452D] px-4 py-2.5 text-xs font-bold text-[#F7F5EC] transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          <Sparkles className="h-4 w-4" />
          New Photo Scan
        </button>
      </div>

      <div className="space-y-4">
        {sessions.map((item) => {
          const isCurrent = item.session_id === activeSessionId;
          const dateLabel = new Date(item.created_at).toLocaleString();
          const s = item.stats;

          return (
            <div
              key={item.session_id}
              className={`flex flex-col justify-between gap-4 rounded-3xl border bg-white p-5 shadow-xs transition dark:bg-[#252A23] lg:flex-row lg:items-center ${
                isCurrent
                  ? "border-[#35452D] ring-2 ring-[#35452D]/15 dark:border-[#A8B69A]"
                  : "border-[#E9E4D5] dark:border-[#343B31]"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-[#35452D] dark:text-[#A8B69A]">
                    #{item.session_id}
                  </span>
                  <span className="rounded-full bg-[#E9E4D5] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#252A23] dark:bg-[#31382E] dark:text-[#F7F5EC]">
                    {item.source === "samples" ? "Sample Dataset" : "User Upload"}
                  </span>
                  {isCurrent && (
                    <span className="rounded-full bg-[#35452D] px-2.5 py-0.5 text-[11px] font-bold text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]">
                      Active Workspace
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#252A23]/65 dark:text-[#E9E4D5]/70">
                  Scanned on {dateLabel}
                </p>

                <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-xs font-semibold text-[#252A23] dark:text-[#F7F5EC]">
                  <span>Total: {s.initial_total_photos} photos ({s.total_photos} active)</span>
                  <span>Exact Duplicates: {s.exact_duplicates_found}</span>
                  <span>Near Groups: {s.near_duplicate_groups}</span>
                  <span>Blurry: {s.blurry_photos}</span>
                  <span>Storage: {s.total_storage_formatted}</span>
                  <span className="text-[#35452D] dark:text-[#A8B69A]">
                    Freed: {s.space_freed_formatted}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={getExportCsvUrl(item.session_id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3.5 py-2 text-xs font-bold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </a>

                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() => onSelectSession(item.session_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#35452D] px-4 py-2 text-xs font-bold text-[#F7F5EC] transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Load Session
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
