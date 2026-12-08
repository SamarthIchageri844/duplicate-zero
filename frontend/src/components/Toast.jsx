import React from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

export default function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  const styles = {
    success:
      "bg-[#35452D] text-[#F7F5EC] border-[#A8B69A]/40 dark:bg-[#2F3E27] dark:border-[#A8B69A]/50",
    error:
      "bg-red-900 text-[#F7F5EC] border-red-400/40 dark:bg-red-950 dark:border-red-500/40",
    info: "bg-[#252A23] text-[#F7F5EC] border-[#A8B69A]/30",
  };

  const Icon =
    toast.type === "success"
      ? CheckCircle2
      : toast.type === "error"
      ? AlertTriangle
      : Info;

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-md animate-fade-slide">
      <div
        className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-xl ${
          styles[toast.type || "info"]
        }`}
      >
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#A8B69A]" />
        <div className="flex-1 text-sm">
          {toast.title && <p className="font-semibold">{toast.title}</p>}
          <p className="opacity-90">{toast.message}</p>
        </div>
        <button
          onClick={onDismiss}
          aria-label="Close notification"
          className="rounded-lg p-1 opacity-70 transition hover:bg-white/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
