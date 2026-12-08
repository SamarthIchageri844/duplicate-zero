import React from "react";
import {
  ShieldCheck,
  Cpu,
  Hash,
  Eye,
  Sparkles,
  Lock,
  Layers,
} from "lucide-react";

const ALGORITHMS = [
  {
    icon: Hash,
    title: "SHA-256 Exact Duplicate Detection",
    description:
      "Generates a 256-bit cryptographic digest of every file's binary bytes to catch 100% identical copies regardless of filename.",
  },
  {
    icon: Layers,
    title: "Perceptual Hashing (pHash) & dHash",
    description:
      "Analyzes DCT low-frequency structure (pHash) and horizontal brightness gradients (dHash) to recognize resized, compressed, and burst shots.",
  },
  {
    icon: Eye,
    title: "Hamming Distance Similarity",
    description:
      "Measures bit-level differences between 64-bit visual hashes to cluster near-identical photographs into smart comparison groups.",
  },
  {
    icon: Sparkles,
    title: "OpenCV Laplacian Variance Blur Detection",
    description:
      "Applies a second-derivative Laplacian edge operator and computes variance to rank sharpness and classify Clear, Slightly Blurry, and Very Blurry shots.",
  },
];

export default function AboutProjectPage({ onNavigate }) {
  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="rounded-3xl border border-[#E9E4D5] bg-gradient-to-br from-[#35452D] to-[#252A23] p-8 text-[#F7F5EC] shadow-md">
        <span className="inline-block rounded-full bg-[#A8B69A]/20 px-3 py-1 text-xs font-bold tracking-wider text-[#A8B69A] uppercase">
          About DuplicateZero
        </span>
        <h2 className="mt-3 font-serif text-4xl tracking-tight">
          DuplicateZero – Smart Photo Cleaner &amp; Storage Optimizer
        </h2>
        <p className="mt-2 text-base font-medium text-[#A8B69A]">
          Find Duplicates. Remove Clutter. Reclaim Your Space.
        </p>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#E9E4D5]/90">
          DuplicateZero combines cryptographic hashing, perceptual computer vision, and focus
          analysis to help users eliminate wasted storage without accidentally deleting cherished
          original photographs.
        </p>
      </div>

      {/* Algorithms Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {ALGORITHMS.map((algo) => {
          const Icon = algo.icon;
          return (
            <div
              key={algo.title}
              className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E9E4D5] text-[#35452D] dark:bg-[#35452D] dark:text-[#A8B69A]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                {algo.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#252A23]/75 dark:text-[#E9E4D5]/75">
                {algo.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* Safety & Tech Stack */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <div className="flex items-center gap-2.5 text-[#35452D] dark:text-[#A8B69A]">
            <ShieldCheck className="h-5 w-5" />
            <h3 className="text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Safety &amp; Privacy Guarantees
            </h3>
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-[#252A23]/80 dark:text-[#E9E4D5]/80">
            <li className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#35452D] dark:text-[#A8B69A]" />
              <span>100% local processing — photos are never sent to external cloud APIs.</span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#35452D] dark:text-[#A8B69A]" />
              <span>Recommended KEEP originals are protected from bulk auto-selection.</span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#35452D] dark:text-[#A8B69A]" />
              <span>Deletion always requires explicit user confirmation and visual preview.</span>
            </li>
          </ul>
        </div>

        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
          <div className="flex items-center gap-2.5 text-[#35452D] dark:text-[#A8B69A]">
            <Cpu className="h-5 w-5" />
            <h3 className="text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
              Technology Stack
            </h3>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-[#F7F5EC] p-3.5 dark:bg-[#1E231C]">
              <p className="font-bold text-[#35452D] dark:text-[#A8B69A]">Frontend</p>
              <p className="mt-1 text-[#252A23]/80 dark:text-[#E9E4D5]/80">
                React.js, Vite, Tailwind CSS, Lucide React
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F5EC] p-3.5 dark:bg-[#1E231C]">
              <p className="font-bold text-[#35452D] dark:text-[#A8B69A]">Backend</p>
              <p className="mt-1 text-[#252A23]/80 dark:text-[#E9E4D5]/80">
                Python, FastAPI, Uvicorn, OpenCV, Pillow, ImageHash, NumPy
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate("scan")}
            className="mt-5 rounded-xl bg-[#35452D] px-5 py-2.5 text-xs font-bold text-[#F7F5EC] transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
          >
            Start Scanning Photos
          </button>
        </div>
      </div>
    </div>
  );
}
