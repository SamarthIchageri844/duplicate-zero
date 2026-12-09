/**
 * Local API client for DuplicateZero FastAPI backend.
 * Uses relative /api paths proxied by Vite in dev, or VITE_API_BASE if configured.
 */

const API_BASE = import.meta.env.VITE_API_BASE || "";

export function getImageUrl(relativeUrl) {
  if (!relativeUrl) return "";
  if (relativeUrl.startsWith("http") || relativeUrl.startsWith("blob:")) {
    return relativeUrl;
  }
  return `${API_BASE}${relativeUrl}`;
}

async function parseFetchJson(res, fallbackMessage) {
  const text = await res.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(
        `Unexpected response from backend (HTTP ${res.status}): ${text.slice(0, 140)}`
      );
    }
  }

  if (!res.ok) {
    if (res.status >= 502 && res.status <= 504 && !data?.detail) {
      throw new Error(
        "Backend scanning server is offline on http://127.0.0.1:8000. Please start the FastAPI server."
      );
    }
    const msg =
      typeof data?.detail === "string"
        ? data.detail
        : data?.detail?.message || fallbackMessage;
    const err = new Error(msg);
    err.details = data?.detail?.errors || [];
    throw err;
  }

  if (!data) {
    throw new Error(fallbackMessage || "Empty JSON response from backend.");
  }
  return data;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(
        "The backend server did not respond in time. Please restart the FastAPI backend on port 8000 and click RETRY."
      );
    }
    throw new Error(
      "Could not reach the DuplicateZero backend on port 8000. Make sure the Python server is running."
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth() {
  const res = await fetchWithTimeout(`${API_BASE}/api/health`, {}, 4000);
  return parseFetchJson(res, "Backend server is not reachable.");
}

/**
 * Upload and scan photos with real multipart/form-data XHR progress tracking.
 */
export function scanPhotosWithProgress(
  items = [],
  { blurThreshold = 100, similarityThreshold = 10, pairingTokens = [], onProgress } = {}
) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    const relativePaths = [];
    items.forEach((entry) => {
      const file = entry?.file || entry;
      const relPath = entry?.relativePath || file.webkitRelativePath || file.name;
      formData.append("files", file, file.name);
      relativePaths.push(relPath);
    });
    formData.append("relative_paths", JSON.stringify(relativePaths));
    if (Array.isArray(pairingTokens) && pairingTokens.length > 0) {
      formData.append("pairing_tokens", JSON.stringify(pairingTokens));
    }
    formData.append("blur_threshold", String(blurThreshold));
    formData.append("similarity_threshold", String(similarityThreshold));

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/api/scan`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        // Upload phase contributes 0..65%, backend CV processing fills 65..95%
        const uploadRatio = event.loaded / event.total;
        onProgress(Math.min(65, Math.round(uploadRatio * 65)));
      }
    };

    xhr.upload.onload = () => {
      if (typeof onProgress === "function") {
        onProgress(80);
      }
    };

    xhr.onload = () => {
      const rawText = xhr.responseText || "";
      let data = null;

      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          reject(
            new Error(
              `Scanning server returned a non-JSON response (HTTP ${xhr.status}). Ensure FastAPI is running on port 8000.`
            )
          );
          return;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300 && data) {
        if (typeof onProgress === "function") onProgress(100);
        resolve(data);
        return;
      }

      if (xhr.status >= 500 && !data?.detail) {
        reject(
          new Error(
            "Backend scanning server is offline or unreachable on http://127.0.0.1:8000. Please start the FastAPI server."
          )
        );
        return;
      }

      const msg =
        typeof data?.detail === "string"
          ? data.detail
          : data?.detail?.message || `Failed to scan photos (HTTP ${xhr.status}).`;
      const err = new Error(msg);
      err.details = data?.detail?.errors || [];
      reject(err);
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Cannot connect to DuplicateZero backend. Make sure FastAPI is running on port 8000."
        )
      );
    };

    xhr.send(formData);
  });
}

export async function scanSamplePhotos({
  blurThreshold = 100,
  similarityThreshold = 10,
} = {}) {
  const res = await fetch(`${API_BASE}/api/scan-samples`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      blur_threshold: blurThreshold,
      similarity_threshold: similarityThreshold,
    }),
  });
  return parseFetchJson(res, "Failed to scan sample photos.");
}

export async function reanalyzeSession(
  sessionId,
  { blurThreshold, similarityThreshold }
) {
  const res = await fetch(`${API_BASE}/api/reanalyze/${sessionId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      blur_threshold: blurThreshold,
      similarity_threshold: similarityThreshold,
    }),
  });
  return parseFetchJson(res, "Failed to update thresholds.");
}

