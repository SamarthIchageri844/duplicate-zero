import React, { useMemo, useState } from "react";
import {
  Images,
  CopyCheck,
  Layers,
  Sparkles,
  HardDrive,
  PiggyBank,
  UploadCloud,
  Download,
  ArrowRight,
  Trash2,
} from "lucide-react";
import StatCard from "../components/StatCard";
import EmptyState from "../components/EmptyState";
import PhotoCard from "../components/PhotoCard";
import FilterToolbar from "../components/FilterToolbar";
import {
  StorageDonutChart,
  BlurDistributionBars,
  FormatBreakdownPills,
} from "../components/Charts";
import { getExportCsvUrl } from "../api";
import { matchesSearch, sortPhotos } from "../utils/photoHelpers";

export default function DashboardPage({
  session,
  selectedIds,
  onToggleSelect,
  onNavigate,
  onLoadSamples,
  loadingSamples,
  onPreviewPhoto,
  onSelectAllSafe,
  onDeselectAll,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [sortBy, setSortBy] = useState("size_desc");

  const filteredPhotos = useMemo(() => {
    if (!session?.photos) return [];
    const list = session.photos.filter((photo) => {
      if (!matchesSearch(photo, searchQuery)) return false;
      if (filterType === "exact") return Boolean(photo.exact_group_id);
      if (filterType === "near") return Boolean(photo.near_group_id);
      if (filterType === "blurry") return Boolean(photo.is_blurry);
      if (filterType === "keep") return photo.recommendation === "KEEP";
      if (filterType === "review") return photo.recommendation === "REVIEW";
      return true;
    });
    return sortPhotos(list, sortBy);
  }, [session, searchQuery, filterType, sortBy]);

  if (!session) {
    return (
      <div className="space-y-8 animate-fade-slide">
        {/* Editorial Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-[#E9E4D5] bg-gradient-to-br from-[#35452D] via-[#2F3E27] to-[#252A23] p-8 text-[#F7F5EC] shadow-lg sm:p-10">
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#A8B69A]/20 px-3.5 py-1 text-xs font-bold tracking-wider text-[#A8B69A] uppercase">
              DuplicateZero • Computer Vision Studio
            </span>
            <h2 className="mt-4 font-serif text-4xl leading-tight tracking-tight sm:text-5xl">
              Find Duplicates. Remove Clutter.{" "}
              <span className="italic text-[#A8B69A]">Reclaim Your Space.</span>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#E9E4D5]/90 sm:text-base">
              Analyze your photo library locally using SHA-256 exact hashing, perceptual
              pHash &amp; dHash similarity, and OpenCV Laplacian sharpness scoring — without
              ever uploading personal images to external servers.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                onClick={() => onNavigate("scan")}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F7F5EC] px-5 py-3 text-sm font-bold text-[#252A23] shadow-sm transition hover:bg-[#E9E4D5]"
              >
                <UploadCloud className="h-4 w-4 text-[#35452D]" />
                Scan Your Photos
              </button>
              <button
                onClick={onLoadSamples}
                disabled={loadingSamples}
                className="inline-flex items-center gap-2 rounded-xl border border-[#A8B69A]/50 bg-[#35452D]/60 px-5 py-3 text-sm font-semibold text-[#F7F5EC] transition hover:bg-[#35452D] disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4 text-[#A8B69A]" />
                {loadingSamples ? "Running CV Pipeline..." : "Load Sample Photos"}
              </button>
            </div>
          </div>
        </section>

        <EmptyState
          title="Ready to inspect your photo collection"
          description="Drag and drop JPG, JPEG, PNG, or WEBP files on the Scan Photos page, or click 'Load Sample Photos' above to test exact duplicate, burst, and blur detection right away."
          onGoToScan={() => onNavigate("scan")}
          onLoadSamples={onLoadSamples}
          loadingSamples={loadingSamples}
        />
      </div>
    );
  }

  const { stats, charts } = session;

  return (
    <div className="space-y-7 animate-fade-slide">
      {/* Summary Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold tracking-wider text-[#35452D] uppercase dark:text-[#A8B69A]">
            Active Scan Session • {session.session_id}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
            Collection Overview
          </h2>
          <p className="mt-0.5 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Find Duplicates. Remove Clutter. Reclaim Your Space.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={getExportCsvUrl(session.session_id)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-4 py-2.5 text-xs font-bold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            <Download className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            Download CSV Report
          </a>
          <button
            onClick={() => onNavigate("optimizer")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#35452D] px-4 py-2.5 text-xs font-bold text-[#F7F5EC] shadow-xs transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Trash2 className="h-4 w-4" />
            Optimize Storage ({selectedIds.length} selected)
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 6 Core Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          icon={Images}
          label="Total Photos Scanned"
          value={stats.total_photos}
          subtext={stats.deleted_count > 0 ? `${stats.deleted_count} cleaned` : "Active"}
          accent="olive"
        />
        <StatCard
          icon={CopyCheck}
          label="Exact Duplicates Found"
          value={stats.exact_duplicates_found}
          subtext={`${stats.exact_duplicate_groups} group(s)`}
          accent="amber"
          onClick={() => onNavigate("duplicates")}
        />
        <StatCard
          icon={Layers}
          label="Near-Duplicate Groups"
          value={stats.near_duplicate_groups}
          subtext={`${stats.near_duplicates_found} similar copies`}
          accent="sage"
          onClick={() => onNavigate("near")}
        />
        <StatCard
          icon={Sparkles}
          label="Blurry Photos Detected"
          value={stats.blurry_photos}
          subtext={`${stats.very_blurry_photos} very blurry`}
          accent="rose"
          onClick={() => onNavigate("blurry")}
        />
        <StatCard
          icon={HardDrive}
          label="Storage Used"
          value={stats.total_storage_formatted}
          subtext={
            stats.space_freed_bytes > 0
              ? `${stats.space_freed_formatted} freed`
              : "Current footprint"
          }
          accent="olive"
        />
        <StatCard
          icon={PiggyBank}
          label="Estimated Savable Space"
          value={stats.potential_savings_formatted}
          subtext={`${stats.potential_savings_percent}% reclaimable`}
          accent="sage"
          onClick={() => onNavigate("optimizer")}
        />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <h3 className="text-base font-bold text-[#252A23] dark:text-[#F7F5EC]">
            Storage Composition &amp; Savings
          </h3>
          <p className="mb-5 text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
            Hover segments to inspect reclaimable space by category
          </p>
          <StorageDonutChart
            breakdown={charts.storage_breakdown}
            totalFormatted={stats.total_storage_formatted}
          />
        </div>

        <div className="flex flex-col justify-between gap-6 rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <div>
            <h3 className="text-base font-bold text-[#252A23] dark:text-[#F7F5EC]">
              Focus &amp; Sharpness Quality
            </h3>
            <p className="mb-4 text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
              Laplacian variance classification (Threshold: {session.blur_threshold})
            </p>
            <BlurDistributionBars
              blurDistribution={charts.blur_distribution}
              totalPhotos={stats.total_photos}
            />
          </div>

          <div className="border-t border-[#E9E4D5] pt-4 dark:border-[#343B31]">
            <p className="mb-3 text-xs font-bold tracking-wider text-[#252A23]/60 uppercase dark:text-[#A8B69A]">
              File Formats Breakdown
            </p>
            <FormatBreakdownPills formatDistribution={charts.format_distribution} />
          </div>
        </div>
      </div>

      {/* Interactive Library Explorer */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Scanned Photo Library ({filteredPhotos.length})
            </h3>
            <p className="text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
              Search, filter by duplicate type, sort, and manually queue photos for cleanup
            </p>
          </div>
        </div>

        <FilterToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          sortBy={sortBy}
          onSortChange={setSortBy}
          filterType={filterType}
          onFilterTypeChange={setFilterType}
          filterOptions={[
            { value: "all", label: "All Photos" },
            { value: "exact", label: "Exact Duplicates" },
            { value: "near", label: "Near Duplicates" },
            { value: "blurry", label: "Blurry Photos" },
            { value: "review", label: "Recommended Review" },
            { value: "keep", label: "Protected Keep" },
          ]}
          onSelectAll={onSelectAllSafe}
          onDeselectAll={onDeselectAll}
          selectAllLabel="Select Safe Candidates"
        />

        {filteredPhotos.length === 0 ? (
          <div className="rounded-2xl border border-[#E9E4D5] bg-white p-10 text-center text-sm text-[#252A23]/65 dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#E9E4D5]/70">
            No photos match your current search or filter criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredPhotos.map((photo) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                selected={selectedIds.includes(photo.id)}
                onToggleSelect={onToggleSelect}
                onPreview={onPreviewPhoto}
                showSimilarity={Boolean(photo.near_group_id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
