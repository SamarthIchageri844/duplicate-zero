import React, { useEffect, useMemo, useState } from "react";
import {
  Columns2,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  Check,
  Maximize2,
  Trash2,
} from "lucide-react";
import EmptyState from "../components/EmptyState";
import { getImageUrl } from "../api";

export default function ComparePhotosPage({
  session,
  compareGroupId,
  onSelectGroupId,
  selectedIds,
  onToggleSelect,
  onPreviewPhoto,
  onNavigate,
  onLoadSamples,
  loadingSamples,
}) {
  const allGroups = useMemo(() => {
    if (!session) return [];
    const exact = (session.exact_groups || []).map((g, i) => ({
      ...g,
      label: `Exact Duplicate #${i + 1} (${g.count} photos)`,
    }));
    const near = (session.near_groups || []).map((g, i) => ({
      ...g,
      label: `Near Duplicate #${i + 1} (${g.count} photos • ${g.avg_similarity_percent}% match)`,
    }));
    return [...exact, ...near];
  }, [session]);

  const [mode, setMode] = useState("group"); // "group" | "manual"
  const [leftId, setLeftId] = useState("");
  const [rightId, setRightId] = useState("");

  useEffect(() => {
    if (compareGroupId && allGroups.some((g) => g.group_id === compareGroupId)) {
      setMode("group");
    } else if (!compareGroupId && allGroups.length > 0) {
      onSelectGroupId(allGroups[0].group_id);
    }
  }, [compareGroupId, allGroups, onSelectGroupId]);

  useEffect(() => {
    if (session?.photos?.length >= 2) {
      setLeftId((prev) => prev || session.photos[0].id);
      setRightId((prev) => prev || session.photos[1].id);
    }
  }, [session]);

  if (!session) {
    return (
      <EmptyState
        icon={Columns2}
        title="No photos to compare"
        description="Scan a photo collection first to inspect duplicate groups side by side."
        onGoToScan={() => onNavigate("scan")}
        onLoadSamples={onLoadSamples}
        loadingSamples={loadingSamples}
      />
    );
  }

  const activeGroup =
    allGroups.find((g) => g.group_id === compareGroupId) || allGroups[0] || null;

  const manualItems = [
    session.photos.find((p) => p.id === leftId),
    session.photos.find((p) => p.id === rightId),
  ].filter(Boolean);

  const itemsToCompare =
    mode === "group" && activeGroup
      ? activeGroup.items.map((item) => ({ ...item, id: item.photo_id }))
      : manualItems;

  const maxSharpness = Math.max(
    1,
    ...itemsToCompare.map((item) => Number(item.sharpness_score || 0))
  );

  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
            Side-by-Side Comparison
          </h2>
          <p className="mt-1 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Compare dimensions, file size, Laplacian sharpness, and similarity before deciding what to keep.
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

      {/* Mode & Group Selector Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E9E4D5] bg-white p-4 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("group")}
            disabled={allGroups.length === 0}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              mode === "group" && allGroups.length > 0
                ? "bg-[#35452D] text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]"
                : "bg-[#F7F5EC] text-[#252A23] hover:bg-[#E9E4D5] disabled:opacity-40 dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            }`}
          >
            Duplicate Groups ({allGroups.length})
          </button>
          <button
            type="button"
            onClick={() => setMode("manual")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              mode === "manual" || allGroups.length === 0
                ? "bg-[#35452D] text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]"
                : "bg-[#F7F5EC] text-[#252A23] hover:bg-[#E9E4D5] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            }`}
          >
            Custom 2-Photo Pick
          </button>
        </div>

        {mode === "group" && allGroups.length > 0 ? (
          <select
            value={activeGroup?.group_id || ""}
            onChange={(e) => onSelectGroupId(e.target.value)}
            className="rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3.5 py-2 text-sm font-semibold text-[#252A23] focus:border-[#35452D] focus:outline-none dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            {allGroups.map((g) => (
              <option key={g.group_id} value={g.group_id}>
                {g.label}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3 py-2 text-xs font-semibold dark:border-[#3A4336] dark:bg-[#1E231C]"
            >
              {session.photos.map((p) => (
                <option key={p.id} value={p.id}>
                  Left: {p.filename}
                </option>
              ))}
            </select>
            <select
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3 py-2 text-xs font-semibold dark:border-[#3A4336] dark:bg-[#1E231C]"
            >
              {session.photos.map((p) => (
                <option key={p.id} value={p.id}>
                  Right: {p.filename}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Comparison Cards Grid */}
      {itemsToCompare.length === 0 ? (
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center text-sm dark:border-[#343B31] dark:bg-[#252A23]">
          Select at least two photos to compare side by side.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {itemsToCompare.map((item) => {
            const isKeep = item.recommendation === "KEEP" || item.is_protected_keep;
            const isSelected = selectedIds.includes(item.id);
            const sharpnessPct = Math.min(
              100,
              Math.round(((item.sharpness_score || 0) / maxSharpness) * 100)
            );

            return (
              <div
                key={item.id}
                className={`flex flex-col overflow-hidden rounded-3xl border-2 bg-white shadow-sm transition dark:bg-[#252A23] ${
                  isKeep
                    ? "border-[#35452D] dark:border-[#A8B69A]"
                    : isSelected
                    ? "border-rose-600 dark:border-rose-400"
                    : "border-[#E9E4D5] dark:border-[#343B31]"
                }`}
              >
                {/* Recommendation Banner */}
                <div
                  className={`flex items-center justify-between px-5 py-3 text-xs font-bold ${
                    isKeep
                      ? "bg-[#35452D] text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]"
                      : "bg-[#E9E4D5]/80 text-[#252A23] dark:bg-[#31382E] dark:text-[#F7F5EC]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {isKeep ? (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        RECOMMENDED TO KEEP
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        REVIEW CANDIDATE
                      </>
                    )}
                  </span>
                  {item.similarity_percent != null && (
                    <span className="rounded-full bg-black/15 px-2.5 py-0.5 text-[11px]">
                      {item.similarity_percent}% Similar
                    </span>
                  )}
                </div>

                {/* Large Preview */}
                <div className="relative aspect-[16/10] w-full bg-[#1C201A]">
                  <img
                    src={getImageUrl(item.url)}
                    alt={item.filename}
                    onClick={() => onPreviewPhoto(item)}
                    className="h-full w-full cursor-pointer object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => onPreviewPhoto(item)}
                    className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-xl bg-[#252A23]/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs hover:bg-[#35452D]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Inspect
                  </button>
                </div>

                {/* Metrics Table */}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h4 className="truncate text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                      {item.filename}
                    </h4>
                    <p className="mt-1 text-xs text-[#252A23]/65 dark:text-[#E9E4D5]/70">
                      {item.reason}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-[#F7F5EC] p-4 text-xs dark:bg-[#1E231C]">
                      <div>
                        <p className="text-[#252A23]/60 dark:text-[#A8B69A]">Dimensions</p>
                        <p className="mt-0.5 font-bold text-[#252A23] dark:text-[#F7F5EC]">
                          {item.width} × {item.height} px
                        </p>
                      </div>
                      <div>
                        <p className="text-[#252A23]/60 dark:text-[#A8B69A]">File Size</p>
                        <p className="mt-0.5 font-bold text-[#252A23] dark:text-[#F7F5EC]">
                          {item.size_formatted}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#252A23]/60 dark:text-[#A8B69A]">Sharpness Score</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-[#252A23] dark:text-[#F7F5EC]">
                          <Sparkles className="h-3.5 w-3.5 text-[#35452D] dark:text-[#A8B69A]" />
                          {item.sharpness_score} ({item.blur_category})
                        </p>
                      </div>
                      <div>
                        <p className="text-[#252A23]/60 dark:text-[#A8B69A]">Hash Distance</p>
                        <p className="mt-0.5 font-mono text-[11px] font-bold text-[#252A23] dark:text-[#F7F5EC]">
                          {item.phash_distance != null
                            ? `pHash: ${item.phash_distance} | dHash: ${item.dhash_distance}`
                            : "Independent Pick"}
                        </p>
                      </div>
                    </div>

                    {/* Relative Sharpness Bar */}
                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-[11px] font-semibold">
                        <span>Relative Sharpness in Comparison</span>
                        <span>{sharpnessPct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E9E4D5] dark:bg-[#333A30]">
                        <div
                          className="h-full rounded-full bg-[#35452D] dark:bg-[#A8B69A]"
                          style={{ width: `${sharpnessPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="mt-5 border-t border-[#E9E4D5] pt-4 dark:border-[#343B31]">
                    {isKeep ? (
                      <div className="flex items-center justify-center gap-2 rounded-xl bg-[#E9E4D5]/70 py-2.5 text-xs font-bold text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
                        <ShieldCheck className="h-4 w-4" />
                        Protected Best Image — Never Auto-Deleted
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleSelect(item.id)}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                          isSelected
                            ? "bg-rose-600 text-white hover:bg-rose-700"
                            : "border border-[#E9E4D5] bg-[#F7F5EC] text-[#252A23] hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
                        }`}
                      >
                        <Check className="h-4 w-4" />
                        {isSelected ? "Selected for Cleanup" : "Mark for Deletion"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
