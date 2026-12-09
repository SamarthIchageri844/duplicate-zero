import React, { useMemo, useState } from "react";
import {
  CheckSquare,
  Trash2,
  Upload,
  CheckCircle2,
  Sparkles,
  Laptop,
  Smartphone,
  XCircle,
} from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import PhotoCard from "../components/PhotoCard";
import { formatBytes } from "../utils/photoHelpers";

export default function SmartSelectionPage({
  session,
  selectedIds,
  onFindPhotosToClean,
  onSelectBySource,
  onDeselectAll,
  onKeepPhoto,
  onSelectForDeletion,
  onComparePhoto,
  onViewDetails,
  onOpenCleanupConfirm,
  onGoToUpload,
  onBack,
}) {
  const [filterTab, setFilterTab] = useState("recommended");

  const visiblePhotos = useMemo(() => {
    if (!session?.photos) return [];
    if (filterTab === "recommended") {
      return session.photos.filter(
        (p) => !p.is_protected_keep && (p.recommendation === "REVIEW" || p.is_blurry)
      );
    }
    if (filterTab === "exact") {
      return session.photos.filter((p) => Boolean(p.exact_group_id));
    }
    if (filterTab === "similar") {
      return session.photos.filter((p) => Boolean(p.near_group_id));
    }
    if (filterTab === "blurry") {
      return session.photos.filter((p) => p.is_blurry);
    }
    return session.photos;
  }, [session, filterTab]);

  if (!session) {
    return (
      <div className="mx-auto max-w-4xl animate-fade-slide">
        <PageHeader
          title="Smart Selection"
          subtitle="Quickly find duplicate and blurry photos you can safely remove."
          onBack={onBack}
          backLabel="Back to Home"
        />
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <CheckSquare className="mx-auto h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h2 className="mt-4 text-xl font-extrabold">No scanned photos yet</h2>
          <p className="mt-1.5 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Upload and scan your photos first so we can suggest which ones to keep or clean.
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

  const selectedPhotos = session.photos.filter((p) => selectedIds.includes(p.id));
  const selectedBytes = selectedPhotos.reduce((sum, p) => sum + p.size_bytes, 0);

  const laptopCount = session.photos.filter(
    (p) => !p.source_type?.startsWith("phone_")
  ).length;
  const androidCount = session.photos.filter(
    (p) => p.source_type === "phone_android"
  ).length;
  const iphoneCount = session.photos.filter(
    (p) => p.source_type === "phone_iphone"
  ).length;

  const tabs = [
    { id: "recommended", label: "Recommended to Clean" },
    { id: "exact", label: "Exact Copies" },
    { id: "similar", label: "Similar Photos" },
    { id: "blurry", label: "Blurry Photos" },
    { id: "all", label: `All Photos (${session.photos.length})` },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Smart Selection"
        subtitle="Step 3: Review our suggestions. Click KEEP PHOTO to protect a photo or SELECT TO DELETE to remove it."
        onBack={onBack}
        backLabel="Back"
      />

      {/* Primary Single Action Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#E9E4D5] bg-white p-5 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setFilterTab("recommended");
              onFindPhotosToClean();
            }}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-6 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Sparkles className="h-5 w-5" />
            FIND PHOTOS TO CLEAN
          </button>

          <p className="text-xs font-semibold text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Automatically picks extra copies &amp; blurry shots while keeping your best shot safe.
          </p>
        </div>

        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={onOpenCleanupConfirm}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-700 px-6 py-4 text-sm font-extrabold text-white shadow-md transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Trash2 className="h-5 w-5" />
          CLEAN {selectedIds.length} SELECTED ({formatBytes(selectedBytes)})
        </button>
      </div>

      {/* Source-Aware Selection Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E9E4D5] bg-[#FAF8F1] px-5 py-3.5 dark:border-[#343B31] dark:bg-[#252A23]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-extrabold text-[#252A23]/70 dark:text-[#A8B69A]">
            Select by Source:
          </span>
          <button
            type="button"
            disabled={laptopCount === 0}
            onClick={() => onSelectBySource?.("laptop")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-white px-3.5 py-2 text-xs font-extrabold text-[#35452D] transition hover:bg-[#E9E4D5]/60 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#A8B69A]"
          >
            <Laptop className="h-3.5 w-3.5" />
            Select All Laptop ({laptopCount})
          </button>
          <button
            type="button"
            disabled={androidCount === 0}
            onClick={() => onSelectBySource?.("phone_android")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Select All Android ({androidCount})
          </button>
          <button
            type="button"
            disabled={iphoneCount === 0}
            onClick={() => onSelectBySource?.("phone_iphone")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Select All iPhone ({iphoneCount})
          </button>
        </div>

        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={() => onDeselectAll?.()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-white px-3.5 py-2 text-xs font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
        >
          <XCircle className="h-3.5 w-3.5" />
          Deselect All
        </button>
      </div>

      {/* Simple Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`rounded-2xl px-4 py-2.5 text-xs font-extrabold transition ${
              filterTab === tab.id
                ? "bg-[#35452D] text-[#F7F5EC] shadow-xs dark:bg-[#A8B69A] dark:text-[#252A23]"
                : "border border-[#E9E4D5] bg-white text-[#252A23] hover:bg-[#E9E4D5]/60 dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Photo Grid */}
      {visiblePhotos.length === 0 ? (
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#35452D] dark:text-[#A8B69A]" />
          <h3 className="mt-3 text-lg font-bold">Everything looks clean in this category!</h3>
          <p className="mt-1 text-sm text-[#252A23]/65 dark:text-[#E9E4D5]/70">
            Switch tabs above to inspect your other photos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePhotos.map((photo) => (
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

      <PageFooterNav
        onBack={onBack}
        backLabel="Back"
        onContinue={onOpenCleanupConfirm}
        continueLabel={`Continue to Clean (${selectedIds.length} Selected)`}
        continueDisabled={selectedIds.length === 0}
      />
    </div>
  );
}
