import React, { useState } from "react";
import {
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  AlertCircle,
  Loader2,
  HelpCircle,
  Image as ImageIcon,
} from "lucide-react";
import logoUrl from "../assets/logo.svg";

export default function AdminLoginPage({ onLoginSuccess, onLoginSubmit }) {
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    if (!emailOrUsername.trim() || !password) {
      setErrorMessage("Please enter both your Admin Email / Username and Password.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await onLoginSubmit({
        email: emailOrUsername.trim(),
        password,
        rememberMe,
      });
      onLoginSuccess?.(data, rememberMe);
    } catch (err) {
      setErrorMessage(
        err?.message || "Invalid Email/Username or Password. Please verify your credentials."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[#F7F5E9] px-4 py-10 text-[#242B1E] dark:bg-[#1A1E18] dark:text-[#F7F5EC]"
      style={{ fontFamily: "'Poppins', sans-serif" }}
    >
      <div className="w-full max-w-md rounded-[26px] border border-[#E4DEC8] bg-white p-8 shadow-[0_20px_50px_rgba(82,99,68,0.14)] transition duration-200 hover:shadow-[0_24px_56px_rgba(69,86,56,0.18)] dark:border-[#343B31] dark:bg-[#222720] sm:p-10">
        {/* Logo & Brand */}
        <div className="flex flex-col items-center text-center">
          <img
            src={logoUrl}
            alt="DuplicateZero Logo"
            className="h-16 w-16 rounded-2xl border border-[#DDE5D3] bg-[#F7F5E9] p-1.5 shadow-sm"
          />
          <h1
            className="mt-3 text-3xl font-bold tracking-tight text-[#242B1E] dark:text-[#F7F5EC]"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            DuplicateZero
          </h1>
          <p
            className="mt-0.5 text-sm text-[#526344] dark:text-[#A8B69A]"
            style={{ fontFamily: "'Pacifico', cursive" }}
          >
            Smart Photo Cleaner &amp; Storage Optimizer
          </p>
        </div>

        {/* Welcome Back Calligraphy Card */}
        <div className="mt-5 flex items-center justify-between rounded-2xl border border-[#E4DEC8] bg-[#F7F5E9] px-4 py-3 dark:border-[#343B31] dark:bg-[#1E231C]">
          <div>
            <p
              className="text-3xl leading-none text-[#526344] dark:text-[#A8B69A]"
              style={{ fontFamily: "'Great Vibes', 'Pacifico', cursive" }}
            >
              Welcome Back
            </p>
            <p className="mt-1 text-xs font-medium text-[#455638] dark:text-[#E9E4D5]/80">
              Admin sign-in for photo cleaning &amp; storage control
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#526344]/10 text-[#526344] dark:bg-[#A8B69A]/15 dark:text-[#A8B69A]">
            <ImageIcon className="h-6 w-6" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="dz-admin-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526344] dark:text-[#A8B69A]"
            >
              Admin Email / Username
            </label>
            <input
              id="dz-admin-email"
              type="text"
              autoComplete="username"
              value={emailOrUsername}
              onChange={(e) => setEmailOrUsername(e.target.value)}
              placeholder="admin@duplicatezero.local or admin"
              className="w-full rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 px-4 py-3 text-sm text-[#242B1E] outline-none transition focus:border-[#526344] focus:bg-white focus:ring-2 focus:ring-[#526344]/20 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            />
          </div>

          <div>
            <label
              htmlFor="dz-admin-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526344] dark:text-[#A8B69A]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="dz-admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 py-3 pr-12 pl-4 text-sm text-[#242B1E] outline-none transition focus:border-[#526344] focus:bg-white focus:ring-2 focus:ring-[#526344]/20 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-[#526344] transition hover:bg-[#DDE5D3]/60 dark:text-[#A8B69A]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#242B1E]/80 dark:text-[#E9E4D5]/80">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded accent-[#526344]"
              />
              <span>Remember me</span>
            </label>

            <button
              type="button"
              onClick={() => setShowForgot((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#526344] hover:underline dark:text-[#A8B69A]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Forgot password?
            </button>
          </div>

          {showForgot && (
            <div className="rounded-xl border border-[#DDE5D3] bg-[#F7F5E9] p-3.5 text-[11px] leading-relaxed text-[#455638] dark:border-[#343B31] dark:bg-[#1E231C] dark:text-[#A8B69A]">
              <strong className="block">Reset Admin Password Locally:</strong>
              Passwords are stored as PBKDF2-HMAC-SHA256 hashes inside{" "}
              <code className="font-mono">backend/.admin_credentials.json</code> (never plain text).
              Run <code className="font-mono">hash_password()</code> in{" "}
              <code className="font-mono">backend/admin_auth.py</code> or set{" "}
              <code className="font-mono">DZ_ADMIN_PASSWORD_HASH</code> env var to rotate it.
            </div>
          )}

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#526344] px-5 py-3.5 text-sm font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-[#455638] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            <span>{submitting ? "Verifying..." : "Secure Admin Login"}</span>
          </button>
        </form>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-[#DDE5D3]/55 px-4 py-2.5 text-[11px] font-medium text-[#455638] dark:bg-[#2B3328] dark:text-[#A8B69A]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>PBKDF2-SHA256 secured • Local photo processing</span>
        </div>
      </div>
    </div>
  );
}
