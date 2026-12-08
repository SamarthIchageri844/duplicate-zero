import React, { useState } from "react";
import { PieChart, CheckSquare, Upload, HardDrive } from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import { StorageDonutChart, BlurDistributionBars } from "../components/Charts";

export default function StorageAutopsyPage({
  session,
  onGoToUpload,
  onGoToSelection,
  onBack,
}) {
  const [checked, setChecked] = useState(Boolean(session));

  if (!session) {
    return (
      <div className="mx-auto max-w-4xl animate-fade-slide">
        <PageHeader
          title="Storage Autopsy"
          subtitle="See exactly where your photo storage is going in simple charts."
          onBack={onBack}
          backLabel="Back to Home"
        />
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-12 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <HardDrive className="mx-auto h-12 w-12 text-[#35452D] dark:text-[#A8B69A]" />
          <h2 className="mt-4 text-xl font-extrabold">No photos scanned yet</h2>
          <p className="mt-1.5 text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Upload and scan your photos first to inspect your storage breakdown.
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

  const { stats, charts } = session;

  // Map backend labels into warm, plain-English chart labels
  const friendlyBreakdown = (charts.storage_breakdown || []).map((item) => {
    const labelMap = {
      "Essential / Keep": "Good Photos to Keep",
      "Exact Duplicates": "Exact Copies",
      "Near Duplicates": "Similar Photos",
      "Blurry Only": "Blurry Photos",
    };
    return { ...item, name: labelMap[item.name] || item.name };
  });

  const friendlyBlur = (charts.blur_distribution || []).map((item) => {
    const labelMap = {
      Clear: "Sharp & Clear",
      "Slightly Blurry": "Slightly Soft",
      "Very Blurry": "Too Blurry",
    };
    return { ...item, name: labelMap[item.name] || item.name };
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Storage Autopsy"
        subtitle="Understand where your photo storage is being used and how much space you can save."
        onBack={onBack}
        backLabel="Back"
      />

      {/* One Clear Primary Button */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
        <div>
          <h2 className="text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
            Your Photo Storage Breakdown
          </h2>
          <p className="text-sm text-[#252A23]/70 dark:text-[#E9E4D5]/75">
            Total scanned: <strong>{stats.total_storage_formatted}</strong> • Can save:{" "}
            <strong className="text-[#35452D] dark:text-[#A8B69A]">
              {stats.potential_savings_formatted}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setChecked(true)}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-6 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          <PieChart className="h-5 w-5" />
          CHECK MY STORAGE
        </button>
      </div>

      {checked && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
              <h3 className="text-base font-extrabold">Where Storage Is Used</h3>
              <p className="mb-5 text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
                Hover any slice to see how much space each photo group takes up.
              </p>
              <StorageDonutChart
                breakdown={friendlyBreakdown}
                totalFormatted={stats.total_storage_formatted}
              />
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
              <div>
                <h3 className="text-base font-extrabold">Photo Clarity Report</h3>
                <p className="mb-5 text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
                  Shows how many of your photos are crisp vs soft or blurry.
                </p>
                <BlurDistributionBars
                  blurDistribution={friendlyBlur}
                  totalPhotos={stats.total_photos}
                />
              </div>

              <div className="mt-6 rounded-2xl bg-[#F7F5EC] p-4 text-xs leading-relaxed text-[#252A23]/80 dark:bg-[#1E231C] dark:text-[#E9E4D5]/80">
                <strong>Simple Explanation:</strong> Out of {stats.total_photos} photo(s),{" "}
                <strong>{stats.exact_duplicates_found}</strong> are exact copies,{" "}
                <strong>{stats.near_duplicates_found}</strong> are extra similar shots, and{" "}
                <strong>{stats.blurry_photos}</strong> appear blurry. Cleaning those frees{" "}
                <strong>{stats.potential_savings_formatted}</strong> ({stats.potential_savings_percent}%).
              </div>
            </div>
          </div>

          <PageFooterNav
            onBack={onBack}
            backLabel="Back"
            onContinue={onGoToSelection}
            continueLabel="Continue to Smart Selection"
          />
        </>
      )}
    </div>
  );
}
