import React, { useEffect, useRef, useState } from "react";
import {
  Upload,
  PlusCircle,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Image as ImageIcon,
  CheckSquare,
  Square,
  Loader2,
} from "lucide-react";
import logoUrl from "../assets/logo.svg";
import {
  getPhonePairingStatus,
  uploadPhonePhotosWithProgress,
} from "../api";
import { formatBytes } from "../utils/photoHelpers";

const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];

export default function MobileUploadPage({ token, deviceHint = "android" }) {
  const initialInputRef = useRef(null);
  const moreInputRef = useRef(null);
  const abortRef = useRef(null);

  const [pairingStatus, setPairingStatus] = useState(null);
  const [pairingError, setPairingError] = useState("");
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [stagedItems, setStagedItems] = useState([]);
  const [fileWarnings, setFileWarnings] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(null);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    let active = true;
    getPhonePairingStatus(token, { fromPhone: true })
      .then((data) => {
        if (active) {
          setPairingStatus(data);
          setPairingError("");
        }
      })
      .catch((err) => {
        if (active) {
          setPairingError(
            err.message || "Could not connect to your laptop pairing session."
          );
        }
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      stagedItems.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, [stagedItems]);

  const handleFilesPicked = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    const warnings = [];
    const added = [];

    incoming.forEach((file) => {
      const lower = (file.name || "").toLowerCase();
      const hasAllowedExt =
        ALLOWED_EXTS.some((ext) => lower.endsWith(ext)) ||
        (file.type && file.type.startsWith("image/"));

      if (!hasAllowedExt) {
        warnings.push(
          `Skipped "${file.name}": please choose JPG, JPEG, PNG, WEBP, or HEIC photos.`
        );
        return;
      }
      if (file.size === 0) {
        warnings.push(`Skipped "${file.name}": file is empty.`);
        return;
      }

      added.push({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        selected: true,
        isHeic: lower.endsWith(".heic") || lower.endsWith(".heif"),
        previewUrl: URL.createObjectURL(file),
        previewFailed: false,
      });
    });

    setFileWarnings(warnings);
    setUploadSuccess(null);
    setUploadError("");
    if (added.length > 0) {
      setStagedItems((prev) => [...prev, ...added]);
    }
  };

  const toggleItemSelected = (key) => {
    if (isUploading) return;
    setStagedItems((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const handleSelectAll = () => {
    setStagedItems((prev) => prev.map((item) => ({ ...item, selected: true })));
  };

  const handleDeselectAll = () => {
    setStagedItems((prev) => prev.map((item) => ({ ...item, selected: false })));
  };

  const selectedItems = stagedItems.filter((item) => item.selected);
  const selectedTotalBytes = selectedItems.reduce(
    (sum, item) => sum + item.file.size,
    0
  );

  const handleUpload = async () => {
    if (selectedItems.length === 0 || isUploading) return;
    setIsUploading(true);
    setUploadProgress(5);
    setUploadError("");
    setUploadSuccess(null);

    let mobileDeviceId = localStorage.getItem("dz_mobile_device_id");
    if (!mobileDeviceId) {
      mobileDeviceId = `mob_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem("dz_mobile_device_id", mobileDeviceId);
    }

    try {
      const result = await uploadPhonePhotosWithProgress(
        token,
        selectedItems.map((item) => item.file),
        {
          deviceId: mobileDeviceId,
          deviceName: isIphone ? "iPhone Safari" : "Android Chrome",
          onProgress: setUploadProgress,
          onAbortReady: (abortFn) => {
            abortRef.current = abortFn;
          },
        }
      );

      setPairingStatus(result);
      setUploadSuccess({
        count: result.newly_added_count ?? selectedItems.length,
        skippedTombstoned: result.skipped_tombstoned_now || 0,
        totalLaptopCount: result.photo_count,
        errors: result.errors || [],
      });

      // Clear uploaded items from staging
      stagedItems.forEach((item) => {
        if (item.selected && item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      setStagedItems((prev) => prev.filter((item) => !item.selected));
    } catch (err) {
      if (err.isAborted) {
        setUploadError("Upload cancelled. Your photos were not sent.");
      } else {
        setUploadError(err.message || "Upload failed. Please try again.");
      }
    } finally {
      abortRef.current = null;
      setIsUploading(false);
    }
  };

  const handleCancelUpload = () => {
    if (isUploading && abortRef.current) {
      abortRef.current();
      return;
    }
    stagedItems.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setStagedItems([]);
    setFileWarnings([]);
    setUploadError("");
    setUploadProgress(0);
  };

  const isIphone =
    (pairingStatus?.device_type || deviceHint) === "iphone" ||
    /iPhone|iPad|iPod/i.test(navigator.userAgent);

  return (
    <div className="min-h-screen bg-[#F7F5EC] px-4 py-6 text-[#252A23]">
      <div className="mx-auto max-w-md space-y-5">
        {/* Mobile Brand Header */}
        <header className="rounded-3xl border border-[#E9E4D5] bg-white p-5 text-center shadow-xs">
          <img
            src={logoUrl}
            alt="DuplicateZero"
            className="mx-auto h-12 w-12 rounded-2xl shadow-xs"
          />
          <h1 className="mt-3 text-xl font-extrabold tracking-wide text-[#35452D]">
            DUPLICATEZERO
          </h1>
          <p className="text-sm font-semibold text-[#252A23]/75">
            Your Phone Photo Cleaner
          </p>

          {loadingStatus ? (
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#E9E4D5]/70 px-3 py-1 text-xs font-bold">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Connecting to laptop...
            </div>
          ) : pairingError ? (
            <div className="mt-3 rounded-2xl bg-rose-50 p-3 text-xs font-bold text-rose-800">
              {pairingError}
            </div>
          ) : (
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#35452D]/10 px-3.5 py-1 text-xs font-bold text-[#35452D]">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Connected to Laptop ({pairingStatus?.photo_count || 0} synced)
            </div>
          )}
        </header>

        {/* Hidden Mobile-Compatible File Inputs (No capture attr -> opens Photo Library / Gallery) */}
        <input
          ref={initialInputRef}
          type="file"
          multiple
          accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            handleFilesPicked(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={moreInputRef}
          type="file"
          multiple
          accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            handleFilesPicked(e.target.files);
            e.target.value = "";
          }}
        />

        {/* Friendly Device Instructions */}
        {!pairingError && (
          <div className="rounded-3xl border border-[#E9E4D5] bg-white p-4 text-xs leading-relaxed text-[#252A23]/80 shadow-xs">
            <p className="font-extrabold text-[#35452D]">
              {isIphone ? "iPhone Instructions (Safari):" : "Android Instructions (Chrome):"}
            </p>
            <p className="mt-1">
              {isIphone
                ? 'Tap SELECT PHOTOS below, choose "Photo Library", pick the photos you want to clean, and tap Add. Safari lets you stay in control of which photos are shared.'
                : "Tap SELECT PHOTOS below to open your Android Gallery, pick multiple photos, and tap Done."}
            </p>
          </div>
        )}

        {/* Upload Success Banner */}
        {uploadSuccess && (
          <div className="rounded-3xl border border-[#35452D]/30 bg-[#35452D] p-5 text-[#F7F5EC] shadow-md">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#A8B69A]" />
              <div>
                <h2 className="text-base font-extrabold">
                  {uploadSuccess.count} Photo(s) Uploaded!
                </h2>
                <p className="mt-1 text-xs opacity-90">
                  Your laptop now shows {uploadSuccess.totalLaptopCount} synced photo(s). Look at
                  your laptop screen and click <strong>START SMART SCAN</strong>.
                  {uploadSuccess.skippedTombstoned > 0 && (
                    <span className="mt-1 block opacity-85">
                      ({uploadSuccess.skippedTombstoned} previously deleted photo(s) were skipped automatically.)
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Errors & Warnings */}
        {uploadError && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs font-bold text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {fileWarnings.length > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
            <p className="font-bold">Some files were skipped:</p>
            <ul className="mt-1 list-disc pl-4">
              {fileWarnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Primary Mobile Action Buttons */}
        {!pairingError && (
          <div className="space-y-3">
            {stagedItems.length === 0 ? (
              <button
                type="button"
                disabled={isUploading || loadingStatus}
                onClick={() => initialInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#35452D] px-6 py-5 text-base font-extrabold text-[#F7F5EC] shadow-md active:scale-[0.99] disabled:opacity-50"
              >
                <Upload className="h-6 w-6" />
                SELECT PHOTOS
              </button>
            ) : (
              <button
                type="button"
                disabled={isUploading}
                onClick={() => moreInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#35452D] bg-white px-6 py-4 text-sm font-extrabold text-[#35452D] active:scale-[0.99] disabled:opacity-50"
              >
                <PlusCircle className="h-5 w-5" />
                SELECT MORE PHOTOS
              </button>
            )}
          </div>
        )}

        {/* Selected Photos Summary, Select All / Deselect All & Thumbnails */}
        {stagedItems.length > 0 && (
          <div className="rounded-3xl border border-[#E9E4D5] bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-[#E9E4D5] pb-3">
              <div>
                <p className="text-sm font-extrabold text-[#252A23]">
                  {selectedItems.length} of {stagedItems.length} Selected
                </p>
                <p className="text-xs font-semibold text-[#35452D]">
                  Total size: {formatBytes(selectedTotalBytes)}
                </p>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  disabled={isUploading}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#E9E4D5]/75 px-2.5 py-1.5 text-[11px] font-extrabold text-[#35452D]"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  All
                </button>
                <button
                  type="button"
                  onClick={handleDeselectAll}
                  disabled={isUploading}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#F7F5EC] px-2.5 py-1.5 text-[11px] font-bold text-[#252A23]/75"
                >
                  <Square className="h-3.5 w-3.5" />
                  None
                </button>
              </div>
            </div>

            {/* Thumbnail Grid */}
            <div className="mt-3 grid grid-cols-3 gap-2.5">
              {stagedItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleItemSelected(item.key)}
                  className={`relative aspect-square overflow-hidden rounded-2xl border-2 bg-[#F7F5EC] text-left transition ${
                    item.selected
                      ? "border-[#35452D] ring-2 ring-[#35452D]/20"
                      : "border-[#E9E4D5] opacity-55"
                  }`}
                >
                  {!item.previewFailed ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      onError={() => {
                        setStagedItems((prev) =>
                          prev.map((x) =>
                            x.key === item.key ? { ...x, previewFailed: true } : x
                          )
                        );
                      }}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center">
                      <ImageIcon className="h-6 w-6 text-[#35452D]" />
                      <span className="mt-1 w-full truncate text-[10px] font-bold">
                        {item.isHeic ? "HEIC Photo" : item.file.name}
                      </span>
                    </div>
                  )}

                  <span
                    className={`absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${
                      item.selected
                        ? "bg-[#35452D] text-[#F7F5EC]"
                        : "bg-black/45 text-white"
                    }`}
                  >
                    {item.selected ? "✓" : ""}
                  </span>
                </button>
              ))}
            </div>

            {/* Upload Progress Percentage */}
            {isUploading && (
              <div className="mt-4 rounded-2xl bg-[#F7F5EC] p-3.5">
                <div className="flex justify-between text-xs font-extrabold text-[#35452D]">
                  <span>Sending photos to laptop...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[#E9E4D5]">
                  <div
                    className="h-full rounded-full bg-[#35452D] transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* UPLOAD PHOTOS & CANCEL UPLOAD Buttons */}
            <div className="mt-4 grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={selectedItems.length === 0 || isUploading}
                onClick={handleUpload}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#35452D] py-4 text-base font-extrabold text-[#F7F5EC] shadow-md active:scale-[0.99] disabled:opacity-45"
              >
                <Upload className="h-5 w-5" />
                {isUploading
                  ? `UPLOADING (${uploadProgress}%)...`
                  : `UPLOAD PHOTOS (${selectedItems.length})`}
              </button>

              <button
                type="button"
                onClick={handleCancelUpload}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#E9E4D5] bg-[#F7F5EC] py-3.5 text-sm font-extrabold text-rose-700 active:scale-[0.99]"
              >
                <XCircle className="h-4 w-4" />
                CANCEL UPLOAD
              </button>
            </div>
          </div>
        )}

        {/* Privacy Footer */}
        <div className="flex items-center justify-center gap-2 py-2 text-center text-[11px] font-semibold text-[#252A23]/65">
          <ShieldCheck className="h-4 w-4 text-[#35452D]" />
          <span>Local Wi-Fi only • Originals stay safe on your phone</span>
        </div>
      </div>
    </div>
  );
}
