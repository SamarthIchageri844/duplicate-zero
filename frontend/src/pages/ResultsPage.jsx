import React, { useState } from "react";
import { CopyCheck, Images, Sparkles, CheckCircle2, Upload } from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import PhotoCard from "../components/PhotoCard";

export default function ResultsPage({
  session,
  selectedIds,
  onKeepPhoto,
  onSelectForDeletion,
  onComparePhoto,
  onViewDetails,
  onGoToCleanup,
  onGoToScan,
  onBack,
}) {
  const [activeCategory, setActiveCategory] = useState("exact");

  if (!session) {
    return (
      <div className="mx-auto max-w-4xl animate-fade-slide">
        <PageHeader
          title="Results"
          subtitle="Review exact duplicates, similar photos, and blurry photos found during your scan."
          onBack={onBack}
          backLabel="Back"
        />
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <Images className="mx-auto h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h2 className="mt-4 text-xl font-extrabold">No Scan Results Yet</h2>
          <p className="mt-2 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Upload your photos and click Start Smart Scan first to see your results here.
          </p>
          <button
            type="button"
            onClick={onGoToScan}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-7 py-4 text-base font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Upload className="h-5 w-5" />
            GO TO SCAN PHOTOS
          </button>
        </div>
      </div>
    );
  }

  const exactGroups = session.exact_groups || [];
  const nearGroups = session.near_groups || [];
  const blurryPhotos = session.blurry_photos || [];

  const exactCount = exactGroups.reduce((sum, g) => sum + g.items.length, 0);
  const similarCount = nearGroups.reduce((sum, g) => sum + g.items.length, 0);
  const blurryCount = blurryPhotos.length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Scan Results"
        subtitle="Pick a category below to review your photos. Choose KEEP PHOTO or SELECT TO DELETE on each card."
        onBack={onBack}
        backLabel="Back to Scan"
      />

      {/* Three Large Category Buttons */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setActiveCategory("exact")}
          className={`flex items-center justify-between rounded-2xl border-2 px-6 py-5 text-left transition ${
            activeCategory === "exact"
              ? "border-[#35452D] bg-[#35452D] text-[#F7F5EC] shadow-md dark:border-[#A8B69A] dark:bg-[#A8B69A] dark:text-[#252A23]"
              : "border-[#E9E4D5] bg-white text-[#252A23] hover:border-[#A8B69A] dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
          }`}
        >
          <div className="flex items-center gap-3.5">
            <CopyCheck className="h-7 w-7 shrink-0" />
            <div>
              <span className="block text-base font-extrabold">Exact Duplicates</span>
              <span className="text-xs opacity-80">{exactGroups.length} group(s)</span>
            </div>
          </div>
          <span className="rounded-full bg-black/15 px-3 py-1 text-sm font-extrabold">
            {exactCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("similar")}
          className={`flex items-center justify-between rounded-2xl border-2 px-6 py-5 text-left transition ${
            activeCategory === "similar"
              ? "border-[#35452D] bg-[#35452D] text-[#F7F5EC] shadow-md dark:border-[#A8B69A] dark:bg-[#A8B69A] dark:text-[#252A23]"
              : "border-[#E9E4D5] bg-white text-[#252A23] hover:border-[#A8B69A] dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
          }`}
        >
          <div className="flex items-center gap-3.5">
            <Images className="h-7 w-7 shrink-0" />
            <div>
              <span className="block text-base font-extrabold">Similar Photos</span>
              <span className="text-xs opacity-80">{nearGroups.length} group(s)</span>
            </div>
          </div>
          <span className="rounded-full bg-black/15 px-3 py-1 text-sm font-extrabold">
            {similarCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("blurry")}
          className={`flex items-center justify-between rounded-2xl border-2 px-6 py-5 text-left transition ${
            activeCategory === "blurry"
              ? "border-[#35452D] bg-[#35452D] text-[#F7F5EC] shadow-md dark:border-[#A8B69A] dark:bg-[#A8B69A] dark:text-[#252A23]"
              : "border-[#E9E4D5] bg-white text-[#252A23] hover:border-[#A8B69A] dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
          }`}
        >
          <div className="flex items-center gap-3.5">
            <Sparkles className="h-7 w-7 shrink-0" />
            <div>
              <span className="block text-base font-extrabold">Blurry Photos</span>
              <span className="text-xs opacity-80">Out-of-focus shots</span>
            </div>
          </div>
          <span className="rounded-full bg-black/15 px-3 py-1 text-sm font-extrabold">
            {blurryCount}
          </span>
        </button>
      </div>

      {/* Category 1: Exact Duplicates */}
      {activeCategory === "exact" && (
        <div className="space-y-6">
          {exactGroups.length === 0 ? (
            <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#35452D] dark:text-[#A8B69A]" />
              <h3 className="mt-3 text-lg font-bold">No exact duplicates found</h3>
              <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
                All your uploaded files are unique. Check Similar Photos or Blurry Photos above.
              </p>
            </div>
          ) : (
            exactGroups.map((group, idx) => (
              <div
                key={group.group_id}
                className="rounded-3xl border border-[#E9E4D5] bg-[#FAF8F1] p-5 dark:border-[#343B31] dark:bg-[#1E231C]"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                    Exact Copy Group #{idx + 1} ({group.count} identical photos)
                  </h3>
                  <span className="text-xs font-bold text-[#252A23]/70 dark:text-[#E9E4D5]/75">
                    Save up to {group.potential_savings_formatted}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((item) => {
                    const full =
                      session.photos.find((p) => p.id === item.photo_id) || {
                        ...item,
                        id: item.photo_id,
                      };
                    return (
                      <PhotoCard
                        key={item.photo_id}
                        photo={full}
                        isSelectedForDeletion={selectedIds.includes(item.photo_id)}
                        onKeepPhoto={onKeepPhoto}
                        onSelectForDeletion={onSelectForDeletion}
                        onCompare={onComparePhoto}
                        onViewDetails={onViewDetails}
                      />
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Category 2: Similar Photos */}
      {activeCategory === "similar" && (
        <div className="space-y-6">
          {nearGroups.length === 0 ? (
            <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#35452D] dark:text-[#A8B69A]" />
              <h3 className="mt-3 text-lg font-bold">No similar photo groups found</h3>
              <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
                We did not find burst or look-alike shots in this scan.
              </p>
            </div>
          ) : (
            nearGroups.map((group, idx) => (
              <div
                key={group.group_id}
                className="rounded-3xl border border-[#E9E4D5] bg-[#FAF8F1] p-5 dark:border-[#343B31] dark:bg-[#1E231C]"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                    Similar Photo Group #{idx + 1} ({group.count} photos • {group.avg_similarity_percent}% similar)
                  </h3>
                  <span className="text-xs font-bold text-[#252A23]/70 dark:text-[#E9E4D5]/75">
                    Sharpest shot marked Best Photo
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((item) => {
                    const full =
                      session.photos.find((p) => p.id === item.photo_id) || {
                        ...item,
                        id: item.photo_id,
                      };
                    return (
                      <PhotoCard
                        key={item.photo_id}
                        photo={full}
                        isSelectedForDeletion={selectedIds.includes(item.photo_id)}
                        onKeepPhoto={onKeepPhoto}
                        onSelectForDeletion={onSelectForDeletion}
                        onCompare={onComparePhoto}
                        onViewDetails={onViewDetails}
                      />
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Category 3: Blurry Photos */}
      {activeCategory === "blurry" && (
        <div>
          {blurryPhotos.length === 0 ? (
            <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#35452D] dark:text-[#A8B69A]" />
              <h3 className="mt-3 text-lg font-bold">No blurry photos detected</h3>
              <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
                All scanned photos look clear and sharp!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {blurryPhotos.map((photo) => (
                <PhotoCard
                  key={photo.id}
                  photo={photo}
                  isSelectedForDeletion={selectedIds.includes(photo.id)}
                  onKeepPhoto={onKeepPhoto}
                  onSelectForDeletion={onSelectForDeletion}
                  onCompare={onComparePhoto}
                  onViewDetails={onViewDetails}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <PageFooterNav
        onBack={onBack}
        backLabel="Back to Scan"
        onContinue={onGoToCleanup}
        continueLabel={`Continue to Clean (${selectedIds.length} Selected)`}
        continueDisabled={selectedIds.length === 0}
      />
    </div>
  );
}
