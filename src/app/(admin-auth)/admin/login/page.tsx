"use client";
import { useState } from "react";
import { generateAdminOTP, verifyAdminOTPAndLogin } from "@/actions/auth";
import { ShieldAlert, Lock, ArrowRight, KeyRound, Eye, EyeOff, ArrowLeft } from "lucide-react";

export default function AdminLoginPage() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOTP, setShowOTP] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Only store short-lived server-signed preAuthToken after Step 1 (NEVER hold password across OTP step)
  const [preAuthToken, setPreAuthToken] = useState("");
  const [otpValue, setOtpValue] = useState("");

  async function handleInitialSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const formData = new FormData();
      formData.append("email", email.trim());
      formData.append("password", password);

      const res = await generateAdminOTP(formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success && res.preAuthToken) {
        setPreAuthToken(res.preAuthToken);
        setPassword(""); // Clear plaintext password from memory immediately after Step 1
        setSuccess(res.message || "2FA verification code dispatched.");
        setShowOTP(true);
      } else {
        setError("Unexpected authentication response.");
      }
    } catch {
      setError("Network error while verifying credentials. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOTPSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!preAuthToken) {
      setError("Session expired. Please re-enter your credentials.");
      setShowOTP(false);
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const formData = new FormData();
      formData.append("email", email.trim());
      formData.append("preAuthToken", preAuthToken);
      formData.append("otp", otpValue.trim());

      const res = await verifyAdminOTPAndLogin(formData);
      if (res?.error) {
        setError(res.error);
        setLoading(false);
      }
    } catch {
      setError("Network error during 2FA verification. Please try again.");
      setLoading(false);
    }
  }

  function handleBackToCredentials() {
    setShowOTP(false);
    setPreAuthToken("");
    setOtpValue("");
    setError("");
    setSuccess("");
  }

  return (
    <div className="max-w-md mx-auto mt-6 sm:mt-12 px-3 sm:px-4 w-full">
      <div className="clay-card p-5 sm:p-8 relative">
        <div className="flex justify-center mb-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl clay-navy flex items-center justify-center shadow-lg">
            <ShieldAlert className="w-7 h-7 sm:w-8 sm:h-8 text-amber-400" />
          </div>
        </div>

        <div className="text-center mb-6 space-y-1">
          <span className="clay-badge-amber text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block">
            Restricted Access
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2547]">Club Admin Portal</h2>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-bold text-center border border-red-200">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold text-center border border-emerald-200">
            {success}
          </div>
        )}

        {!showOTP ? (
          <form onSubmit={handleInitialSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-bold text-slate-700 mb-1 ml-1">
                Admin Email ID
              </label>
              <input
                id="admin-email"
                type="email"
                name="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="clay-input w-full px-4 py-3 text-base sm:text-sm"
                autoComplete="email"
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="block text-xs font-bold text-slate-700 mb-1 ml-1">
                Admin Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="clay-input w-full pl-4 pr-10 py-3 text-base sm:text-sm"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors p-0.5 cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="clay-btn-primary w-full py-3.5 mt-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              <span>{loading ? "Authenticating..." : "Request Access (2FA)"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleOTPSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-otp" className="block text-xs font-bold text-slate-700 mb-1 ml-1 text-center">
                Enter 6-Digit Verification Code
              </label>
              <input
                id="admin-otp"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                name="otp"
                required
                maxLength={6}
                value={otpValue}
                onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, ""))}
                autoComplete="one-time-code"
                className="clay-input w-full px-4 py-3 text-xl sm:text-2xl tracking-[0.4em] sm:tracking-[0.5em] text-center font-black text-blue-800"
                placeholder="------"
                autoFocus
              />
            </div>
            <button
              type="submit"
              disabled={loading || otpValue.length !== 6}
              className="clay-btn-primary w-full py-3.5 mt-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? "Verifying..." : "Verify & Enter Portal"}</span>
            </button>
            <button
              type="button"
              onClick={handleBackToCredentials}
              disabled={loading}
              className="w-full text-center text-xs font-bold text-slate-500 hover:text-slate-800 py-1.5 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Credentials</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
