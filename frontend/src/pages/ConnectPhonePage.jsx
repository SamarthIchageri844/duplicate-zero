import React, { useEffect, useState } from "react";
import {
  Smartphone,
  QrCode,
  Wifi,
  RefreshCw,
  Copy,
  Check,
  ScanLine,
  ShieldCheck,
  Images,
  Unplug,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import PageHeader from "../components/PageHeader";
import PageFooterNav from "../components/PageFooterNav";
import { getImageUrl } from "../api";

export default function ConnectPhonePage({
  pairings = {},
  queuedLaptopCount = 0,
  pairError,
  onCreatePairing,
  onRefreshPairing,
  onDisconnectPairing,
  onStartPhoneSmartScan,
  onStartCombinedScan,
  isCreatingPair,
  isScanning,
  onBack,
  onNotify,
}) {
  const androidPairing = pairings?.android || null;
  const iphonePairing = pairings?.iphone || null;

  const [selectedDevice, setSelectedDevice] = useState(
    androidPairing ? "android" : iphonePairing ? "iphone" : null
  );
  const [copied, setCopied] = useState(false);

  const pairing =
    selectedDevice === "iphone"
      ? iphonePairing
      : selectedDevice === "android"
      ? androidPairing
      : androidPairing || iphonePairing || null;

  // Poll every 2.5s for any active Android and/or iPhone pairings so uploads stay live
  useEffect(() => {
    const activeTokens = [androidPairing?.token, iphonePairing?.token].filter(Boolean);
    if (activeTokens.length === 0) return;
    const timer = setInterval(() => {
      activeTokens.forEach((tk) => onRefreshPairing(tk));
    }, 2500);
    return () => clearInterval(timer);
  }, [androidPairing?.token, iphonePairing?.token, onRefreshPairing]);

  const handleChooseDevice = async (device) => {
    setSelectedDevice(device);
    const existing = device === "iphone" ? iphonePairing : androidPairing;
    if (!existing) {
      await onCreatePairing(device);
    }
  };

  const totalSyncedCount =
    (androidPairing?.photo_count || 0) + (iphonePairing?.photo_count || 0);
  const hasAnyScanSources = queuedLaptopCount > 0 || totalSyncedCount > 0;

  const handleCopyUrl = async () => {
    if (!pairing?.pairing_url) return;
    try {
      await navigator.clipboard.writeText(pairing.pairing_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      onNotify?.({
        type: "success",
        title: "Link Copied",
        message: "You can paste this link in your phone browser if needed.",
      });
    } catch {
      onNotify?.({
        type: "info",
        title: "Copy Link",
        message: pairing.pairing_url,
      });
    }
  };

  const expiresMinutes = pairing
    ? Math.max(1, Math.ceil((pairing.expires_in_seconds || 0) / 60))
    : 15;

  const isIphone = (pairing?.device_type || selectedDevice) === "iphone";

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-slide">
      <PageHeader
        title="Connect My Phone"
        subtitle="Select photos directly from your Android or iPhone over your local Wi-Fi — no cables or cloud accounts needed."
        onBack={onBack}
        backLabel="Back to Home"
      />

      {/* Step 1: Choose Android or iPhone */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => handleChooseDevice("android")}
          disabled={isCreatingPair}
          className={`flex items-center justify-between rounded-3xl border-2 p-6 text-left transition ${
            selectedDevice === "android"
              ? "border-[#35452D] bg-[#35452D] text-[#F7F5EC] shadow-md dark:border-[#A8B69A] dark:bg-[#A8B69A] dark:text-[#252A23]"
              : "border-[#E9E4D5] bg-white text-[#252A23] hover:border-[#A8B69A] dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
          }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
                selectedDevice === "android"
                  ? "bg-white/15"
                  : "bg-[#E9E4D5] text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]"
              }`}
            >
              <Smartphone className="h-7 w-7" />
            </div>
            <div>
              <span className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                Connect Android
                {androidPairing && (
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold">
                    Paired • {androidPairing.photo_count} photo(s)
                  </span>
                )}
              </span>
              <span className="text-xs opacity-80">
                Select photos from Android Gallery in Chrome
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleChooseDevice("iphone")}
          disabled={isCreatingPair}
          className={`flex items-center justify-between rounded-3xl border-2 p-6 text-left transition ${
            selectedDevice === "iphone"
              ? "border-[#35452D] bg-[#35452D] text-[#F7F5EC] shadow-md dark:border-[#A8B69A] dark:bg-[#A8B69A] dark:text-[#252A23]"
              : "border-[#E9E4D5] bg-white text-[#252A23] hover:border-[#A8B69A] dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#F7F5EC]"
          }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
                selectedDevice === "iphone"
                  ? "bg-white/15"
                  : "bg-[#E9E4D5] text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]"
              }`}
            >
              <Smartphone className="h-7 w-7" />
            </div>
            <div>
              <span className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                Connect iPhone
                {iphonePairing && (
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold">
                    Paired • {iphonePairing.photo_count} photo(s)
                  </span>
                )}
              </span>
              <span className="text-xs opacity-80">
                Pick from Apple Photos in Safari (JPG, PNG, HEIC)
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Multi-Source Sync Overview Banner when combining Laptop + Android + iPhone */}
      {hasAnyScanSources && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#A8B69A] bg-[#FAF8F1] px-5 py-3.5 text-xs dark:border-[#3A4336] dark:bg-[#252A23]">
          <div className="flex flex-wrap items-center gap-2 font-bold text-[#252A23] dark:text-[#F7F5EC]">
            <span>Ready to Scan Together:</span>
            <span className="rounded-full bg-[#E9E4D5] px-2.5 py-0.5 text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
              Laptop: {queuedLaptopCount}
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
              Android: {androidPairing?.photo_count || 0}
            </span>
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
              iPhone: {iphonePairing?.photo_count || 0}
            </span>
          </div>
          {onStartCombinedScan && (
            <button
              type="button"
              disabled={isScanning}
              onClick={onStartCombinedScan}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#35452D] px-4 py-2 text-xs font-extrabold text-[#F7F5EC] shadow-xs transition hover:bg-[#2A3723] disabled:opacity-45 dark:bg-[#A8B69A] dark:text-[#252A23]"
            >
              <ScanLine className="h-3.5 w-3.5" />
              {isScanning ? "SCANNING..." : "SCAN ALL SOURCES TOGETHER"}
            </button>
          )}
        </div>
      )}

      {/* Loading QR state */}
      {isCreatingPair && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-[#E9E4D5] bg-white p-10 text-center dark:border-[#343B31] dark:bg-[#252A23]">
          <Loader2 className="h-7 w-7 animate-spin text-[#35452D] dark:text-[#A8B69A]" />
          <p className="text-sm font-extrabold">Creating secure Wi-Fi pairing QR code...</p>
          <p className="text-xs text-[#252A23]/65 dark:text-[#E9E4D5]/70">
            Detecting your local Wi-Fi network address
          </p>
        </div>
      )}

      {/* Useful Error State with RETRY Button */}
      {!isCreatingPair && pairError && (
        <div className="rounded-3xl border-2 border-rose-300 bg-rose-50 p-6 text-center dark:border-rose-800 dark:bg-rose-950/40">
          <AlertTriangle className="mx-auto h-9 w-9 text-rose-700 dark:text-rose-400" />
          <h3 className="mt-3 text-lg font-extrabold text-rose-900 dark:text-rose-100">
            Could Not Create Phone QR Code
          </h3>
          <p className="mx-auto mt-1.5 max-w-lg text-sm text-rose-800 dark:text-rose-200">
            {pairError}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onCreatePairing(selectedDevice || "android")}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-6 py-3.5 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] dark:bg-[#A8B69A] dark:text-[#252A23]"
            >
              <RefreshCw className="h-4 w-4" />
              RETRY
            </button>
          </div>
        </div>
      )}

      {/* Active QR Code + Instructions + Live Synced Photos */}
      {!isCreatingPair && !pairError && pairing && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: QR Code Card */}
          <div className="flex flex-col items-center rounded-3xl border border-[#E9E4D5] bg-white p-6 text-center shadow-xs dark:border-[#343B31] dark:bg-[#252A23] lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E9E4D5] px-3.5 py-1 text-xs font-extrabold text-[#35452D] dark:bg-[#31382E] dark:text-[#A8B69A]">
              <QrCode className="h-3.5 w-3.5" />
              {isIphone ? "iPhone Pairing QR" : "Android Pairing QR"}
            </div>

            <div className="mt-5 rounded-3xl border-4 border-[#E9E4D5] bg-[#F7F5EC] p-4 shadow-xs">
              <QRCodeSVG
                value={pairing.pairing_url}
                size={210}
                bgColor="#F7F5EC"
                fgColor="#252A23"
                level="M"
              />
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs font-extrabold">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  pairing.connected ? "bg-emerald-600" : "bg-amber-500 animate-pulse"
                }`}
              />
              <span>
                {pairing.connected
                  ? "Phone Connected!"
                  : "Waiting for phone to scan QR code..."}
              </span>
            </div>

            <p className="mt-1 text-[11px] font-semibold text-[#252A23]/60 dark:text-[#A8B69A]">
              Secure link expires in ~{expiresMinutes} min • Wi-Fi IP: {pairing.lan_ip}
            </p>

            {pairing.pairing_code && (
              <div className="mt-3 w-full rounded-2xl border border-[#E9E4D5] bg-[#FAF8F1] px-4 py-2.5 dark:border-[#343B31] dark:bg-[#1E231C]">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#252A23]/60 dark:text-[#A8B69A]">
                  Companion App Pairing Code
                </span>
                <span className="mt-0.5 block font-mono text-xl font-extrabold tracking-[0.25em] text-[#35452D] dark:text-[#F7F5EC]">
                  {pairing.pairing_code}
                </span>
              </div>
            )}

            <div className="mt-4 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E9E4D5] bg-[#F7F5EC] px-4 py-2.5 text-xs font-extrabold text-[#252A23] transition hover:bg-[#E9E4D5] dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? "COPIED LINK!" : "COPY LINK"}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onCreatePairing(pairing.device_type)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E9E4D5] bg-white px-3 py-2.5 text-xs font-bold text-[#35452D] transition hover:bg-[#E9E4D5]/60 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#A8B69A]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  New QR
                </button>
                <button
                  type="button"
                  onClick={() => onDisconnectPairing(pairing.token)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </div>
            </div>
          </div>

          {/* Right: Simple Instructions + Live Synced Photos */}
          <div className="space-y-5 lg:col-span-7">
            <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
              <div className="flex items-center gap-2.5 text-[#35452D] dark:text-[#A8B69A]">
                <Wifi className="h-5 w-5" />
                <h3 className="text-base font-extrabold text-[#252A23] dark:text-[#F7F5EC]">
                  How to Send Photos from Your {isIphone ? "iPhone" : "Android Phone"}
                </h3>
              </div>

              <ol className="mt-4 space-y-2.5 text-sm text-[#252A23]/85 dark:text-[#E9E4D5]/85">
                <li>
                  <strong>1.</strong> Connect both your laptop and phone to the{" "}
                  <strong>same Wi-Fi network</strong>.
                </li>
                <li>
                  <strong>2.</strong> Open your phone’s <strong>Camera app</strong> and point it
                  at the QR code to open the DuplicateZero mobile page.
                </li>
                <li>
                  <strong>3.</strong>{" "}
                  {isIphone
                    ? 'Tap SELECT PHOTOS, choose "Photo Library", select your photos (including HEIC), and tap Add.'
                    : "Tap SELECT PHOTOS, pick photos from your Android Gallery, and tap Done."}
                </li>
                <li>
                  <strong>4.</strong> Tap <strong>UPLOAD PHOTOS</strong> — they will appear here on
                  your laptop automatically.
                </li>
              </ol>

              <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#F7F5EC] p-3.5 text-xs text-[#252A23]/75 dark:bg-[#1E231C] dark:text-[#E9E4D5]/75">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#35452D] dark:text-[#A8B69A]" />
                <span>
                  {pairing.supports_remote_delete
                    ? "Authorized Companion Connected: Two-way deletion is enabled via native MediaStore/PhotoKit permissions."
                    : isIphone
                    ? "Browser Mode (Transfer Only): Safari lets you pick photos safely, and does not allow websites to delete originals from Apple Photos directly without the iOS PhotoKit companion."
                    : "Browser Mode (Transfer Only): Chrome transfers copies safely over Wi-Fi, and does not allow websites to delete originals from Android MediaStore directly without the Android companion or authorized USB."}
                </span>
              </div>
            </div>

            {/* Live Synced Phone Photos Queue */}
            <div className="rounded-3xl border border-[#E9E4D5] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E4D5] pb-4 dark:border-[#343B31]">
                <div className="flex items-center gap-2.5">
                  <Images className="h-5 w-5 text-[#35452D] dark:text-[#A8B69A]" />
                  <div>
                    <h3 className="text-base font-extrabold">
                      Synced from Phone: {pairing.photo_count} photo(s)
                    </h3>
                    <p className="text-xs text-[#252A23]/65 dark:text-[#A8B69A]">
                      Total size: {pairing.total_size_formatted} • Mode:{" "}
                      {pairing.supports_remote_delete ? "Two-Way Sync" : "Browser Copy"}
                      {pairing.skipped_tombstoned > 0
                        ? ` • ${pairing.skipped_tombstoned} deleted photo(s) skipped`
                        : ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={pairing.photo_count === 0 || isScanning}
                  onClick={() => onStartPhoneSmartScan(pairing.token)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#35452D] px-6 py-3.5 text-sm font-extrabold text-[#F7F5EC] shadow-md transition hover:bg-[#2A3723] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#A8B69A] dark:text-[#252A23]"
                >
                  <ScanLine className="h-4 w-4" />
                  {isScanning ? "SCANNING..." : "START SMART SCAN"}
                </button>
              </div>

              {pairing.photos.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#252A23]/60 dark:text-[#E9E4D5]/70">
                  No photos uploaded from your phone yet. Select photos on your phone and tap{" "}
                  <strong>UPLOAD PHOTOS</strong>.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {pairing.photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="overflow-hidden rounded-2xl border border-[#E9E4D5] bg-[#FAF8F1] dark:border-[#343B31] dark:bg-[#1E231C]"
                    >
                      <img
                        src={getImageUrl(photo.url)}
                        alt={photo.filename}
                        className="h-24 w-full object-cover"
                      />
                      <div className="p-2">
                        <div className="mb-1 flex items-center justify-between gap-1">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                              photo.source_type === "phone_iphone"
                                ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                                : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                            }`}
                          >
                            {photo.source_type === "phone_iphone" ? "iPhone" : "Android"}
                          </span>
                          <span className="text-[10px] text-[#252A23]/60 dark:text-[#A8B69A]">
                            {photo.size_formatted}
                          </span>
                        </div>
                        <p className="truncate text-[11px] font-bold">{photo.filename}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {pairing.deletion_queue && pairing.deletion_queue.length > 0 && (
                <div className="mt-4 border-t border-[#E9E4D5] pt-4 dark:border-[#343B31]">
                  <p className="mb-2 text-xs font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                    Remote Phone Deletion Queue
                  </p>
                  <div className="space-y-1.5">
                    {pairing.deletion_queue.map((q) => (
                      <div
                        key={q.queue_id}
                        className="flex items-center justify-between rounded-xl bg-[#F7F5EC] px-3 py-2 text-xs dark:bg-[#1E231C]"
                      >
                        <span className="truncate font-bold">{q.filename}</span>
                        <span className="font-extrabold text-[#35452D] dark:text-[#A8B69A]">
                          {q.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!isCreatingPair && !pairError && !pairing && (
        <div className="rounded-3xl border border-[#E9E4D5] bg-white p-10 text-center text-sm text-[#252A23]/70 dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#E9E4D5]/75">
          Choose <strong>Connect Android</strong> or <strong>Connect iPhone</strong> above to
          generate your Wi-Fi QR code.
        </div>
      )}

      <PageFooterNav
        onBack={onBack}
        backLabel="Back"
        onContinue={
          hasAnyScanSources && onStartCombinedScan
            ? onStartCombinedScan
            : pairing?.photo_count > 0
            ? () => onStartPhoneSmartScan(pairing.token)
            : undefined
        }
        continueLabel="Start Smart Scan"
        continueDisabled={!hasAnyScanSources || isScanning}
      />
    </div>
  );
}