export async function fetchSessions() {
  const res = await fetch(`${API_BASE}/api/sessions`);
  return parseFetchJson(res, "Failed to load scan history.");
}

export async function fetchSessionById(sessionId) {
  const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`);
  return parseFetchJson(res, "Session not found.");
}

export async function confirmCleanup(
  sessionId,
  {
    photoIds,
    confirm = true,
    allowKeepOverride = false,
    deleteScope = "laptop_only",
    confirmPhoneDelete = false,
  }
) {
  const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/cleanup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      photo_ids: photoIds,
      confirm,
      allow_keep_override: allowKeepOverride,
      delete_scope: deleteScope,
      confirm_phone_delete: confirmPhoneDelete,
    }),
  });
  return parseFetchJson(res, "Cleanup failed.");
}

export async function fetchDevices() {
  const res = await fetchWithTimeout(`${API_BASE}/api/devices`, {}, 5000);
  return parseFetchJson(res, "Could not fetch connected devices.");
}

export function getExportCsvUrl(sessionId) {
  return `${API_BASE}/api/sessions/${sessionId}/export-csv`;
}

export async function getSchedule() {
  const res = await fetch(`${API_BASE}/api/schedule`);
  return parseFetchJson(res, "Could not load scan schedule.");
}

export async function saveSchedule(frequency) {
  const res = await fetch(`${API_BASE}/api/schedule`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ frequency }),
  });
  return parseFetchJson(res, "Could not save scan schedule.");
}

export async function createPhonePairing(deviceType = "android") {
  const port = window.location.port
    ? Number(window.location.port)
    : window.location.protocol === "https:"
    ? 443
    : 80;
  const res = await fetchWithTimeout(
    `${API_BASE}/api/phone/pair`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        device_type: deviceType,
        frontend_port: port,
        public_origin: window.location.origin,
      }),
    },
    8000
  );
  return parseFetchJson(res, "Could not generate QR pairing session.");
}

export async function getPhonePairingStatus(token, { fromPhone = false } = {}) {
  const suffix = fromPhone ? "?from_phone=true" : "";
  const res = await fetchWithTimeout(
    `${API_BASE}/api/phone/pair/${token}${suffix}`,
    {},
    5000
  );
  return parseFetchJson(res, "Pairing session expired or not found.");
}

export function uploadPhonePhotosWithProgress(
  token,
  files,
  { deviceId, deviceName, onProgress, onAbortReady } = {}
) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    const sourcePaths = [];
    files.forEach((file) => {
      formData.append("files", file, file.name);
      sourcePaths.push(file.webkitRelativePath || file.name);
    });
    if (deviceId) formData.append("device_id", deviceId);
    if (deviceName) formData.append("device_name", deviceName);
    formData.append("source_paths", JSON.stringify(sourcePaths));

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/api/phone/pair/${token}/upload`);

    if (typeof onAbortReady === "function") {
      onAbortReady(() => xhr.abort());
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        const pct = Math.min(92, Math.round((event.loaded / event.total) * 92));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      const rawText = xhr.responseText || "";
      let data = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          reject(new Error(`Server returned unexpected response (HTTP ${xhr.status}).`));
          return;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300 && data) {
        if (typeof onProgress === "function") onProgress(100);
        resolve(data);
        return;
      }

      const msg =
        typeof data?.detail === "string"
          ? data.detail
          : data?.detail?.message || `Upload failed (HTTP ${xhr.status}).`;
      const err = new Error(msg);
      err.details = data?.detail?.errors || [];
      reject(err);
    };

    xhr.onabort = () => {
      const abortErr = new Error("Upload was cancelled.");
      abortErr.isAborted = true;
      reject(abortErr);
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Could not reach your laptop. Check that both devices are on the same Wi-Fi network."
        )
      );
    };

    xhr.send(formData);
  });
}

