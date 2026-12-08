import React from "react";
import {
  Home,
  Upload,
  ScanLine,
  Images,
  Trash2,
  Sun,
  Moon,
} from "lucide-react";
import logoUrl from "../assets/logo.svg";

const STEPS = [
  { id: "home", label: "Home", icon: Home },
  { id: "upload", label: "Upload", icon: Upload, badgeKey: "queued" },
  { id: "scan", label: "Scan", icon: ScanLine },
  { id: "results", label: "Results", icon: Images, badgeKey: "issues" },
  { id: "cleanup", label: "Cleanup", icon: Trash2, badgeKey: "selected" },
];

export default function SimpleNav({
  activePage,
  onNavigate,
  badges = {},
  darkMode,
  onToggleDarkMode,
  backendOnline,
  onRecheckBackend,
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#E9E4D5] bg-[#F7F5EC]/95 backdrop-blur-md dark:border-[#343B31] dark:bg-[#1E231C]/95">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="flex items-center gap-3 text-left"
        >
          <img
            src={logoUrl}
            alt="DuplicateZero Logo"
            className="h-10 w-10 rounded-xl shadow-xs"
          />
          <div>
            <span className="block text-lg font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
              DuplicateZero
            </span>
            <span className="block text-[11px] font-semibold text-[#35452D] dark:text-[#A8B69A]">
              Smart Photo Cleaner
            </span>
          </div>
        </button>

        {/* Simple 5-Button Navigation */}
        <nav
          aria-label="Main navigation"
          className="order-3 flex w-full items-center justify-between gap-1.5 overflow-x-auto rounded-2xl bg-[#E9E4D5]/75 p-1.5 dark:bg-[#2A3027] md:order-2 md:w-auto md:justify-center"
        >
          {STEPS.map((step) => {
            const Icon = step.icon;
            const isActive = activePage === step.id;
            const count = step.badgeKey ? badges[step.badgeKey] : 0;

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onNavigate(step.id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap transition sm:px-4 sm:text-sm ${
                  isActive
                    ? "bg-[#35452D] text-[#F7F5EC] shadow-sm dark:bg-[#A8B69A] dark:text-[#252A23]"
                    : "text-[#252A23]/80 hover:bg-white/70 hover:text-[#252A23] dark:text-[#E9E4D5]/80 dark:hover:bg-[#353D31]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{step.label}</span>
                {count > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                      isActive
                        ? "bg-[#F7F5EC]/20 text-[#F7F5EC] dark:bg-[#252A23]/20 dark:text-[#252A23]"
                        : "bg-[#35452D] text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Status & Theme Toggle */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          <button
            type="button"
            onClick={onRecheckBackend}
            title="Check Python scanning server status"
            className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold sm:inline-flex ${
              backendOnline === true
                ? "border-[#E9E4D5] bg-white text-[#35452D] dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#A8B69A]"
                : backendOnline === false
                ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                : "border-[#E9E4D5] bg-white text-[#252A23]/60 dark:border-[#343B31] dark:bg-[#252A23]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                backendOnline === true
                  ? "bg-emerald-600"
                  : backendOnline === false
                  ? "bg-rose-600"
                  : "bg-amber-500"
              }`}
            />
            {backendOnline === true
              ? "Ready"
              : backendOnline === false
              ? "Server Offline"
              : "Checking..."}
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label="Toggle light or dark theme"
            className="rounded-xl border border-[#E9E4D5] bg-white p-2.5 text-[#35452D] transition hover:bg-[#E9E4D5]/60 dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#A8B69A]"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
