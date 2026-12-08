import React from "react";

export default function StatCard({
  icon: Icon,
  label,
  value,
  subtext,
  accent = "olive",
  onClick,
}) {
  const accentStyles = {
    olive:
      "bg-[#35452D]/10 text-[#35452D] dark:bg-[#A8B69A]/15 dark:text-[#A8B69A]",
    sage: "bg-[#A8B69A]/25 text-[#35452D] dark:bg-[#A8B69A]/20 dark:text-[#A8B69A]",
    amber:
      "bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
    rose: "bg-rose-500/15 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300",
  };

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      onClick={onClick}
      className={`group flex flex-col justify-between rounded-2xl border border-[#E9E4D5] bg-white p-5 text-left shadow-xs transition-all duration-200 dark:border-[#343B31] dark:bg-[#252A23] ${
        onClick
          ? "cursor-pointer hover:-translate-y-0.5 hover:border-[#A8B69A] hover:shadow-md"
          : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            accentStyles[accent] || accentStyles.olive
          }`}
        >
          <Icon className="h-5 w-5" />
        </div>
        {subtext && (
          <span className="rounded-full bg-[#F7F5EC] px-2.5 py-1 text-[11px] font-semibold text-[#252A23]/70 dark:bg-[#31382E] dark:text-[#E9E4D5]/80">
            {subtext}
          </span>
        )}
      </div>

      <div className="mt-4">
        <p className="text-xs font-semibold tracking-wide text-[#252A23]/60 uppercase dark:text-[#A8B69A]/80">
          {label}
        </p>
        <p className="mt-1 text-2xl font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
          {value}
        </p>
      </div>
    </Wrapper>
  );
}
