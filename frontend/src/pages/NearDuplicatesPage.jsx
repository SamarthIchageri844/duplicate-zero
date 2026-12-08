import React, { useMemo, useState } from "react";
import { Images, Columns2, SlidersHorizontal, Trash2, CheckCircle2 } from "lucide-react";
import EmptyState from "../components/EmptyState";
import PhotoCard from "../components/PhotoCard";
import FilterToolbar from "../components/FilterToolbar";
import { matchesSearch, sortPhotos } from "../utils/photoHelpers";

export default function NearDuplicatesPage({
  session,
  selectedIds,
  onToggleSelect,
  onSelectMany,
  onDeselectMany,
  onPreviewPhoto,
  onCompareGroup,
  onUpdateThresholds,
  isReanalyzing,
  onNavigate,
  onLoadSamples,
  loadingSamples,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("sharpness_desc");
  const [draftSimilarity, setDraftSimilarity] = useState(
    session?.similarity_threshold ?? 10
  );

  const nearGroups = useMemo(() => {
    if (!session?.near_groups) return [];
    return session.near_groups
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
        icon={Images}
        title="No scan data available"
        description="Scan photos to detect visually similar bursts, resized copies, and compressed variants using pHash & dHash."
        onGoToScan={() => onNavigate("scan")}
        onLoadSamples={onLoadSamples}
        loadingSamples={loadingSamples}
      />
    );
  }

  const allReviewIds = session.near_groups.flatMap((g) =>
    g.items.filter((i) => i.recommendation === "REVIEW").map((i) => i.photo_id)
  );

  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
            Near Duplicates &amp; Burst Shots
          </h2>
          <p className="mt-1 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Grouped using pHash &amp; dHash Hamming Distance. The sharpest photo in each cluster is marked KEEP.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <button
            onClick={() => onNavigate("optimizer")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#35452D] px-4 py-2.5 text-xs font-bold text-[#F7F5EC] shadow-sm transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Trash2 className="h-4 w-4" />
            Optimize {selectedIds.length} Selected
          </button>
        )}
      </div>

      {/* Live Similarity Threshold Control */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E9E4D5] bg-white p-4 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] md:flex-row md:items-center">
        <div className="flex flex-1 items-center gap-4">
          <SlidersHorizontal className="h-5 w-5 shrink-0 text-[#35452D] dark:text-[#A8B69A]" />
          <div className="flex-1">
            <div className="flex justify-between text-xs font-bold">
              <span>Hamming Distance Threshold (Current: ≤ {session.similarity_threshold} bits)</span>
              <span className="text-[#35452D] dark:text-[#A8B69A]">Draft: {draftSimilarity} bits</span>
            </div>
            <input
              type="range"
              min={2}
              max={24}
              value={draftSimilarity}
              onChange={(e) => setDraftSimilarity(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#35452D]"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={isReanalyzing}
          onClick={() =>
            onUpdateThresholds({
              blurThreshold: session.blur_threshold,
              similarityThreshold: draftSimilarity,
            })
          }
          className="rounded-xl bg-[#35452D] px-4 py-2 text-xs font-bold text-[#F7F5EC] transition hover:bg-[#2A3723] disabled:opacity-50 dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          {isReanalyzing ? "Updating..." : "Apply Similarity Threshold"}
        </button>
      </div>

      <FilterToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onSelectAll={() => onSelectMany(allReviewIds)}
        onDeselectAll={() => onDeselectMany(allReviewIds)}
        selectAllLabel={`Select All ${allReviewIds.length} Review Variants`}
      />

      {session.near_groups.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <CheckCircle2 className="h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h3 className="mt-4 text-lg font-bold">No near-duplicate groups found</h3>
          <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
            Try increasing the Hamming distance threshold above if you want to catch looser visual similarities.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {nearGroups.map((group, idx) => (
            <div
              key={group.group_id}
              className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E4D5] pb-4 dark:border-[#343B31]">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-lg bg-[#A8B69A]/30 px-2.5 py-1 text-xs font-bold text-[#35452D] dark:bg-[#35452D] dark:text-[#A8B69A]">
                      Near Group #{idx + 1}
                    </span>
                    <span className="text-xs font-semibold text-[#252A23]/70 dark:text-[#E9E4D5]/75">
                      {group.count} similar photos • Avg similarity: {group.avg_similarity_percent}% • Savable:{" "}
                      {group.potential_savings_formatted}
                    </span>
                  </div>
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
                    showSimilarity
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
