import React, { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Info } from "lucide-react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import { getSchedule, saveSchedule } from "../api";

const OPTIONS = [
  {
    id: "daily",
    title: "Daily",
    desc: "Checks for new clutter once every 24 hours.",
  },
  {
    id: "weekly",
    title: "Weekly",
    desc: "Checks your collection once every 7 days.",
  },
  {
    id: "monthly",
    title: "Monthly",
    desc: "Runs a gentle monthly cleanup reminder scan.",
  },
  {
    id: "disabled",
    title: "Disable Schedule",
    desc: "Only scan when I click Start Smart Scan.",
  },
];

export default function ScanSchedulerPage({ onBack, onContinueToScan, onNotify }) {
  const [selectedFreq, setSelectedFreq] = useState(
    () => localStorage.getItem("dz_schedule_freq") || "disabled"
  );
  const [nextRun, setNextRun] = useState(
    () => localStorage.getItem("dz_schedule_next") || null
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSchedule()
      .then((data) => {
        if (data?.frequency) {
          setSelectedFreq(data.frequency);
          setNextRun(data.next_run || null);
        }
      })
      .catch(() => {
        // Use localStorage fallback if server is temporarily offline
      });
  }, []);

  const handleScheduleMyScan = async () => {
    setSaving(true);
    try {
      const data = await saveSchedule(selectedFreq);
      setSelectedFreq(data.frequency);
      setNextRun(data.next_run || null);
      localStorage.setItem("dz_schedule_freq", data.frequency);
      if (data.next_run) {
        localStorage.setItem("dz_schedule_next", data.next_run);
      } else {
        localStorage.removeItem("dz_schedule_next");
      }
      onNotify?.({
        type: "success",
        title: "Schedule Updated",
        message:
          data.frequency === "disabled"
            ? "Automatic scheduled scanning has been turned off."
            : `Scheduled scan set to ${data.frequency.toUpperCase()}.`,
      });
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Could Not Save Schedule",
        message: err.message,
      });
    } finally {
      setSaving(false);
    }
  };

  const formattedNextRun = nextRun
    ? new Date(nextRun).toLocaleString()
    : "No automatic scan scheduled";

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Scan Scheduler"
        subtitle="Choose how often you would like DuplicateZero to remind or run automatic photo scans."
        onBack={onBack}
        backLabel="Back"
      />

      <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23] sm:p-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {OPTIONS.map((opt) => {
            const isSelected = selectedFreq === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedFreq(opt.id)}
                className={`flex flex-col items-start rounded-2xl border-2 p-5 text-left transition ${
                  isSelected
                    ? "border-[#35452D] bg-[#35452D] text-[#F7F5EC] shadow-md dark:border-[#A8B69A] dark:bg-[#A8B69A] dark:text-[#252A23]"
                    : "border-[#E9E4D5] bg-[#F7F5EC] text-[#252A23] hover:border-[#A8B69A] dark:border-[#343B31] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-base font-extrabold">{opt.title}</span>
                  {isSelected && <CheckCircle2 className="h-5 w-5" />}
                </div>
                <p className="mt-1.5 text-xs opacity-85">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Next Scheduled Scan Display */}
        <div className="mt-6 flex flex-col justify-between gap-4 rounded-2xl bg-[#E9E4D5]/65 p-5 dark:bg-[#2C3329] sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-7 w-7 text-[#35452D] dark:text-[#A8B69A]" />
            <div>
              <p className="text-xs font-bold tracking-wider text-[#35452D] uppercase dark:text-[#A8B69A]">
                Next Scheduled Scan
              </p>
              <p className="text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                {formattedNextRun}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleScheduleMyScan}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#35452D] px-6 py-4 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] disabled:opacity-50 dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            <CalendarClock className="h-5 w-5" />
            {saving ? "SAVING..." : "SCHEDULE MY SCAN"}
          </button>
        </div>

        {/* Clear Active-Computer Explanation */}
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#A8B69A]/50 bg-[#F7F5EC] p-4 text-xs leading-relaxed text-[#252A23]/80 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#E9E4D5]/80">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#35452D] dark:text-[#A8B69A]" />
          <span>
            <strong>Good to know:</strong> Scheduled scanning may require your computer and the
            DuplicateZero application to remain open and active at the scheduled time.
          </span>
        </div>

        <PageFooterNav
          onBack={onBack}
          backLabel="Back to Home"
          onContinue={onContinueToScan}
          continueLabel="Go to Scan Photos"
        />
      </div>
    </div>
  );
}
