import React from "react";
import {
  Home,
  Upload,
  ScanLine,
  PieChart,
  CheckSquare,
  Award,
  Scale,
  History,
  CalendarClock,
  Images,
  Smartphone,
  Sun,
  Moon,
  Menu,
  X,
  ShieldCheck,
  LayoutDashboard,
  LogOut,
} from "lucide-react";
import logoUrl from "../assets/logo.svg";

export const NAV_ITEMS = [
  { id: "home", label: "Home", icon: Home },
  { id: "scan", label: "Scan Photos", icon: ScanLine, badgeKey: "queued" },
  { id: "phone", label: "Connect My Phone", icon: Smartphone, badgeKey: "phonePhotos" },
  { id: "results", label: "Results", icon: Images, badgeKey: "issues" },
  { id: "autopsy", label: "Storage Autopsy", icon: PieChart },
  { id: "selection", label: "Smart Selection", icon: CheckSquare },
  { id: "ranking", label: "Best Shot Ranking", icon: Award },
  { id: "courtroom", label: "Photo Courtroom", icon: Scale },
  { id: "history", label: "Cleaning History", icon: History, badgeKey: "history" },
  { id: "scheduler", label: "Scan Scheduler", icon: CalendarClock },
];

const JOURNEY_STEPS = [
  { id: "upload", label: "Upload" },
  { id: "scan", label: "Scan" },
  { id: "review", label: "Review" },
  { id: "clean", label: "Clean" },
];

export default function AppNav({
  activePage,
  journeyStep,
  onNavigate,
  badges = {},
  darkMode,
  onToggleDarkMode,
  mobileOpen,
  onOpenMobile,
  onCloseMobile,
  backendOnline,
  onRecheckBackend,
  adminProfile,
  onLogout,
}) {
  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#252A23]/55 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar (Desktop Fixed, Mobile Slide-Over Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#E9E4D5] bg-[#FAF8F1] transition-transform duration-300 dark:border-[#343B31] dark:bg-[#222720] lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#E9E4D5] px-5 py-4 dark:border-[#343B31]">
          <button
            type="button"
            onClick={() => {
              onNavigate("home");
              onCloseMobile();
            }}
            className="flex items-center gap-3 text-left"
          >
            <img src={logoUrl} alt="DuplicateZero" className="h-10 w-10 rounded-xl shadow-xs" />
            <div>
              <span className="block text-lg font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
                DuplicateZero
              </span>
              <span className="block text-[11px] font-semibold text-[#35452D] dark:text-[#A8B69A]">
                Easy Photo Cleaner
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close menu"
            className="rounded-xl p-2 text-[#252A23]/70 hover:bg-[#E9E4D5] dark:text-[#F7F5EC]/70 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 9 Clear Navigation Buttons */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3.5 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            const count = item.badgeKey ? badges[item.badgeKey] : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold transition ${
                  isActive
                    ? "bg-[#35452D] text-[#F7F5EC] shadow-sm dark:bg-[#A8B69A] dark:text-[#252A23]"
                    : "text-[#252A23]/85 hover:bg-[#E9E4D5]/80 dark:text-[#E9E4D5]/85 dark:hover:bg-[#31382E]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? "text-[#A8B69A] dark:text-[#252A23]"
                        : "text-[#35452D] dark:text-[#A8B69A]"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {count > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                      isActive
                        ? "bg-white/20 text-[#F7F5EC] dark:bg-[#252A23]/20 dark:text-[#252A23]"
                        : "bg-[#E9E4D5] text-[#35452D] dark:bg-[#35452D] dark:text-[#F7F5EC]"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Safety & Theme Controls */}
        <div className="space-y-3 border-t border-[#E9E4D5] p-4 dark:border-[#343B31]">
          <div className="rounded-2xl bg-[#E9E4D5]/65 p-3.5 text-xs dark:bg-[#2C3329]">
            <div className="flex items-center gap-2 font-bold text-[#35452D] dark:text-[#A8B69A]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Your Photos Stay Private</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#252A23]/75 dark:text-[#E9E4D5]/75">
              Everything runs safely on your computer. Nothing is ever deleted without asking you first.
            </p>
          </div>

          {adminProfile && onLogout && (
            <button
              type="button"
              onClick={() => {
                onLogout();
                onCloseMobile();
              }}
              className="flex w-full items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <span className="flex items-center gap-2 truncate">
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="truncate">Logout ({adminProfile.username || "admin"})</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex w-full items-center justify-between rounded-2xl border border-[#E9E4D5] bg-white px-4 py-2.5 text-xs font-bold text-[#252A23] transition hover:bg-[#E9E4D5]/50 dark:border-[#384035] dark:bg-[#2B3228] dark:text-[#F7F5EC]"
          >
            <span className="flex items-center gap-2">
              {darkMode ? <Sun className="h-4 w-4 text-[#A8B69A]" /> : <Moon className="h-4 w-4 text-[#35452D]" />}
              <span>{darkMode ? "Light Theme" : "Dark Theme"}</span>
            </span>
            <span className="rounded-lg bg-[#E9E4D5] px-2 py-0.5 text-[10px] uppercase dark:bg-[#35452D]">
              {darkMode ? "Dark" : "Light"}
            </span>
          </button>
        </div>
      </aside>

      {/* Top Sticky Bar with Compact Mobile Menu & Clear 5-Step Flow */}
      <header className="sticky top-0 z-30 border-b border-[#E9E4D5] bg-[#F7F5EC]/95 px-4 py-3 backdrop-blur-md dark:border-[#343B31] dark:bg-[#1A1E18]/95 sm:px-6 lg:pl-[19.5rem]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden">
            <button
              type="button"
              onClick={onOpenMobile}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E9E4D5] bg-white px-3 py-2 text-xs font-extrabold text-[#252A23] shadow-xs dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
            </button>
            <span className="text-sm font-extrabold text-[#35452D] dark:text-[#A8B69A]">
              DuplicateZero
            </span>
          </div>

          {/* Clear Step Progress Guide: UPLOAD -> SCAN -> REVIEW -> CLEAN -> SUCCESS */}
          <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
            {JOURNEY_STEPS.map((step, index) => {
              const currentIdx = JOURNEY_STEPS.findIndex((s) => s.id === journeyStep);
              const isCurrent = step.id === journeyStep;
              const isPast = currentIdx > index;

              return (
                <React.Fragment key={step.id}>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                      isCurrent
                        ? "bg-[#35452D] text-[#F7F5EC] dark:bg-[#A8B69A] dark:text-[#252A23]"
                        : isPast
                        ? "bg-[#A8B69A]/30 text-[#35452D] dark:bg-[#35452D]/60 dark:text-[#A8B69A]"
                        : "bg-[#E9E4D5]/70 text-[#252A23]/55 dark:bg-[#252A23] dark:text-[#E9E4D5]/55"
                    }`}
                  >
                    {step.label}
                  </span>
                  {index < JOURNEY_STEPS.length - 1 && (
                    <span className="text-xs font-bold text-[#A8B69A]">→</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Backend Ready Pill */}
          <button
            type="button"
            onClick={onRecheckBackend}
            title="Check local photo scanner connection"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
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
              ? "Scanner Ready"
              : backendOnline === false
              ? "Server Offline (Start Port 8000)"
              : "Checking..."}
          </button>
        </div>
      </header>
    </>
  );
}
