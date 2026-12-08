import React, { useMemo, useState } from "react";
import { Sparkles, SlidersHorizontal, Trash2, CheckCircle2 } from "lucide-react";
import EmptyState from "../components/EmptyState";
import PhotoCard from "../components/PhotoCard";
import FilterToolbar from "../components/FilterToolbar";
import { matchesSearch, sortPhotos } from "../utils/photoHelpers";

export default function BlurryPhotosPage({
  session,
  selectedIds,
  onToggleSelect,
  onSelectMany,
  onDeselectMany,
  onPreviewPhoto,
  onUpdateThresholds,
  isReanalyzing,
  onNavigate,
  onLoadSamples,
  loadingSamples,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("sharpness_asc");
  const [blurFilter, setBlurFilter] = useState("blurry_only");
  const [draftBlurThreshold, setDraftBlurThreshold] = useState(
    session?.blur_threshold ?? 100
  );

  const filteredPhotos = useMemo(() => {
    if (!session?.photos) return [];
    const list = session.photos.filter((p) => {
      if (!matchesSearch(p, searchQuery)) return false;
      if (blurFilter === "blurry_only") return p.is_blurry;
      if (blurFilter === "very_blurry") return p.blur_category === "Very Blurry";
      if (blurFilter === "slightly_blurry") return p.blur_category === "Slightly Blurry";
      if (blurFilter === "clear") return p.blur_category === "Clear";
      return true;
    });
    return sortPhotos(list, sortBy);
  }, [session, searchQuery, blurFilter, sortBy]);

  if (!session) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No scan data available"
        description="Upload photos to measure sharpness using OpenCV's Laplacian Variance algorithm."
        onGoToScan={() => onNavigate("scan")}
        onLoadSamples={onLoadSamples}
        loadingSamples={loadingSamples}
      />
    );
  }

  const selectableBlurryIds = filteredPhotos
    .filter((p) => p.is_blurry && !p.is_protected_keep)
    .map((p) => p.id);

  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
            Blurry Photos Detector
          </h2>
          <p className="mt-1 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Laplacian Variance measures edge contrast. Adjust the threshold below to tune Clear, Slightly Blurry, and Very Blurry classification.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <button
            onClick={() => onNavigate("optimizer")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#35452D] px-4 py-2.5 text-xs font-bold text-[#F7F5EC] shadow-sm transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Trash2 className="h-4 w-4" />
            Clean Up {selectedIds.length} Selected
          </button>
        )}
      </div>

      {/* Live Blur Threshold Slider */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E9E4D5] bg-white p-4 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] md:flex-row md:items-center">
        <div className="flex flex-1 items-center gap-4">
          <SlidersHorizontal className="h-5 w-5 shrink-0 text-[#35452D] dark:text-[#A8B69A]" />
          <div className="flex-1">
            <div className="flex justify-between text-xs font-bold">
              <span>Blur Sharpness Threshold (Active: {session.blur_threshold})</span>
              <span className="text-[#35452D] dark:text-[#A8B69A]">
                Draft: {draftBlurThreshold} (Very Blurry &lt; {Math.round(draftBlurThreshold * 0.45)})
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={350}
              step={5}
              value={draftBlurThreshold}
              onChange={(e) => setDraftBlurThreshold(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#35452D]"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={isReanalyzing}
          onClick={() =>
            onUpdateThresholds({
              blurThreshold: draftBlurThreshold,
              similarityThreshold: session.similarity_threshold,
            })
          }
          className="rounded-xl bg-[#35452D] px-4 py-2 text-xs font-bold text-[#F7F5EC] transition hover:bg-[#2A3723] disabled:opacity-50 dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          {isReanalyzing ? "Updating..." : "Apply Blur Threshold"}
        </button>
      </div>

      <FilterToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sortBy={sortBy}
        onSortChange={setSortBy}
        filterType={blurFilter}
        onFilterTypeChange={setBlurFilter}
        filterOptions={[
          { value: "blurry_only", label: `All Blurry (${session.stats.blurry_photos})` },
          { value: "very_blurry", label: `Very Blurry (${session.stats.very_blurry_photos})` },
          { value: "slightly_blurry", label: `Slightly Blurry (${session.stats.slightly_blurry_photos})` },
          { value: "clear", label: `Clear Only (${session.stats.clear_photos})` },
          { value: "all", label: `All Photos (${session.stats.total_photos})` },
        ]}
        onSelectAll={() => onSelectMany(selectableBlurryIds)}
        onDeselectAll={() => onDeselectMany(selectableBlurryIds)}
        selectAllLabel={`Select ${selectableBlurryIds.length} Blurry`}
      />

      {filteredPhotos.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <CheckCircle2 className="h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h3 className="mt-4 text-lg font-bold">No blurry photos in this view</h3>
          <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
            All photos meet the current sharpness threshold of {session.blur_threshold}.
          </p>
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
            />
          ))}
        </div>
      )}
    </div>
  );
}
