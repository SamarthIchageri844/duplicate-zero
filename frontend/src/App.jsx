import React, { useCallback, useEffect, useState } from "react";
import AppNav from "./components/AppNav";
import Toast from "./components/Toast";
import PhotoPreviewModal from "./components/PhotoPreviewModal";
import ConfirmCleanupModal from "./components/ConfirmCleanupModal";
import HomePage from "./pages/HomePage";
import ScanPhotosPage from "./pages/ScanPhotosPage";
import ConnectPhonePage from "./pages/ConnectPhonePage";
import MobileUploadPage from "./pages/MobileUploadPage";
import ResultsPage from "./pages/ResultsPage";
import StorageAutopsyPage from "./pages/StorageAutopsyPage";
import SmartSelectionPage from "./pages/SmartSelectionPage";
import BestShotRankingPage from "./pages/BestShotRankingPage";
import PhotoCourtroomPage from "./pages/PhotoCourtroomPage";
import CleaningHistoryPage from "./pages/CleaningHistoryPage";
import ScanSchedulerPage from "./pages/ScanSchedulerPage";
import SuccessPage from "./pages/SuccessPage";
import {
  checkHealth,
  confirmCleanup,
  createPhonePairing,
  fetchSessionById,
  fetchSessions,
  getPhonePairingStatus,
  revokePhonePairing,
  scanPhoneSyncedPhotos,
  scanPhotosWithProgress,
  scanSamplePhotos,
} from "./api";
import { formatBytes } from "./utils/photoHelpers";

const DEFAULT_BLUR_THRESHOLD = 100;
const DEFAULT_SIMILARITY_THRESHOLD = 10;

export default function App() {
  // If opened via QR code on Android or iPhone, render the dedicated Mobile Upload experience
  const urlParams = new URLSearchParams(window.location.search);
  const mobileToken = urlParams.get("phone_token");
  const mobileDeviceHint = urlParams.get("device") || "android";

  if (mobileToken) {
    return <MobileUploadPage token={mobileToken} deviceHint={mobileDeviceHint} />;
  }

  return <LaptopWorkspace />;
}

