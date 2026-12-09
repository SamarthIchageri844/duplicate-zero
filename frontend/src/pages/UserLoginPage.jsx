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
  UserPlus,
  Mail,
  ArrowLeft,
} from "lucide-react";
import logoUrl from "../assets/logo.svg";

/**
 * User login + account creation page for DuplicateZero.
 *
 * Mirrors the design language of AdminLoginPage (Poppins/Playfair Display/Pacifico
 * type tokens, #F7F5E9 studio background, rounded-xl glass cards, #526344 brand
 * green) while targeting end-user photo library access instead of system
 * administration.
 *
 * Supports two modes:
 *  - Login: existing email/username + password (toggle remember me, show password)
 *  - Create Account: name + email + password (min 8 chars) registration
 *
 * Accepts `onLoginSubmit({ email, password, rememberMe })` and
 * `onRegisterSubmit({ name, email, password })` callbacks, plus
 * `onLoginSuccess(data, rememberMe)` to finalise a session after either flow.
 */
export default function UserLoginPage({
  onLoginSubmit,
  onRegisterSubmit,
  onLoginSuccess,
}) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (mode === "login") {
      if (!emailOrUsername.trim() || !password) {
        setErrorMessage("Please enter both your Email / Username and Password.");
        return;
      }
    } else {
      if (!name.trim() || !emailOrUsername.trim() || !password || !confirmPassword) {
        setErrorMessage("Please fill in Name, Email, Password and Confirm Password.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Password and Confirm Password do not match.");
        return;
      }
      if (password.length < 8) {
        setErrorMessage("Password must be at least 8 characters long.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        const data = await onLoginSubmit({
          email: emailOrUsername.trim(),
          password,
          rememberMe,
        });
        onLoginSuccess?.(data, rememberMe);
      } else {
        const data = await onRegisterSubmit({
          name: name.trim(),
          email: emailOrUsername.trim(),
          password,
        });
        // Treat a successful registration as an immediate login session.
        onLoginSuccess?.(
          {
            authenticated: true,
            user: {
              email: data.email || emailOrUsername.trim(),
              username: (data.email || emailOrUsername.trim()).split("@")[0],
              name: data.name || name.trim(),
              role: "Photo Library User",
            },
          },
          rememberMe
        );
      }
    } catch (err) {
      setErrorMessage(
        err?.message ||
          (mode === "login"
            ? "Invalid Email/Username or Password. Please verify your credentials."
            : "Could not create account. Please try again.")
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
        {/* Back link to keep the page dismissible/navigable */}
        <button
          type="button"
          onClick={() => setMode("login")}
          aria-label="Back"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#526344] hover:text-[#35452D] dark:text-[#A8B69A] dark:hover:text-[#F7F5EC] lg:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back</span>
        </button>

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

        {/* Mode title card */}
        <div className="mt-5 flex items-center justify-between rounded-2xl border border-[#E4DEC8] bg-[#F7F5E9] px-4 py-3 dark:border-[#343B31] dark:bg-[#1E231C]">
          <div>
            <p
              className="text-3xl leading-none text-[#526344] dark:text-[#A8B69A]"
              style={{ fontFamily: "'Great Vibes', 'Pacifico', cursive" }}
            >
              {mode === "login" ? "Welcome Back" : "Create Account"}
            </p>
            <p className="mt-1 text-xs font-medium text-[#455638] dark:text-[#E9E4D5]/80">
              {mode === "login"
                ? "Sign in to your photo library"
                : "Join DuplicateZero and protect your shots"}
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#526344]/10 text-[#526344] dark:bg-[#A8B69A]/15 dark:text-[#A8B69A]">
            {mode === "login" ? (
              <Lock className="h-6 w-6" />
            ) : (
              <UserPlus className="h-6 w-6" />
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === "register" && (
            <div>
              <label
                htmlFor="dz-user-name"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526344] dark:text-[#A8B69A]"
              >
                Full Name
              </label>
              <input
                id="dz-user-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex Rivera"
                className="w-full rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 px-4 py-3 text-sm text-[#242B1E] outline-none transition focus:border-[#526344] focus:bg-white focus:ring-2 focus:ring-[#526344]/20 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="dz-user-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526344] dark:text-[#A8B69A]"
            >
              Email Address
            </label>
            <input
              id="dz-user-email"
              type="email"
              autoComplete={mode === "login" ? "username" : "email"}
              value={emailOrUsername}
              onChange={(e) => setEmailOrUsername(e.target.value)}
              placeholder={
                mode === "login"
                  ? "you@email.com or username"
                  : "you@email.com"
              }
              className="w-full rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 px-4 py-3 text-sm text-[#242B1E] outline-none transition focus:border-[#526344] focus:bg-white focus:ring-2 focus:ring-[#526344]/20 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
            />
          </div>

          <div>
            <label
              htmlFor="dz-user-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526344] dark:text-[#A8B69A]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="dz-user-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "login"
                    ? "Enter your password"
                    : "Min. 8 characters"
                }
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

          {mode === "register" && (
            <div>
              <label
                htmlFor="dz-user-confirm-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526344] dark:text-[#A8B69A]"
              >
                Confirm Password
              </label>
              <input
                id="dz-user-confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your password"
                className="w-full rounded-xl border border-[#DDE5D3] bg-[#F7F5E9]/60 py-3 pr-12 pl-4 text-sm text-[#242B1E] outline-none transition focus:border-[#526344] focus:bg-white focus:ring-2 focus:ring-[#526344]/20 dark:border-[#3A4336] dark:bg-[#1E231C] dark:text-[#F7F5EC]"
              />
            </div>
          )}

          {mode === "login" && (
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
                onClick={() => setMode("register")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#526344] hover:underline dark:text-[#A8B69A]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                New to DuplicateZero? Create account
              </button>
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
            ) : mode === "login" ? (
              <LogIn className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>
              {submitting
                ? mode === "login"
                  ? "Signing in..."
                  : "Creating account..."
                : mode === "login"
                ? "Secure Sign In"
                : "Create Account"}
            </span>
          </button>

          {mode === "register" && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#526344]/70 dark:text-[#A8B69A]/70">
                Already have an account?
              </span>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#526344] hover:underline dark:text-[#A8B69A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Sign in
              </button>
            </div>
          )}
        </form>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-[#DDE5D3]/55 px-4 py-2.5 text-[11px] font-medium text-[#455638] dark:bg-[#2B3328] dark:text-[#A8B69A]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            PBKDF2-SHA256 secured • Local photo processing
          </span>
        </div>
      </div>
    </div>
  );
}
