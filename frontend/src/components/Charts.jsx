import React, { useState } from "react";

const DONUT_COLORS = ["#35452D", "#D97706", "#7C9070", "#B91C1C"];

export function StorageDonutChart({ breakdown = [], totalFormatted = "0 B" }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const totalBytes = breakdown.reduce((sum, item) => sum + (item.bytes || 0), 0);

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
      <div className="relative flex h-48 w-48 shrink-0 items-center justify-center">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth="22"
            className="text-[#E9E4D5] dark:text-[#333A30]"
          />
          {totalBytes > 0 &&
            breakdown.map((item, idx) => {
              const fraction = item.bytes / totalBytes;
              const dashLength = fraction * circumference;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += dashLength;
              if (item.bytes <= 0) return null;

              return (
                <circle
                  key={item.name}
                  cx="90"
                  cy="90"
                  r={radius}
                  fill="transparent"
                  stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
                  strokeWidth={hoveredIdx === idx ? 26 : 22}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  className="cursor-pointer transition-all duration-200"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-semibold text-[#252A23]/60 uppercase dark:text-[#A8B69A]">
            {hoveredIdx !== null ? breakdown[hoveredIdx]?.name : "Total Space"}
          </span>
          <span className="mt-0.5 text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
            {hoveredIdx !== null
              ? breakdown[hoveredIdx]?.formatted
              : totalFormatted}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5">
        {breakdown.map((item, idx) => {
          const pct =
            totalBytes > 0 ? Math.round((item.bytes / totalBytes) * 100) : 0;
          return (
            <div
              key={item.name}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between rounded-xl px-3 py-2 transition ${
                hoveredIdx === idx
                  ? "bg-[#E9E4D5]/70 dark:bg-[#31382E]"
                  : "bg-[#F7F5EC]/70 dark:bg-[#1E231C]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{
                    backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length],
                  }}
                />
                <span className="text-xs font-semibold text-[#252A23] dark:text-[#F7F5EC]">
                  {item.name}
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-[#252A23] dark:text-[#F7F5EC]">
                  {item.formatted}
                </span>
                <span className="ml-2 text-[11px] text-[#252A23]/60 dark:text-[#A8B69A]">
                  ({pct}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BlurDistributionBars({ blurDistribution = [], totalPhotos = 0 }) {
  const barColors = {
    Clear: "bg-[#35452D] dark:bg-[#A8B69A]",
    "Slightly Blurry": "bg-amber-600 dark:bg-amber-400",
    "Very Blurry": "bg-rose-700 dark:bg-rose-400",
  };

  return (
    <div className="space-y-4">
      {blurDistribution.map((item) => {
        const pct =
          totalPhotos > 0 ? Math.round((item.count / totalPhotos) * 100) : 0;
        return (
          <div key={item.name}>
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
              <span className="text-[#252A23] dark:text-[#F7F5EC]">
                {item.name}
              </span>
              <span className="text-[#252A23]/70 dark:text-[#A8B69A]">
                {item.count} photos ({pct}%)
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#E9E4D5] dark:bg-[#333A30]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  barColors[item.name] || "bg-[#35452D]"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function FormatBreakdownPills({ formatDistribution = [] }) {
  if (!formatDistribution.length) {
    return (
      <p className="text-xs text-[#252A23]/60 dark:text-[#A8B69A]">
        No image formats analyzed yet.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {formatDistribution.map((fmt) => (
        <div
          key={fmt.name}
          className="rounded-xl border border-[#E9E4D5] bg-[#F7F5EC]/80 p-3 dark:border-[#343B31] dark:bg-[#1E231C]"
        >
          <p className="text-[11px] font-bold tracking-wider text-[#35452D] uppercase dark:text-[#A8B69A]">
            {fmt.name}
          </p>
          <p className="mt-1 text-lg font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
            {fmt.count}
          </p>
          <p className="text-[11px] text-[#252A23]/60 dark:text-[#E9E4D5]/70">
            {fmt.size_formatted}
          </p>
        </div>
      ))}
    </div>
  );
}
