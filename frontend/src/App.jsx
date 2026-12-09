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


import UserLoginPage from "./pages/UserLoginPage";
import {
  adminLogin,
  adminLogout,
  checkHealth,
  confirmCleanup,
  createPhonePairing,
  fetchAdminMe,
  fetchSessionById,
  fetchSessions,
  fetchUserMe,
  getPhonePairingStatus,
  revokePhonePairing,
  scanPhoneSyncedPhotos,
  scanPhotosWithProgress,
  scanSamplePhotos,
  userLogin,
  userLogout,
  userRegister,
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
  const [adminToken, setAdminToken] = useState(
    () =>
      localStorage.getItem("dz_admin_token") ||
      sessionStorage.getItem("dz_admin_session") ||
      ""
  );

  const [userToken, setUserToken] = useState(
    () =>
      localStorage.getItem("dz_user_token") ||
      sessionStorage.getItem("dz_user_session") ||
      ""
  );
  const [userProfile, setUserProfile] = useState(null);
  const [userAuthChecking, setUserAuthChecking] = useState(Boolean(userToken));

  const [activePage, setActivePage] = useState("user_login");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem("dz_theme") === "dark"
  );

  const [queuedItems, setQueuedItems] = useState([]);
  const [phonePairings, setPhonePairings] = useState({
    android: null,
    iphone: null,
  });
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


  useEffect(() => {
    let active = true;
    if (!userToken) {
      setUserAuthChecking(false);
      setUserProfile(null);
      return;
    }
    setUserAuthChecking(true);
    fetchUserMe(userToken)
      .then((res) => {
        if (!active) return;
        setUserProfile(res.user);
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem("dz_user_token");
        sessionStorage.removeItem("dz_user_session");
        setUserToken("");
        setUserProfile(null);
      })
      .finally(() => {
        if (active) setUserAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, [userToken]);



  const handleUserLoginSuccess = (loginData, rememberMe) => {
    const token = loginData.token;
    if (rememberMe) {
      localStorage.setItem("dz_user_token", token);
      sessionStorage.removeItem("dz_user_session");
    } else {
      sessionStorage.setItem("dz_user_session", token);
      localStorage.removeItem("dz_user_token");
    }
    setUserToken(token);
    setUserProfile(loginData.user);
    setActivePage("home");
  };

  const handleUserLogout = async () => {
    try {
      await userLogout(userToken);
    } catch {
      // Clear local session regardless of network state
    }
    localStorage.removeItem("dz_user_token");
    sessionStorage.removeItem("dz_user_session");
    setUserToken("");
    setUserProfile(null);
    setActivePage("user_login");
  };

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

  // Phone Sync handlers (supports simultaneous Android + iPhone pairings)
  const handleCreatePhonePairing = async (deviceType = "android") => {
    setIsCreatingPair(true);
    setPairError("");
    try {
      const data = await createPhonePairing(deviceType);
      setPhonePairings((prev) => ({
        ...prev,
        [deviceType === "iphone" ? "iphone" : "android"]: data,
      }));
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
        const slot = updated.device_type === "iphone" ? "iphone" : "android";
        setPhonePairings((prev) => {
          const existing = prev[slot];
          if (existing && updated.photo_count > existing.photo_count) {
            notify({
              type: "success",
              title: `Photos Received from ${slot === "iphone" ? "iPhone" : "Android"}!`,
              message: `${updated.photo_count} photo(s) now synced to your laptop.`,
            });
          }
          return { ...prev, [slot]: updated };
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
    setPhonePairings((prev) => ({
      android: prev.android?.token === token ? null : prev.android,
      iphone: prev.iphone?.token === token ? null : prev.iphone,
    }));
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

  const handleMarkPreviewError = useCallback((key) => {
    setQueuedItems((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, previewFailed: true } : item
      )
    );
  }, []);

  const handleAddFiles = (entries) => {
    const mapped = entries.map((entry) => {
      const file = entry?.file || entry;
      const relativePath =
        entry?.relativePath || file.webkitRelativePath || file.name;
      const folderPath = entry?.folderPath || "";
      const isHeic = Boolean(entry?.isHeic);
      return {
        key: `${relativePath}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        relativePath,
        folderPath,
        isHeic,
        previewFailed: false,
        onPreviewError: handleMarkPreviewError,
        previewUrl: URL.createObjectURL(file),
      };
    });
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
    const activeTokens = [phonePairings.android, phonePairings.iphone]
      .filter((p) => p && p.photo_count > 0)
      .map((p) => p.token);

    if (queuedItems.length === 0 && activeTokens.length === 0) {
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
        queuedItems.map((item) => ({
          file: item.file,
          relativePath: item.relativePath,
        })),
        {
          blurThreshold: DEFAULT_BLUR_THRESHOLD,
          similarityThreshold: DEFAULT_SIMILARITY_THRESHOLD,
          pairingTokens: activeTokens,
          onProgress: setScanProgress,
        }
      );
      applyNewSession(data);
      const src = data.stats?.source_counts || {};
      notify({
        type: "success",
        title: "Scan Finished!",
        message: `Checked ${data.stats.total_photos} photo(s) (${src.laptop || 0} Laptop, ${src.android || 0} Android, ${src.iphone || 0} iPhone). Click Continue to Results.`,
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

  const handleSelectAllBySource = (sourceKey) => {
    if (!session) return;
    const matching = session.photos.filter((p) => {
      const st = p.source_type || "laptop";
      if (sourceKey === "laptop") return st === "laptop" || st === "sample";
      return st === sourceKey;
    });
    const nextIds = Array.from(
      new Set([...selectedIds, ...matching.map((p) => p.id)])
    );
    setSelectedIds(nextIds);
    const label =
      sourceKey === "phone_android"
        ? "Android"
        : sourceKey === "phone_iphone"
        ? "iPhone"
        : "Laptop";
    notify({
      type: "info",
      title: `${label} Photos Selected`,
      message: `Selected all ${matching.length} ${label} photo(s) for cleanup review.`,
    });
  };

  const handleDeselectAll = () => {
    setSelectedIds([]);
    notify({
      type: "info",
      title: "Selection Cleared",
      message: "Deselected all photos.",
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

  const handleConfirmedDelete = async ({
    allowKeepOverride = false,
    deleteScope = "laptop_only",
    confirmPhoneDelete = false,
  } = {}) => {
    if (!session || selectedIds.length === 0) return;
    setIsDeleting(true);
    try {
      const result = await confirmCleanup(session.session_id, {
        photoIds: selectedIds,
        confirm: true,
        allowKeepOverride,
        deleteScope,
        confirmPhoneDelete,
      });
      setSession(result.session);
      setSelectedIds([]);
      setConfirmOpen(false);
      setLastCleanupResult(result);
      setActivePage("success");
      [phonePairings.android?.token, phonePairings.iphone?.token]
        .filter(Boolean)
        .forEach((tk) => handleRefreshPhonePairing(tk));
      refreshBackendAndHistory();
      notify({
        type: "success",
        title: "Cleanup Complete!",
        message: `Removed ${result.deleted_count} laptop copy/copies and recovered ${result.freed_formatted}.`,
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

  const totalPhonePhotosCount =
    (phonePairings.android?.photo_count || 0) +
    (phonePairings.iphone?.photo_count || 0);


  if (userAuthChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5E9] text-sm font-semibold text-[#526344]">
        Verifying user session…
      </div>
    );
  }


  // If neither user nor admin is authenticated, render the User Login / Account Creation page.
  if (!userToken || !userProfile) {
    return (
      <UserLoginPage
        onLoginSubmit={userLogin}
        onRegisterSubmit={userRegister}
        onLoginSuccess={handleUserLoginSuccess}
      />
    );
  }

  // User (photo library) session takes the app gateway.
  if (userToken && userProfile) {
    return (
      <div className="min-h-screen bg-[#F7F5EC] text-[#252A23] dark:bg-[#1A1E18] dark:text-[#F7F5EC]">
        <AppNav
          activePage={activePage}
          journeyStep={getJourneyStep()}
          onNavigate={setActivePage}
          badges={{
            queued: queuedItems.length,
            phonePhotos: totalPhonePhotosCount,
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
          adminProfile={userProfile}
          onLogout={handleUserLogout}
          userProfile={userProfile}
          isAdmin={false}
        />

        <main className="min-h-[calc(100vh-4rem)] p-4 sm:p-8 lg:pl-[19.5rem]">
          {activePage === "user_login" && (
            <UserLoginPage
              onLoginSubmit={userLogin}
              onRegisterSubmit={userRegister}
              onLoginSuccess={handleUserLoginSuccess}
            />
          )}

          {activePage === "home" && (
            <HomePage
              session={session}
              queuedCount={queuedItems.length}
              phonePhotoCount={totalPhonePhotosCount}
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
              phonePairings={phonePairings}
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
              pairings={phonePairings}
              queuedLaptopCount={queuedItems.length}
              pairError={pairError}
              onCreatePairing={handleCreatePhonePairing}
              onRefreshPairing={handleRefreshPhonePairing}
              onDisconnectPairing={handleDisconnectPhonePairing}
              onStartPhoneSmartScan={handleStartPhoneSmartScan}
              onStartCombinedScan={handleStartSmartScan}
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
              onSelectBySource={handleSelectAllBySource}
              onDeselectAll={handleDeselectAll}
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
          phonePairings={phonePairings}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={handleConfirmedDelete}
          isDeleting={isDeleting}
        />

        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  // Admin (system administrator) session.
  if (adminToken && adminProfile) {
    return (
      <div className="min-h-screen bg-[#F7F5EC] text-[#252A23] dark:bg-[#1A1E18] dark:text-[#F7F5EC]">
        <AppNav
          activePage={activePage}
          journeyStep={getJourneyStep()}
          onNavigate={setActivePage}
          badges={{
            queued: queuedItems.length,
            phonePhotos: totalPhonePhotosCount,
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
          adminProfile={adminProfile}
          onLogout={handleAdminLogout}
        />

        <main className="min-h-[calc(100vh-4rem)] p-4 sm:p-8 lg:pl-[19.5rem]">
          {activePage === "admin" && (
            <AdminDashboardPage
              adminToken={adminToken}
              adminProfile={adminProfile}
              onLogout={handleAdminLogout}
              onGoToScan={() => setActivePage("scan")}
              onBack={() => setActivePage("home")}
            />
          )}

        {activePage === "home" && (
          <HomePage
            session={session}
            queuedCount={queuedItems.length}
            phonePhotoCount={totalPhonePhotosCount}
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
            phonePairings={phonePairings}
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
            pairings={phonePairings}
            queuedLaptopCount={queuedItems.length}
            pairError={pairError}
            onCreatePairing={handleCreatePhonePairing}
            onRefreshPairing={handleRefreshPhonePairing}
            onDisconnectPairing={handleDisconnectPhonePairing}
            onStartPhoneSmartScan={handleStartPhoneSmartScan}
            onStartCombinedScan={handleStartSmartScan}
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
            onSelectBySource={handleSelectAllBySource}
            onDeselectAll={handleDeselectAll}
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
        phonePairings={phonePairings}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmedDelete}
        isDeleting={isDeleting}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

}