export async function scanPhoneSyncedPhotos(
  token,
  { blurThreshold = 100, similarityThreshold = 10 } = {}
) {
  const res = await fetch(`${API_BASE}/api/phone/pair/${token}/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      blur_threshold: blurThreshold,
      similarity_threshold: similarityThreshold,
    }),
  });
  return parseFetchJson(res, "Could not start Smart Scan for synced phone photos.");
}

export async function revokePhonePairing(token) {
  const res = await fetch(`${API_BASE}/api/phone/pair/${token}`, {
    method: "DELETE",
  });
  return parseFetchJson(res, "Could not disconnect phone.");
}

export async function downloadSelectedPhotosZip(sessionId, photoIds) {
  const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/download-zip`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ photo_ids: photoIds }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || "Failed to generate ZIP archive.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `duplicatezero_selected_${sessionId}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function userRegister({ name, email, password }) {
  const res = await fetchWithTimeout(`${API_BASE}/api/user/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });
  return parseFetchJson(res, "Account registration failed.");
}

export async function userLogin({ email, password, rememberMe = false }) {
  const res = await fetchWithTimeout(`${API_BASE}/api/user/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      remember_me: Boolean(rememberMe),
    }),
  });
  return parseFetchJson(res, "Invalid email/username or password.");
}

export async function fetchUserMe(token) {
  const res = await fetchWithTimeout(`${API_BASE}/api/user/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-User-Token": token,
    },
  });
  return parseFetchJson(res, "User session expired.");
}

export async function userLogout(token) {
  if (!token) return { authenticated: false };
  const res = await fetchWithTimeout(`${API_BASE}/api/user/logout`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-User-Token": token,
    },
  });
  return parseFetchJson(res, "Logout failed.");
}

export async function adminLogin({ email, password, rememberMe = false }) {
  const res = await fetchWithTimeout(`${API_BASE}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      remember_me: Boolean(rememberMe),
    }),
  });
  return parseFetchJson(res, "Invalid admin credentials.");
}

export async function fetchAdminMe(token) {
  const res = await fetchWithTimeout(`${API_BASE}/api/admin/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Admin-Token": token,
    },
  });
  return parseFetchJson(res, "Admin session expired.");
}

export async function fetchAdminDashboard(token) {
  const res = await fetchWithTimeout(`${API_BASE}/api/admin/dashboard`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Admin-Token": token,
    },
  });
  return parseFetchJson(res, "Could not load Admin Dashboard data.");
}

export async function adminLogout(token) {
  if (!token) return { authenticated: false };
  const res = await fetchWithTimeout(`${API_BASE}/api/admin/logout`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Admin-Token": token,
    },
  });
  return parseFetchJson(res, "Logout failed.");
}

export async function addAdminUser(token, { name, email, role = "Photo Reviewer" }) {
  const res = await fetchWithTimeout(`${API_BASE}/api/admin/users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Admin-Token": token,
    },
    body: JSON.stringify({ name, email, role }),
  });
  return parseFetchJson(res, "Could not add user.");
}

export async function toggleAdminUser(token, email) {
  const res = await fetchWithTimeout(`${API_BASE}/api/admin/users/toggle`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Admin-Token": token,
    },
    body: JSON.stringify({ email }),
  });
  return parseFetchJson(res, "Could not update user status.");
}
