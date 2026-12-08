import React, { useMemo, useState } from "react";
import { CopyCheck, Columns2, Trash2, CheckCircle2 } from "lucide-react";
import EmptyState from "../components/EmptyState";
import PhotoCard from "../components/PhotoCard";
import FilterToolbar from "../components/FilterToolbar";
import { matchesSearch, sortPhotos } from "../utils/photoHelpers";

export default function DuplicatePhotosPage({
  session,
  selectedIds,
  onToggleSelect,
  onSelectMany,
  onDeselectMany,
  onPreviewPhoto,
  onCompareGroup,
  onNavigate,
  onLoadSamples,
  loadingSamples,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("size_desc");

  const exactGroups = useMemo(() => {
    if (!session?.exact_groups) return [];
    return session.exact_groups
      .map((group) => {
        const items = sortPhotos(
          group.items.filter((item) => matchesSearch(item, searchQuery)),
          sortBy
        );
        return { ...group, filteredItems: items };
      })
      .filter((g) => g.filteredItems.length > 0);
  }, [session, searchQuery, sortBy]);

  if (!session) {
    return (
      <EmptyState
        icon={CopyCheck}
        title="No scan data available"
        description="Run a photo scan to detect exact byte-for-byte duplicate files using SHA-256."
        onGoToScan={() => onNavigate("scan")}
        onLoadSamples={onLoadSamples}
        loadingSamples={loadingSamples}
      />
    );
  }

  const allReviewIds = session.exact_groups.flatMap((g) =>
    g.items.filter((i) => i.recommendation === "REVIEW").map((i) => i.photo_id)
  );

  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
            Exact Duplicate Photos
          </h2>
          <p className="mt-1 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Detected via SHA-256 cryptographic hashing. One original per group is protected as KEEP.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <button
            onClick={() => onNavigate("optimizer")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#35452D] px-4 py-2.5 text-xs font-bold text-[#F7F5EC] shadow-sm transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Trash2 className="h-4 w-4" />
            Review {selectedIds.length} Selected in Optimizer
          </button>
        )}
      </div>

      <FilterToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onSelectAll={() => onSelectMany(allReviewIds)}
        onDeselectAll={() => onDeselectMany(allReviewIds)}
        selectAllLabel={`Select All ${allReviewIds.length} Duplicates`}
      />

      {session.exact_groups.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <CheckCircle2 className="h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h3 className="mt-4 text-lg font-bold">No exact duplicates found</h3>
          <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
            Every photo in this session has a unique SHA-256 signature. Check Near Duplicates for burst or resized copies.
          </p>
        </div>
      ) : exactGroups.length === 0 ? (
        <div className="rounded-2xl border border-[#E9E4D5] bg-white p-10 text-center text-sm dark:border-[#343B31] dark:bg-[#252A23]">
          No exact duplicate filenames match "{searchQuery}".
        </div>
      ) : (
        <div className="space-y-6">
          {exactGroups.map((group, idx) => (
            <div
              key={group.group_id}
              className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E4D5] pb-4 dark:border-[#343B31]">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-[#35452D] px-2.5 py-1 text-xs font-bold text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]">
                      Exact Group #{idx + 1}
                    </span>
                    <span className="text-xs font-semibold text-[#252A23]/65 dark:text-[#E9E4D5]/70">
                      {group.count} identical copies • Savable: {group.potential_savings_formatted}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-[#252A23]/55 dark:text-[#A8B69A]/70">
                    SHA-256: {group.sha256}
                  </p>
                </div>

                <button
                  onClick={() => onCompareGroup(group.group_id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3.5 py-2 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#A8B69A]"
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  Compare Side-by-Side
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {group.filteredItems.map((item) => (
                  <PhotoCard
                    key={item.photo_id}
                    photo={{ ...item, id: item.photo_id, is_protected_keep: item.recommendation === "KEEP" }}
                    selected={selectedIds.includes(item.photo_id)}
                    onToggleSelect={onToggleSelect}
                    onPreview={onPreviewPhoto}
                    onCompare={() => onCompareGroup(group.group_id)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