function LaptopWorkspace() {
  const [activePage, setActivePage] = useState("home");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem("dz_theme") === "dark"
  );

  const [queuedItems, setQueuedItems] = useState([]);
  const [phonePairing, setPhonePairing] = useState(null);
  const [pairError, setPairError] = useState("");
  const [isCreatingPair, setIsCreatingPair] = useState(false);

  const [session, setSession] = useState(null);
  const [historySessions, setHistorySessions] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [courtroomPhotoId, setCourtroomPhotoId] = useState(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [backendOnline, setBackendOnline] = useState(null);
  const [backendErrors, setBackendErrors] = useState([]);

  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastCleanupResult, setLastCleanupResult] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = useCallback((payload) => setToast(payload), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
      localStorage.setItem("dz_theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("dz_theme", "light");
    }
  }, [darkMode]);

  const refreshBackendAndHistory = useCallback(async () => {
    try {
      await checkHealth();
      setBackendOnline(true);
      const data = await fetchSessions();
      setHistorySessions(data.sessions || []);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    refreshBackendAndHistory();
  }, [refreshBackendAndHistory]);

  const getRecommendedCleanIds = (scanData) => {
    const ids = new Set();
    (scanData.exact_groups || []).forEach((group) => {
      group.items.forEach((item) => {
        if (item.recommendation !== "KEEP") ids.add(item.photo_id);
      });
    });
    (scanData.near_groups || []).forEach((group) => {
      group.items.forEach((item) => {
        if (item.recommendation !== "KEEP") ids.add(item.photo_id);
      });
    });
    (scanData.blurry_photos || []).forEach((photo) => {
      if (!photo.is_protected_keep) ids.add(photo.id);
    });
    return Array.from(ids);
  };

  const applyNewSession = useCallback(
    (data) => {
      setBackendOnline(true);
      setSession(data);
      setSelectedIds(getRecommendedCleanIds(data));
      setBackendErrors(data.errors || []);
      setLastCleanupResult(null);
      refreshBackendAndHistory();
    },
    [refreshBackendAndHistory]
  );

  // Phone Sync handlers
  const handleCreatePhonePairing = async (deviceType = "android") => {
    setIsCreatingPair(true);
    setPairError("");
    try {
      const data = await createPhonePairing(deviceType);
      setPhonePairing(data);
      setBackendOnline(true);
    } catch (err) {
      setPairError(err.message || "Could not create QR pairing link.");
      notify({
        type: "error",
        title: "Could Not Create QR Pairing",
        message: err.message,
      });
    } finally {
      setIsCreatingPair(false);
    }
  };

  const handleRefreshPhonePairing = useCallback(
    async (token) => {
      try {
        const updated = await getPhonePairingStatus(token);
        setPhonePairing((prev) => {
          if (prev && updated.photo_count > prev.photo_count) {
            notify({
              type: "success",
              title: "Photos Received from Phone!",
              message: `${updated.photo_count} photo(s) now synced to your laptop.`,
            });
          }
          return updated;
        });
      } catch {
        // Ignore transient poll errors; expired sessions handled on explicit action
      }
    },
    [notify]
  );

  const handleDisconnectPhonePairing = async (token) => {
    try {
      await revokePhonePairing(token);
    } catch {
      // Ignore if already expired
    }
    setPhonePairing(null);
    notify({
      type: "info",
      title: "Phone Disconnected",
      message: "QR pairing link was closed.",
    });
  };

  const handleStartPhoneSmartScan = async (token) => {
    setActivePage("scan");
    setIsScanning(true);
    setScanProgress(55);
    setBackendErrors([]);
    try {
      const data = await scanPhoneSyncedPhotos(token, {
        blurThreshold: DEFAULT_BLUR_THRESHOLD,
        similarityThreshold: DEFAULT_SIMILARITY_THRESHOLD,
      });
      setScanProgress(100);
      applyNewSession(data);
      notify({
        type: "success",
        title: "Phone Photos Scanned!",
        message: `Checked ${data.stats.total_photos} photo(s) from your phone.`,
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Scan Failed",
        message: err.message,
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddFiles = (files) => {
    const mapped = files.map((file) => ({
      key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setQueuedItems((prev) => [...prev, ...mapped]);
  };

  const handleRemoveQueuedItem = (key) => {
    setQueuedItems((prev) => {
      const target = prev.find((i) => i.key === key);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.key !== key);
    });
  };

  const handleRemoveAllQueued = () => {
    queuedItems.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setQueuedItems([]);
    setBackendErrors([]);
  };

  const handleStartSmartScan = async () => {
    // If laptop queue is empty but phone photos are synced, scan phone photos!
    if (queuedItems.length === 0 && phonePairing?.photo_count > 0) {
      await handleStartPhoneSmartScan(phonePairing.token);
      return;
    }

    if (queuedItems.length === 0) {
      setActivePage("scan");
      notify({
        type: "info",
        title: "Upload Photos First",
        message: "Click UPLOAD PHOTOS or CONNECT MY PHONE before scanning.",
      });
      return;
    }

    setActivePage("scan");
    setIsScanning(true);
    setScanProgress(10);
    setBackendErrors([]);

    try {
      const data = await scanPhotosWithProgress(
        queuedItems.map((item) => item.file),
        {
          blurThreshold: DEFAULT_BLUR_THRESHOLD,
          similarityThreshold: DEFAULT_SIMILARITY_THRESHOLD,
          onProgress: setScanProgress,
        }
      );
      applyNewSession(data);
      notify({
        type: "success",
        title: "Scan Finished!",
        message: `Checked ${data.stats.total_photos} photo(s). Click Continue to Results to review.`,
      });
    } catch (err) {
      setBackendErrors(err.details || []);
      notify({
        type: "error",
        title: "Scan Failed",
        message: err.message,
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleLoadSamples = async () => {
    setLoadingSamples(true);
    setActivePage("scan");
    setIsScanning(true);
    setScanProgress(45);
    setBackendErrors([]);

    try {
      const data = await scanSamplePhotos({
        blurThreshold: DEFAULT_BLUR_THRESHOLD,
        similarityThreshold: DEFAULT_SIMILARITY_THRESHOLD,
      });
      setScanProgress(100);
      applyNewSession(data);
      notify({
        type: "success",
        title: "Sample Photos Scanned!",
        message: `Checked ${data.stats.total_photos} sample photos. Click Continue to Results.`,
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Sample Scan Failed",
        message: err.message,
      });
    } finally {
      setLoadingSamples(false);
      setIsScanning(false);
    }
  };

  const handleKeepPhoto = (photoId) => {
    setSelectedIds((prev) => prev.filter((id) => id !== photoId));
  };

  const handleSelectForDeletion = (photoId, isRecommendedBest = false) => {
    if (isRecommendedBest) {
      notify({
        type: "info",
        title: "Best Shot Protection",
        message:
          "This is the sharpest recommended photo in its group. You will be asked to confirm overriding protection before deletion.",
      });
    }
    setSelectedIds((prev) => (prev.includes(photoId) ? prev : [...prev, photoId]));
  };

  const handleFindPhotosToClean = () => {
    if (!session) return;
    const recommended = getRecommendedCleanIds(session);
    setSelectedIds(recommended);
    notify({
      type: "success",
      title: "Smart Selection Updated",
      message: `Selected ${recommended.length} duplicate or blurry photo(s) while keeping your sharpest shots safe.`,
    });
  };

  const handleComparePhoto = (photo) => {
    const pid = photo.photo_id || photo.id;
    setCourtroomPhotoId(pid);
    setActivePage("courtroom");
  };

  const handleOpenHistorySession = async (sessionId) => {
    try {
      const data = await fetchSessionById(sessionId);
      applyNewSession(data);
      setActivePage("results");
      notify({
        type: "info",
        title: "Scan Loaded",
        message: "Loaded your previous scan results.",
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Could Not Open Scan",
        message: err.message,
      });
    }
  };

  const handleConfirmedDelete = async (allowKeepOverride = false) => {
    if (!session || selectedIds.length === 0) return;
    setIsDeleting(true);
    try {
      const result = await confirmCleanup(session.session_id, {
        photoIds: selectedIds,
        confirm: true,
        allowKeepOverride,
      });
      setSession(result.session);
      setSelectedIds([]);
      setConfirmOpen(false);
      setLastCleanupResult(result);
      setActivePage("success");
      refreshBackendAndHistory();
      notify({
        type: "success",
        title: "Cleanup Complete!",
        message: `Removed ${result.deleted_count} photo(s) and recovered ${result.freed_formatted}.`,
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Cleanup Blocked",
        message: err.message,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const getJourneyStep = () => {
    if (confirmOpen || activePage === "success") return "clean";
    if (["results", "autopsy", "selection", "ranking", "courtroom"].includes(activePage)) {
      return "review";
    }
    if (activePage === "scan" && (isScanning || session)) return "scan";
    return "upload";
  };

  const selectedPhotosForModal = session
    ? session.photos.filter((p) => selectedIds.includes(p.id))
    : [];
  const selectedBytes = selectedPhotosForModal.reduce((s, p) => s + p.size_bytes, 0);

  const issuesCount = session
    ? session.stats.exact_duplicates_found +
      session.stats.near_duplicates_found +
      session.stats.blurry_photos
    : 0;

  return (
    <div className="min-h-screen bg-[#F7F5EC] text-[#252A23] dark:bg-[#1A1E18] dark:text-[#F7F5EC]">
      <AppNav
        activePage={activePage}
        journeyStep={getJourneyStep()}
        onNavigate={setActivePage}
        badges={{
          queued: queuedItems.length,
          phonePhotos: phonePairing?.photo_count || 0,
          issues: issuesCount,
          history: historySessions.length,
        }}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        mobileOpen={mobileOpen}
        onOpenMobile={() => setMobileOpen(true)}
        onCloseMobile={() => setMobileOpen(false)}
        backendOnline={backendOnline}
        onRecheckBackend={refreshBackendAndHistory}
      />

      <main className="min-h-[calc(100vh-4rem)] p-4 sm:p-8 lg:pl-[19.5rem]">
        {activePage === "home" && (
          <HomePage
            session={session}
            queuedCount={queuedItems.length}
            phonePhotoCount={phonePairing?.photo_count || 0}
            onUploadMyPhotos={() => setActivePage("scan")}
            onConnectPhone={() => setActivePage("phone")}
            onStartSmartScan={handleStartSmartScan}
            onViewMyResults={() => setActivePage("results")}
            onLoadSamples={handleLoadSamples}
            loadingSamples={loadingSamples}
          />
        )}

        {activePage === "scan" && (
          <ScanPhotosPage
            queuedItems={queuedItems}
            phonePairing={phonePairing}
            onAddFiles={handleAddFiles}
            onRemoveItem={handleRemoveQueuedItem}
            onRemoveAll={handleRemoveAllQueued}
            onStartScan={handleStartSmartScan}
            onLoadSamples={handleLoadSamples}
            onConnectPhone={() => setActivePage("phone")}
            isScanning={isScanning}
            scanProgress={scanProgress}
            session={session}
            onContinueToResults={() => setActivePage("results")}
            onBack={() => setActivePage("home")}
            backendErrors={backendErrors}
          />
        )}

        {activePage === "phone" && (
          <ConnectPhonePage
            pairing={phonePairing}
            pairError={pairError}
            onCreatePairing={handleCreatePhonePairing}
            onRefreshPairing={handleRefreshPhonePairing}
            onDisconnectPairing={handleDisconnectPhonePairing}
            onStartPhoneSmartScan={handleStartPhoneSmartScan}
            isCreatingPair={isCreatingPair}
            isScanning={isScanning}
            onBack={() => setActivePage("home")}
            onNotify={notify}
          />
        )}

        {activePage === "results" && (
          <ResultsPage
            session={session}
            selectedIds={selectedIds}
            onKeepPhoto={handleKeepPhoto}
            onSelectForDeletion={handleSelectForDeletion}
            onComparePhoto={handleComparePhoto}
            onViewDetails={setPreviewPhoto}
            onGoToCleanup={() => setConfirmOpen(true)}
            onGoToScan={() => setActivePage("scan")}
            onBack={() => setActivePage("scan")}
          />
        )}

        {activePage === "autopsy" && (
          <StorageAutopsyPage
            session={session}
            onGoToUpload={() => setActivePage("scan")}
            onGoToSelection={() => setActivePage("selection")}
            onBack={() => setActivePage(session ? "results" : "home")}
          />
        )}

        {activePage === "selection" && (
          <SmartSelectionPage
            session={session}
            selectedIds={selectedIds}
            onFindPhotosToClean={handleFindPhotosToClean}
            onKeepPhoto={handleKeepPhoto}
            onSelectForDeletion={handleSelectForDeletion}
            onComparePhoto={handleComparePhoto}
            onViewDetails={setPreviewPhoto}
            onOpenCleanupConfirm={() => setConfirmOpen(true)}
            onGoToUpload={() => setActivePage("scan")}
            onBack={() => setActivePage(session ? "results" : "home")}
          />
        )}

        {activePage === "ranking" && (
          <BestShotRankingPage
            session={session}
            selectedIds={selectedIds}
            onKeepPhoto={handleKeepPhoto}
            onSelectForDeletion={handleSelectForDeletion}
            onComparePhoto={handleComparePhoto}
            onViewDetails={setPreviewPhoto}
            onGoToUpload={() => setActivePage("scan")}
            onContinueToCourtroom={() => setActivePage("courtroom")}
            onBack={() => setActivePage(session ? "selection" : "home")}
          />
        )}

        {activePage === "courtroom" && (
          <PhotoCourtroomPage
            session={session}
            initialPhotoId={courtroomPhotoId}
            selectedIds={selectedIds}
            onKeepPhoto={handleKeepPhoto}
            onSelectForDeletion={handleSelectForDeletion}
            onGoToUpload={() => setActivePage("scan")}
            onContinueToCleanup={() => setConfirmOpen(true)}
            onBack={() => setActivePage(session ? "results" : "home")}
          />
        )}

        {activePage === "history" && (
          <CleaningHistoryPage
            sessions={historySessions}
            activeSessionId={session?.session_id}
            onRefreshHistory={refreshBackendAndHistory}
            onOpenSession={handleOpenHistorySession}
            onGoToUpload={() => setActivePage("scan")}
            onContinueToScheduler={() => setActivePage("scheduler")}
            onBack={() => setActivePage("home")}
          />
        )}

        {activePage === "scheduler" && (
          <ScanSchedulerPage
            onBack={() => setActivePage("home")}
            onContinueToScan={() => setActivePage("scan")}
            onNotify={notify}
          />
        )}

        {activePage === "success" && (
          <SuccessPage
            cleanupResult={lastCleanupResult}
            onGoHome={() => setActivePage("home")}
            onBackToReview={() => setActivePage("results")}
            onGoToHistory={() => setActivePage("history")}
          />
        )}
      </main>

      <PhotoPreviewModal
        photo={previewPhoto}
        onClose={() => setPreviewPhoto(null)}
      />

      <ConfirmCleanupModal
        isOpen={confirmOpen}
        selectedPhotos={selectedPhotosForModal}
        totalSelectedFormatted={formatBytes(selectedBytes)}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmedDelete}
        isDeleting={isDeleting}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
