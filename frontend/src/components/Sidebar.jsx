import React from "react";
import {
  LayoutDashboard,
  ScanLine,
  CopyCheck,
  Images,
  Sparkles,
  Columns2,
  HardDrive,
  History,
  Info,
  Sun,
  Moon,
  ShieldCheck,
  X,
} from "lucide-react";
import logoUrl from "../assets/logo.svg";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "scan", label: "Scan Photos", icon: ScanLine },
  { id: "duplicates", label: "Duplicate Photos", icon: CopyCheck, badgeKey: "exact" },
  { id: "near", label: "Near Duplicates", icon: Images, badgeKey: "near" },
  { id: "blurry", label: "Blurry Photos", icon: Sparkles, badgeKey: "blurry" },
  { id: "compare", label: "Compare Photos", icon: Columns2 },
  { id: "optimizer", label: "Storage Optimizer", icon: HardDrive, badgeKey: "selected" },
  { id: "history", label: "Scan History", icon: History, badgeKey: "history" },
  { id: "about", label: "About Project", icon: Info },
];

export default function Sidebar({
  activePage,
  onNavigate,
  darkMode,
  onToggleDarkMode,
  badges = {},
  mobileOpen,
  onCloseMobile,
}) {
  const getBadge = (key) => {
    const val = badges[key];
    return typeof val === "number" && val > 0 ? val : null;
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#252A23]/50 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#E9E4D5] bg-[#FAF8F1] transition-transform duration-300 dark:border-[#343B31] dark:bg-[#222720] lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-[#E9E4D5] px-6 py-5 dark:border-[#343B31]">
          <div className="flex items-center gap-3">
            <img src={logoUrl} alt="DuplicateZero Logo" className="h-10 w-10 rounded-xl shadow-xs" />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-[#252A23] dark:text-[#F7F5EC]">
                DuplicateZero
              </h1>
              <p className="text-[11px] font-medium text-[#35452D] dark:text-[#A8B69A]">
                Smart Photo Cleaner
              </p>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[#252A23]/70 hover:bg-[#E9E4D5] dark:text-[#F7F5EC]/70 dark:hover:bg-[#31382E] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-5">
          <p className="mb-2.5 px-3 text-[11px] font-bold tracking-widest text-[#252A23]/50 uppercase dark:text-[#A8B69A]/70">
            Workspace
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            const badge = item.badgeKey ? getBadge(item.badgeKey) : null;

            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? "bg-[#35452D] text-[#F7F5EC] shadow-sm dark:bg-[#A8B69A] dark:text-[#252A23]"
                    : "text-[#252A23]/80 hover:bg-[#E9E4D5]/75 hover:text-[#252A23] dark:text-[#E9E4D5]/80 dark:hover:bg-[#31382E] dark:hover:text-[#F7F5EC]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 transition-transform group-hover:scale-105 ${
                      isActive
                        ? "text-[#A8B69A] dark:text-[#252A23]"
                        : "text-[#35452D] dark:text-[#A8B69A]"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {badge !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isActive
                        ? "bg-[#F7F5EC]/20 text-[#F7F5EC] dark:bg-[#252A23]/20 dark:text-[#252A23]"
                        : "bg-[#E9E4D5] text-[#35452D] dark:bg-[#35452D] dark:text-[#F7F5EC]"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Privacy Pill & Theme Switch */}
        <div className="space-y-3 border-t border-[#E9E4D5] p-4 dark:border-[#343B31]">
          <div className="rounded-2xl bg-[#E9E4D5]/70 p-3.5 dark:bg-[#2C3329]">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#35452D] dark:text-[#A8B69A]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>100% Local Processing</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#252A23]/75 dark:text-[#E9E4D5]/70">
              Photos never leave your machine. Originals are never auto-deleted.
            </p>
          </div>

          <button
            onClick={onToggleDarkMode}
            className="flex w-full items-center justify-between rounded-xl border border-[#E9E4D5] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#252A23] transition hover:bg-[#E9E4D5]/50 dark:border-[#384035] dark:bg-[#2B3228] dark:text-[#F7F5EC] dark:hover:bg-[#343C30]"
          >
            <span className="flex items-center gap-2.5">
              {darkMode ? (
                <Sun className="h-4 w-4 text-[#A8B69A]" />
              ) : (
                <Moon className="h-4 w-4 text-[#35452D]" />
              )}
              <span>{darkMode ? "Light Studio Mode" : "Dark Studio Mode"}</span>
            </span>
            <span className="rounded-md bg-[#E9E4D5] px-2 py-0.5 text-[10px] uppercase dark:bg-[#35452D]">
              {darkMode ? "Dark" : "Light"}
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
