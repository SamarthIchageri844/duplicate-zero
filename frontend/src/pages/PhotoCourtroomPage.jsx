import React, { useEffect, useMemo, useState } from "react";
import { Scale, Trophy, CheckCircle2, Upload, ArrowLeft, ArrowRight } from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import { getImageUrl } from "../api";
import { getPlainQualityLabel } from "../components/PhotoCard";

export default function PhotoCourtroomPage({
  session,
  initialPhotoId,
  selectedIds,
  onKeepPhoto,
  onSelectForDeletion,
  onGoToUpload,
  onContinueToCleanup,
  onBack,
}) {
  const pairs = useMemo(() => {
    if (!session) return [];
    const list = [];

    (session.exact_groups || []).forEach((g, idx) => {
      if (g.items.length >= 2) {
        list.push({
          id: g.group_id,
          label: `Exact Copy Pair #${idx + 1}`,
          photoA: g.items[0],
          photoB: g.items[1],
        });
      }
    });

    (session.near_groups || []).forEach((g, idx) => {
      if (g.items.length >= 2) {
        list.push({
          id: g.group_id,
          label: `Similar Photo Pair #${idx + 1}`,
          photoA: g.items[0],
          photoB: g.items[1],
        });
      }
    });

    if (list.length === 0 && session.photos?.length >= 2) {
      list.push({
        id: "manual-pair",
        label: "Compare Top Two Photos",
        photoA: session.photos[0],
        photoB: session.photos[1],
      });
    }

    return list;
  }, [session]);

  const [pairIndex, setPairIndex] = useState(0);
  const [verdictMessage, setVerdictMessage] = useState("");

  useEffect(() => {
    if (!initialPhotoId || pairs.length === 0) return;
    const foundIdx = pairs.findIndex(
      (p) =>
        (p.photoA.photo_id || p.photoA.id) === initialPhotoId ||
        (p.photoB.photo_id || p.photoB.id) === initialPhotoId
    );
    if (foundIdx >= 0) {
      setPairIndex(foundIdx);
    }
  }, [initialPhotoId, pairs]);

  if (!session) {
    return (
      <div className="mx-auto max-w-4xl animate-fade-slide">
        <PageHeader
          title="Photo Courtroom"
          subtitle="Put two photos side by side and easily decide which one wins."
          onBack={onBack}
          backLabel="Back to Home"
        />
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <Scale className="mx-auto h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h2 className="mt-4 text-xl font-extrabold">No photos to compare yet</h2>
          <p className="mt-1.5 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Upload and scan at least two photos first to compare them in the Photo Courtroom.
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

  const currentPair = pairs[pairIndex] || pairs[0];
  if (!currentPair) {
    return (
      <div className="mx-auto max-w-4xl animate-fade-slide">
        <PageHeader
          title="Photo Courtroom"
          subtitle="Upload at least 2 photos to compare them side by side."
          onBack={onBack}
          backLabel="Back"
        />
      </div>
    );
  }

  const idA = currentPair.photoA.photo_id || currentPair.photoA.id;
  const idB = currentPair.photoB.photo_id || currentPair.photoB.id;

  const fullA = session.photos.find((p) => p.id === idA) || currentPair.photoA;
  const fullB = session.photos.find((p) => p.id === idB) || currentPair.photoB;

  const isADeleted = selectedIds.includes(idA);
  const isBDeleted = selectedIds.includes(idB);

  const handlePhotoAWins = () => {
    onKeepPhoto(idA);
    onSelectForDeletion(idB, fullB.is_protected_keep);
    setVerdictMessage(`Photo A ("${fullA.filename}") wins! Photo B is marked for cleanup.`);
  };

  const handlePhotoBWins = () => {
    onKeepPhoto(idB);
    onSelectForDeletion(idA, fullA.is_protected_keep);
    setVerdictMessage(`Photo B ("${fullB.filename}") wins! Photo A is marked for cleanup.`);
  };

  const handleKeepBoth = () => {
    onKeepPhoto(idA);
    onKeepPhoto(idB);
    setVerdictMessage("Both Photo A and Photo B are marked to KEEP safely.");
  };

  const simpleComparisonSummary =
    fullA.sharpness_score > fullB.sharpness_score
      ? `Photo A looks sharper (${fullA.sharpness_score} vs ${fullB.sharpness_score}).`
      : fullB.sharpness_score > fullA.sharpness_score
      ? `Photo B looks sharper (${fullB.sharpness_score} vs ${fullA.sharpness_score}).`
      : "Both photos have identical clarity and quality.";

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Photo Courtroom"
        subtitle="Compare two photos side by side and choose which one to keep."
        onBack={onBack}
        backLabel="Back"
      />

      {/* Top Primary Button + Pair Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E9E4D5] bg-white p-5 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <button
          type="button"
          onClick={() => {
            setVerdictMessage("");
            setPairIndex((prev) => (prev + 1) % pairs.length);
          }}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-6 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          <Scale className="h-5 w-5" />
          COMPARE MY PHOTOS
        </button>

        {pairs.length > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setVerdictMessage("");
                setPairIndex((prev) => (prev - 1 + pairs.length) % pairs.length);
              }}
              className="rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] p-2.5 text-[#252A23] hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-extrabold">
              Pair {pairIndex + 1} of {pairs.length} ({currentPair.label})
            </span>
            <button
              type="button"
              onClick={() => {
                setVerdictMessage("");
                setPairIndex((prev) => (prev + 1) % pairs.length);
              }}
              className="rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] p-2.5 text-[#252A23] hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Side-by-Side Photo A vs Photo B */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {[
          { label: "PHOTO A", photo: fullA, isDeleted: isADeleted },
          { label: "PHOTO B", photo: fullB, isDeleted: isBDeleted },
        ].map(({ label, photo, isDeleted }) => (
          <div
            key={label}
            className={`overflow-hidden rounded-3xl border-2 bg-white shadow-sm dark:bg-[#252A23] ${
              !isDeleted
                ? "border-[#35452D] dark:border-[#A8B69A]"
                : "border-rose-500 opacity-85"
            }`}
          >
            <div className="flex items-center justify-between bg-[#35452D] px-5 py-3 text-xs font-extrabold text-[#F7F5EC] dark:bg-[#2E3B27]">
              <span>{label}</span>
              <span>{isDeleted ? "Selected to Delete" : "Keeping"}</span>
            </div>

            <div className="aspect-[4/3] w-full bg-[#1C201A]">
              <img
                src={getImageUrl(photo.url)}
                alt={photo.filename}
                className="h-full w-full object-contain"
              />
            </div>

            <div className="space-y-2 p-5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="truncate text-base font-extrabold">{photo.filename}</h3>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                    photo.source_type === "phone_iphone"
                      ? "bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200"
                      : photo.source_type === "phone_android"
                      ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
                      : "bg-[#E9E4D5] text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]"
                  }`}
                >
                  {photo.source_type === "phone_iphone"
                    ? "iPhone"
                    : photo.source_type === "phone_android"
                    ? "Android"
                    : "Laptop"}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#252A23]/65 dark:text-[#A8B69A]">File Size</span>
                <span className="font-bold">{photo.size_formatted}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Photo Size</span>
                <span className="font-bold">
                  {photo.width} × {photo.height} px
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#252A23]/65 dark:text-[#A8B69A]">Quality Status</span>
                <span className="font-bold">{getPlainQualityLabel(photo.blur_category)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Simple Comparison Result & 3 Large Decision Buttons */}
      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 text-center shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <p className="text-sm font-bold text-[#35452D] dark:text-[#A8B69A]">
          Simple Comparison Result: {simpleComparisonSummary}
        </p>

        {verdictMessage && (
          <div className="mx-auto mt-3 inline-flex items-center gap-2 rounded-2xl bg-[#E9E4D5] px-4 py-2 text-xs font-extrabold text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
            <CheckCircle2 className="h-4 w-4" />
            {verdictMessage}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={handlePhotoAWins}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#35452D] px-5 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-sm transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Trophy className="h-5 w-5" />
            PHOTO A WINS
          </button>

          <button
            type="button"
            onClick={handleKeepBoth}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#35452D] bg-[#F7F5EC] px-5 py-4 text-sm font-extrabold text-[#35452D] transition hover:bg-[#E9E4D5] dark:border-[#A8B69A] dark:bg-[#1E231C] dark:text-[#A8B69A]"
          >
            <CheckCircle2 className="h-5 w-5" />
            KEEP BOTH
          </button>

          <button
            type="button"
            onClick={handlePhotoBWins}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#35452D] px-5 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-sm transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <Trophy className="h-5 w-5" />
            PHOTO B WINS
          </button>
        </div>
      </div>

      <PageFooterNav
        onBack={onBack}
        backLabel="Back"
        onContinue={onContinueToCleanup}
        continueLabel={`Continue to Clean (${selectedIds.length} Selected)`}
        continueDisabled={selectedIds.length === 0}
      />
    </div>
  );
}
