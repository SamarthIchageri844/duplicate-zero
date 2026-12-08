import React, { useMemo, useState } from "react";
import { Award, Upload, CheckCircle2 } from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import PhotoCard from "../components/PhotoCard";

export default function BestShotRankingPage({
  session,
  selectedIds,
  onKeepPhoto,
  onSelectForDeletion,
  onComparePhoto,
  onViewDetails,
  onGoToUpload,
  onContinueToCourtroom,
  onBack,
}) {
  const [rankedReady, setRankedReady] = useState(true);

  const rankedGroups = useMemo(() => {
    if (!session) return [];

    // Combine exact & near duplicate groups; if none exist, rank all photos by clarity
    const groups = [];
    (session.near_groups || []).forEach((g, idx) => {
      const sorted = [...g.items].sort((a, b) => {
        if (b.sharpness_score !== a.sharpness_score) {
          return b.sharpness_score - a.sharpness_score;
        }
        return b.size_bytes - a.size_bytes;
      });
      groups.push({
        id: g.group_id,
        title: `Similar Photo Set #${idx + 1}`,
        items: sorted,
      });
    });

    (session.exact_groups || []).forEach((g, idx) => {
      groups.push({
        id: g.group_id,
        title: `Exact Copy Set #${idx + 1}`,
        items: g.items,
      });
    });

    if (groups.length === 0 && session.photos?.length > 0) {
      const sortedAll = [...session.photos].sort(
        (a, b) => b.sharpness_score - a.sharpness_score
      );
      groups.push({
        id: "all-photos-rank",
        title: "All Scanned Photos Ranked by Focus & Detail",
        items: sortedAll,
      });
    }

    return groups;
  }, [session]);

  const buildRankExplanation = (item, index, topItem) => {
    if (index === 0) {
      return `Rank #1: Sharpest focus (Clarity ${item.sharpness_score}) and highest detail (${item.width}×${item.height}). Best shot to keep.`;
    }
    if (item.exact_group_id && item.sharpness_score === topItem.sharpness_score) {
      return `Rank #${index + 1}: Exact identical copy of Rank #1. Safe duplicate to clean up.`;
    }
    if (item.is_blurry) {
      return `Rank #${index + 1}: Lower clarity score (${item.sharpness_score} vs ${topItem.sharpness_score}) and appears blurry.`;
    }
    return `Rank #${index + 1}: Slightly less sharp or lower detail than Rank #1 (Clarity ${item.sharpness_score} vs ${topItem.sharpness_score}).`;
  };

  if (!session) {
    return (
      <div className="mx-auto max-w-4xl animate-fade-slide">
        <PageHeader
          title="Best Shot Ranking"
          subtitle="Let DuplicateZero rank your similar photos from Rank 1 (Best) to Rank 3."
          onBack={onBack}
          backLabel="Back to Home"
        />
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <Award className="mx-auto h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h2 className="mt-4 text-xl font-extrabold">No photos scanned yet</h2>
          <p className="mt-1.5 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Upload and scan photos first so we can rank your sharpest shots.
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
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Best Shot Ranking"
        subtitle="See Rank 1, Rank 2, and Rank 3 for your photos and why each photo received its rank."
        onBack={onBack}
        backLabel="Back"
      />

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E9E4D5] bg-white p-5 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <p className="text-sm font-semibold text-[#252A23]/80 dark:text-[#E9E4D5]/80">
          We check photo clarity, size, and focus to put your very best shot at <strong>Rank #1</strong>.
        </p>

        <button
          type="button"
          onClick={() => setRankedReady(true)}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-6 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          <Award className="h-5 w-5" />
          FIND MY BEST PHOTO
        </button>
      </div>

      {rankedReady && rankedGroups.length === 0 && (
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#35452D] dark:text-[#A8B69A]" />
          <h3 className="mt-3 text-lg font-bold">No photo groups available to rank</h3>
        </div>
      )}

      {rankedReady &&
        rankedGroups.map((group) => (
          <div
            key={group.id}
            className="space-y-4 rounded-3xl border border-[#E9E4D5] bg-[#FAF8F1] p-5 dark:border-[#343B31] dark:bg-[#1E231C]"
          >
            <h3 className="text-lg font-extrabold text-[#35452D] dark:text-[#A8B69A]">
              {group.title}
            </h3>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {group.items.map((item, idx) => {
                const pid = item.photo_id || item.id;
                const fullPhoto =
                  session.photos.find((p) => p.id === pid) || { ...item, id: pid };

                return (
                  <PhotoCard
                    key={pid}
                    photo={fullPhoto}
                    rankNumber={idx + 1}
                    rankExplanation={buildRankExplanation(fullPhoto, idx, group.items[0])}
                    isSelectedForDeletion={selectedIds.includes(pid)}
                    onKeepPhoto={onKeepPhoto}
                    onSelectForDeletion={onSelectForDeletion}
                    onCompare={onComparePhoto}
                    onViewDetails={onViewDetails}
                  />
                );
              })}
            </div>
          </div>
        ))}

      <PageFooterNav
        onBack={onBack}
        backLabel="Back"
        onContinue={onContinueToCourtroom}
        continueLabel="Continue to Photo Courtroom"
      />
    </div>
  );
}
