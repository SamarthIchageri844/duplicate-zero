import React from "react";
import { Search, ArrowUpDown, CheckSquare, Square } from "lucide-react";

export default function FilterToolbar({
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  filterType,
  onFilterTypeChange,
  filterOptions = [],
  onSelectAll,
  onDeselectAll,
  selectAllLabel = "Select All Review",
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#E9E4D5] bg-white p-4 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] md:flex-row md:items-center md:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-3">
        {/* Search Input */}
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#252A23]/45 dark:text-[#A8B69A]/70" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search photos by filename..."
            className="w-full rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] py-2 pr-3 pl-10 text-sm text-[#252A23] placeholder-[#252A23]/45 focus:border-[#35452D] focus:outline-none dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC] dark:placeholder-[#A8B69A]/50"
          />
        </div>

        {/* Optional Type Filter */}
        {filterOptions.length > 0 && onFilterTypeChange && (
          <select
            value={filterType}
            onChange={(e) => onFilterTypeChange(e.target.value)}
            className="rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3 py-2 text-sm font-medium text-[#252A23] focus:border-[#35452D] focus:outline-none dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
          >
            {filterOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {/* Sort Selector */}
        {onSortChange && (
          <div className="flex items-center gap-2 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3 py-2 dark:border-[#3A4336] dark:bg-[#1E231C]">
            <ArrowUpDown className="h-4 w-4 text-[#35452D] dark:text-[#A8B69A]" />
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="bg-transparent text-sm font-medium text-[#252A23] focus:outline-none dark:text-[#F7F5EC]"
            >
              <option value="size_desc">File Size (Largest First)</option>
              <option value="size_asc">File Size (Smallest First)</option>
              <option value="sharpness_desc">Sharpness (Sharpest First)</option>
              <option value="sharpness_asc">Sharpness (Blurriest First)</option>
              <option value="name_asc">Filename (A–Z)</option>
            </select>
          </div>
        )}
      </div>

      {/* Bulk Selection Controls */}
      {(onSelectAll || onDeselectAll) && (
        <div className="flex items-center gap-2">
          {onSelectAll && (
            <button
              type="button"
              onClick={onSelectAll}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#35452D] px-3.5 py-2 text-xs font-semibold text-[#F7F5EC] transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {selectAllLabel}
            </button>
          )}
          {onDeselectAll && (
            <button
              type="button"
              onClick={onDeselectAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-3.5 py-2 text-xs font-semibold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            >
              <Square className="h-3.5 w-3.5" />
              Deselect All
            </button>
          )}
        </div>
      )}
    </div>
  );
}
