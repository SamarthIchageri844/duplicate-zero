import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  Images,
  CopyCheck,
  HardDrive,
  LogOut,
  RefreshCw,
  ScanLine,
  UserCheck,
  Users,
  UserPlus,
  Activity,
} from "lucide-react";
import PageHeader from "../components/PageHeader";
import { addAdminUser, fetchAdminDashboard, toggleAdminUser } from "../api";

export default function AdminDashboardPage({
  adminToken,
  adminProfile,
  onLogout,
  onGoToScan,
  onBack,
}) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState("Photo Reviewer");
  const [userMsg, setUserMsg] = useState("");

  const loadData = async () => {
    if (!adminToken) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchAdminDashboard(adminToken);
      setDashboard(data);
    } catch (err) {
      setError(err.message || "Could not fetch real dashboard metrics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [adminToken]);

  const handleAddUser = async (e) => {
    e.preventDefault();
    setUserMsg("");
    if (!newUserName.trim() || !newUserEmail.includes("@")) {
      setUserMsg("Enter a valid name and email address.");
      return;
    }
    try {
      await addAdminUser(adminToken, {
        name: newUserName.trim(),
        email: newUserEmail.trim(),
        role: newUserRole,
      });
      setNewUserName("");
      setNewUserEmail("");
      setUserMsg("User added cleanly.");
      await loadData();
    } catch (err) {
      setUserMsg(err.message || "Could not add user.");
    }
  };

  const handleToggleUser = async (email) => {
    try {
      await toggleAdminUser(adminToken, email);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const summary = dashboard?.summary || {
    total_registered_users: 1,
    sessions_count: 0,
    total_images_scanned: 0,
    total_exact_duplicates: 0,
    total_near_duplicates: 0,
    total_duplicates_detected: 0,
    total_blurry_images: 0,
    total_clear_images: 0,
    potential_recoverable_formatted: "0 B",
    total_space_freed_formatted: "0 B",
  };
  const recentScans = dashboard?.recent_activity || [];
  const registeredUsers = dashboard?.users || [];
  const userActivities = dashboard?.user_activities || [];
  const profile = dashboard?.admin || adminProfile || {};

  const kpis = [
    { label: "Total Registered Users", value: summary.total_registered_users, icon: Users },
    { label: "Total Photos Scanned", value: summary.total_images_scanned, icon: Images },
    { label: "Duplicate Photos Detected", value: summary.total_duplicates_detected, icon: CopyCheck },
    { label: "Storage Space Saved", value: summary.potential_recoverable_formatted, icon: HardDrive },
  ];

  const healthyCount = Math.max(
    0,
    summary.total_images_scanned -
      summary.total_duplicates_detected -
      summary.total_blurry_images
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-slide">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Admin Dashboard"
          subtitle="Registered users, scanned photos, duplicate detections, storage savings, and real system activity."
          onBack={onBack}
          backLabel="Back to Home"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-[#DDE5D3] bg-white px-4 py-2.5 text-xs font-bold text-[#526344] shadow-xs transition hover:bg-[#DDE5D3]/50 dark:border-[#343B31] dark:bg-[#252A23] dark:text-[#A8B69A]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={onGoToScan}
            className="inline-flex items-center gap-2 rounded-xl bg-[#526344] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#455638]"
          >
            <ScanLine className="h-3.5 w-3.5" />
            Open Photo Scanner
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Overview KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-2xl border border-[#DDE5D3] bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md dark:border-[#343B31] dark:bg-[#252A23]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#526344] dark:text-[#A8B69A]">
                  {item.label}
                </span>
                <Icon className="h-4 w-4 text-[#526344] dark:text-[#A8B69A]" />
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#242B1E] dark:text-[#F7F5EC]">
                {item.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Application Usage Statistics */}
          <div className="rounded-3xl border border-[#DDE5D3] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
            <h2 className="text-lg font-extrabold text-[#242B1E] dark:text-[#F7F5EC]">
              Application Usage Statistics
            </h2>
            <p className="mt-1 text-xs text-[#242B1E]/65 dark:text-[#A8B69A]">
              Live stats from completed scans ({summary.sessions_count} session(s),{" "}
              {summary.total_blurry_images} blurry photos found).
            </p>

            {summary.total_images_scanned === 0 ? (
              <div className="mt-4 rounded-2xl bg-[#F7F5E9] p-5 text-xs text-[#526344] dark:bg-[#1E231C] dark:text-[#A8B69A]">
                No photos have been scanned yet. Upload laptop or phone photos to see real analytics.
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {[
                  { label: "Sharp / Keep", count: healthyCount, color: "bg-[#526344]" },
                  { label: "Exact Duplicates", count: summary.total_exact_duplicates, color: "bg-amber-600" },
                  { label: "Near-Duplicates", count: summary.total_near_duplicates, color: "bg-sky-600" },
                  { label: "Blurry Images", count: summary.total_blurry_images, color: "bg-rose-600" },
                ].map((bar) => {
                  const pct =
                    summary.total_images_scanned > 0
                      ? Math.round((bar.count / summary.total_images_scanned) * 100)
                      : 0;
                  return (
                    <div key={bar.label}>
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span>{bar.label}</span>
                        <span>
                          {bar.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DDE5D3]/60 dark:bg-[#1E231C]">
                        <div
                          className={`h-full rounded-full ${bar.color}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Scan History */}
          <div className="rounded-3xl border border-[#DDE5D3] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
            <h2 className="text-lg font-extrabold text-[#242B1E] dark:text-[#F7F5EC]">
              Scan History
            </h2>
            {recentScans.length === 0 ? (
              <p className="mt-3 text-xs text-[#242B1E]/65 dark:text-[#E9E4D5]/70">
                No scan sessions recorded yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DDE5D3] text-[11px] uppercase text-[#526344] dark:border-[#343B31] dark:text-[#A8B69A]">
                      <th className="py-2 pr-3">Session</th>
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2 pr-3">Scanned</th>
                      <th className="py-2 pr-3">Exact Dup</th>
                      <th className="py-2 pr-3">Near Dup</th>
                      <th className="py-2 pr-3">Blurry</th>
                      <th className="py-2">Recoverable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentScans.map((row) => (
                      <tr
                        key={row.session_id}
                        className="border-b border-[#F7F5E9] dark:border-[#2F362C]"
                      >
                        <td className="py-2.5 pr-3 font-mono font-bold">{row.session_id}</td>
                        <td className="py-2.5 pr-3 capitalize">{row.source}</td>
                        <td className="py-2.5 pr-3">{row.total_photos}</td>
                        <td className="py-2.5 pr-3">{row.exact_duplicates}</td>
                        <td className="py-2.5 pr-3">{row.near_duplicates}</td>
                        <td className="py-2.5 pr-3">{row.blurry_photos}</td>
                        <td className="py-2.5 font-bold text-[#526344] dark:text-[#A8B69A]">
                          {row.potential_savings_formatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* User Management Section */}
          <div className="rounded-3xl border border-[#DDE5D3] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-[#526344] dark:text-[#A8B69A]" />
              <h2 className="text-lg font-extrabold text-[#242B1E] dark:text-[#F7F5EC]">
                User Management
              </h2>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DDE5D3] text-[11px] uppercase text-[#526344] dark:border-[#343B31] dark:text-[#A8B69A]">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {registeredUsers.map((u) => (
                    <tr
                      key={u.email}
                      className="border-b border-[#F7F5E9] dark:border-[#2F362C]"
                    >
                      <td className="py-2.5 pr-3 font-bold">{u.name}</td>
                      <td className="py-2.5 pr-3 font-mono">{u.email}</td>
                      <td className="py-2.5 pr-3">{u.role}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            u.status === "Active"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-zinc-200 text-zinc-700"
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-2.5">
                        {u.email !== profile.email && (
                          <button
                            type="button"
                            onClick={() => handleToggleUser(u.email)}
                            className="rounded-lg border border-[#DDE5D3] px-2.5 py-1 text-[11px] font-bold text-[#526344] hover:bg-[#F7F5E9]"
                          >
                            Toggle
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={handleAddUser} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                type="text"
                placeholder="Full Name"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 px-3 py-2 text-xs outline-none focus:border-[#526344]"
              />
              <input
                type="email"
                placeholder="user@example.com"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                className="rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 px-3 py-2 text-xs outline-none focus:border-[#526344]"
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value)}
                className="rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 px-3 py-2 text-xs outline-none focus:border-[#526344]"
              >
                <option>Photo Reviewer</option>
                <option>Analyst</option>
                <option>Viewer</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-[#526344] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#455638]"
              >
                Add User
              </button>
            </form>
            {userMsg && <p className="mt-2 text-xs font-semibold text-[#526344]">{userMsg}</p>}
          </div>
        </div>

        {/* Right: Admin Profile & Recent User Activities */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-3xl border border-[#DDE5D3] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DDE5D3] text-[#526344] dark:bg-[#31382E] dark:text-[#A8B69A]">
                <UserCheck className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#242B1E] dark:text-[#F7F5EC]">
                  Admin Profile
                </h2>
                <p className="text-xs text-[#526344] dark:text-[#A8B69A]">
                  {profile.role || "System Administrator"}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5 rounded-2xl bg-[#F7F5E9] p-4 text-xs dark:bg-[#1E231C]">
              <div className="flex justify-between gap-2">
                <span className="font-semibold opacity-70">Name</span>
                <span className="font-bold">{profile.name || "DuplicateZero Admin"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold opacity-70">Username</span>
                <span className="font-mono font-bold">{profile.username || "admin"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold opacity-70">Email</span>
                <span className="font-mono font-bold">{profile.email || "-"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold opacity-70">Space Freed</span>
                <span className="font-bold text-[#526344] dark:text-[#A8B69A]">
                  {summary.total_space_freed_formatted}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#DDE5D3]/50 px-3.5 py-2.5 text-[11px] font-semibold text-[#455638] dark:bg-[#2B3328] dark:text-[#A8B69A]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Authenticated via PBKDF2-SHA256</span>
            </div>
          </div>

          <div className="rounded-3xl border border-[#DDE5D3] bg-white p-6 shadow-xs dark:border-[#343B31] dark:bg-[#252A23]">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#526344] dark:text-[#A8B69A]" />
              <h2 className="text-base font-extrabold text-[#242B1E] dark:text-[#F7F5EC]">
                Recent User Activities
              </h2>
            </div>

            {userActivities.length === 0 ? (
              <p className="mt-3 text-xs opacity-65">No activity recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {userActivities.slice(0, 8).map((ev, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-[#F7F5E9] p-3 text-xs dark:bg-[#1E231C]"
                  >
                    <div className="flex items-center justify-between font-bold text-[#526344] dark:text-[#A8B69A]">
                      <span>{ev.action}</span>
                      <span className="text-[10px] opacity-70">{ev.actor}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] opacity-80">{ev.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
