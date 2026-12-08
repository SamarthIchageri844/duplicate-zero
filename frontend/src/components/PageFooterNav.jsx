import React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

export default function PageFooterNav({
  onBack,
  backLabel = "Back",
  onContinue,
  continueLabel = "Continue",
  continueDisabled = false,
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E9E4D5] pt-6 dark:border-[#343B31]">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-white px-6 py-3.5 text-sm font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5]/70 dark:border-[#3A4336] dark:bg-[#252A23] dark:text-[#F7F5EC]"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </button>
      ) : (
        <div />
      )}

      {onContinue && (
        <button
          type="button"
          disabled={continueDisabled}
          onClick={onContinue}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-7 py-3.5 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#A8B69A] dark:text-[#252A23]"
        >
          {continueLabel}
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
