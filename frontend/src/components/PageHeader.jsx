import React from "react";
import { ArrowLeft } from "lucide-react";

export default function PageHeader({ title, subtitle, onBack, backLabel = "Back" }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 rounded-xl bg-[#E9E4D5]/70 px-3 py-1.5 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5] dark:bg-[#2F362C] dark:text-[#A8B69A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </button>
        )}
        <h1 className="font-serif text-3xl tracking-tight text-[#252A23] dark:text-[#F7F5EC] sm:text-4xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-[#252A23]/75 dark:text-[#E9E4D5]/75">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
