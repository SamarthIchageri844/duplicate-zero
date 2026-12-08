import React, { useState } from "react";
import {
  HardDrive,
  Trash2,
  Download,
  FileSpreadsheet,
  CheckSquare,
  Square,
  Sparkles,
  CopyCheck,
  ShieldCheck,
  X,
} from "lucide-react";
import EmptyState from "../components/EmptyState";
import StatCard from "../components/StatCard";
import { downloadSelectedPhotosZip, getExportCsvUrl, getImageUrl } from "../api";
import { formatBytes } from "../utils/photoHelpers";

export default function StorageOptimizerPage({
  session,
  selectedIds,
  onToggleSelect,
  onSelectMany,
  onDeselectAll,
  onOpenConfirmCleanup,
  onNavigate,
  onLoadSamples,
  loadingSamples,
  onNotify,
}) {
  const [downloadingZip, setDownloadingZip] = useState(false);

  if (!session) {
    return (
      <EmptyState
        icon={HardDrive}
        title="Storage Optimizer is ready"
        description="Scan a batch of photos to calculate exact savings, download selected photos, or export a cleanup report."
        onGoToScan={() => onNavigate("scan")}
        onLoadSamples={onLoadSamples}
        loadingSamples={loadingSamples}
      />
    );
  }

  const { stats, photos, exact_groups, near_groups, blurry_photos, cleanup_history } = session;
  const selectedPhotos = photos.filter((p) => selectedIds.includes(p.id));
  const selectedTotalBytes = selectedPhotos.reduce((sum, p) => sum + p.size_bytes, 0);

  const exactCandidateIds = exact_groups.flatMap((g) =>
    g.items.filter((i) => i.recommendation === "REVIEW").map((i) => i.photo_id)
  );
  const nearCandidateIds = near_groups.flatMap((g) =>
    g.items.filter((i) => i.recommendation === "REVIEW").map((i) => i.photo_id)
  );
  const blurryCandidateIds = blurry_photos
    .filter((p) => !p.is_protected_keep)
    .map((p) => p.id);

  const allSafeCandidateIds = Array.from(
    new Set([...exactCandidateIds, ...nearCandidateIds, ...blurryCandidateIds])
  );

  const handleDownloadZip = async () => {
    if (selectedIds.length === 0) return;
    setDownloadingZip(true);
    try {
      await downloadSelectedPhotosZip(session.session_id, selectedIds);
      onNotify?.({
        type: "success",
        title: "Archive Downloaded",
        message: `Downloaded ${selectedIds.length} selected photo(s) as a ZIP archive.`,
      });
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Download Failed",
        message: err.message,
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
            Storage Optimizer
          </h2>
          <p className="mt-1 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Review selected files, export reports, download backups, or confirm safe cleanup.
          </p>
        </div>

        <a
          href={getExportCsvUrl(session.session_id)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E9E4D5] bg-white px-4 py-2.5 text-xs font-bold text-[#252A23] shadow-xs transition hover:bg-[#E9E4D5]/60 dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
        >
          <FileSpreadsheet className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
          Export Cleanup Report (CSV)
        </a>
      </div>

      {/* Storage Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={HardDrive}
          label="Total Uploaded Size"
          value={stats.total_storage_formatted}
          subtext={`${stats.total_photos} active files`}
          accent="olive"
        />
        <StatCard
          icon={Sparkles}
          label="Potential Storage Savings"
          value={stats.potential_savings_formatted}
          subtext={`${stats.potential_savings_percent}% of total`}
          accent="sage"
        />
        <StatCard
          icon={CheckSquare}
          label="Selected Files Size"
          value={formatBytes(selectedTotalBytes)}
          subtext={`${selectedPhotos.length} selected`}
          accent="amber"
        />
        <StatCard
          icon={ShieldCheck}
          label="Space Already Reclaimed"
          value={stats.space_freed_formatted}
          subtext={`${stats.deleted_count} removed`}
          accent="olive"
        />
      </div>

      {/* Quick Selection Presets */}
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <h3 className="text-sm font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
          Smart Selection Presets (Protected KEEP Originals Excluded)
        </h3>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={allSafeCandidateIds.length === 0}
            onClick={() => onSelectMany(allSafeCandidateIds)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#35452D] px-4 py-2.5 text-xs font-bold text-[#F7F5EC] transition hover:bg-[#2A3723] disabled:opacity-40 dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <CheckSquare className="h-3.5 w-3.5" />
            Select All Safe Candidates ({allSafeCandidateIds.length})
          </button>

          <button
            type="button"
            disabled={exactCandidateIds.length === 0}
            onClick={() => onSelectMany(exactCandidateIds)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-4 py-2.5 text-xs font-bold text-[#252A23] transition hover:bg-[#E9E4D5] disabled:opacity-40 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <CopyCheck className="h-3.5 w-3.5" />
            Exact Duplicates ({exactCandidateIds.length})
          </button>

          <button
            type="button"
            disabled={blurryCandidateIds.length === 0}
            onClick={() => onSelectMany(blurryCandidateIds)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-4 py-2.5 text-xs font-bold text-[#252A23] transition hover:bg-[#E9E4D5] disabled:opacity-40 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Blurry Photos ({blurryCandidateIds.length})
          </button>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onDeselectAll}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E9E4D5] px-4 py-2.5 text-xs font-bold text-[#252A23]/75 transition hover:bg-[#E9E4D5]/50 disabled:opacity-40 dark:border-[#3A4336] dark:text-[#E9E4D5]"
          >
            <Square className="h-3.5 w-3.5" />
            Deselect All
          </button>
        </div>
      </div>

      {/* Selected Cleanup Queue */}
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E9E4D5] pb-4 dark:border-[#343B31] sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Selected Cleanup Queue ({selectedPhotos.length})
            </h3>
            <p className="text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
              Total size of selected files: <strong>{formatBytes(selectedTotalBytes)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={selectedPhotos.length === 0 || downloadingZip}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 rounded-xl border border-[#A8B69A] bg-[#F7F5EC] px-4 py-2.5 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5] disabled:opacity-40 dark:border-[#4B5746] dark:bg-[#1E231C] dark:text-[#A8B69A]"
            >
              <Download className="h-4 w-4" />
              {downloadingZip ? "Packaging ZIP..." : "Download Selected (ZIP)"}
            </button>

            <button
              type="button"
              disabled={selectedPhotos.length === 0}
              onClick={onOpenConfirmCleanup}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              Review &amp; Delete Selected
            </button>
          </div>
        </div>

        {selectedPhotos.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
            No files selected yet. Use the presets above or select photos in Duplicate Photos, Near Duplicates, or Blurry Photos.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#E9E4D5] dark:divide-[#343B31]">
            {selectedPhotos.map((photo) => (
              <div
                key={photo.id}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={getImageUrl(photo.url)}
                    alt={photo.filename}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#252A23] dark:text-[#F7F5EC]">
                      {photo.filename}
                    </p>
                    <p className="text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
                      {photo.width}×{photo.height} • {photo.blur_category} • {photo.reason}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                    {photo.size_formatted}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleSelect(photo.id)}
                    aria-label={`Remove ${photo.filename} from queue`}
                    className="rounded-lg p-1.5 text-[#252A23]/55 hover:bg-[#E9E4D5] hover:text-[#252A23] dark:text-[#E9E4D5]/60 dark:hover:bg-[#31382E]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cleanup Activity Log */}
      {cleanup_history && cleanup_history.length > 0 && (
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <h3 className="text-sm font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
            Cleanup Log (This Session)
          </h3>
          <div className="mt-3 space-y-2.5">
            {cleanup_history.map((entry, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7F5EC] px-4 py-3 text-xs dark:bg-[#1E231C]"
              >
                <span className="font-semibold text-[#252A23] dark:text-[#F7F5EC]">
                  Removed {entry.deleted_count} file(s): {entry.filenames.join(", ")}
                </span>
                <span className="font-bold text-[#35452D] dark:text-[#A8B69A]">
                  +{entry.freed_formatted} reclaimed
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
