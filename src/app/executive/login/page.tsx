"use client";

import { useState, useEffect } from "react";
import { 
  registerExecutive, 
  checkVerificationStatus, 
  generateExecutiveOTP, 
  verifyExecutiveOTPAndLogin,
  requestExecutivePasswordReset,
  verifyExecutiveOTPAndResetPassword
} from "@/actions/executive";
import { 
  ShieldAlert, 
  User, 
  Mail, 
  Lock, 
  Hash, 
  Loader2, 
  CheckCircle, 
  ArrowRight, 
  ShieldCheck, 
  KeyRound,
  CheckCircle2,
  ArrowLeft,
  Eye,
  EyeOff
} from "lucide-react";
import Link from "next/link";

export default function ExecutivePortal() {
  const [isFlipped, setIsFlipped] = useState(false);

  // --- LOGIN STATES ---
  const [loginStep, setLoginStep] = useState<"CREDENTIALS" | "OTP">("CREDENTIALS");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginSuccess, setLoginSuccess] = useState("");
  const [loginCreds, setLoginCreds] = useState({ name: "", email: "", password: "" });
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // --- RESET PASSWORD STATES ---
  const [isResetMode, setIsResetMode] = useState(false);
  const [resetStep, setResetStep] = useState<"REQUEST" | "VERIFY">("REQUEST");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetData, setResetData] = useState({
    name: "",
    email: "",
    otp: "",
    password: "",
    confirmPassword: ""
  });

  const getPasswordStrength = (p: string) => {
    let score = 0;
    if (p.length >= 8) score++;
    if (/[A-Z]/.test(p) && /[0-9]/.test(p)) score++;
    if (/[!@#$%^&*]/.test(p)) score++;
    return score;
  };

  const strength = getPasswordStrength(resetData.password);
  const strengthColors = ["bg-slate-200", "bg-red-500", "bg-amber-500", "bg-emerald-500"];
  const strengthLabels = ["Very Weak", "Weak", "Fair", "Strong"];

  function handleOpenReset() {
    setIsResetMode(true);
    setResetStep("REQUEST");
    setResetError("");
    setResetSuccess("");
    setLoginError("");
    setLoginSuccess("");
    setResetData({
      name: loginCreds.name,
      email: loginCreds.email,
      otp: "",
      password: "",
      confirmPassword: ""
    });
  }

  function handleCloseReset() {
    setIsResetMode(false);
    setResetStep("REQUEST");
    setResetError("");
    setResetSuccess("");
  }

  async function handleResetRequestSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResetLoading(true);
    setResetError("");
    setResetSuccess("");

    const formData = new FormData();
    formData.append("name", resetData.name);
    formData.append("email", resetData.email);

    const res = await requestExecutivePasswordReset(formData);
    if (res?.error) {
      setResetError(res.error);
    } else {
      setResetSuccess(res?.message || "Verification code dispatched to your email.");
      setResetStep("VERIFY");
    }
    setResetLoading(false);
  }

  async function handleResetVerifySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (resetData.password !== resetData.confirmPassword) {
      setResetError("Passwords do not match. Please verify your input.");
      return;
    }
    if (strength < 2) {
      setResetError("Password is too weak. Must include 1 uppercase letter, 1 number, and 1 special character (!@#$%^&*).");
      return;
    }

    setResetLoading(true);
    setResetError("");
    setResetSuccess("");

    const formData = new FormData();
    formData.append("email", resetData.email);
    formData.append("otp", resetData.otp);
    formData.append("password", resetData.password);
    formData.append("confirmPassword", resetData.confirmPassword);

    const res = await verifyExecutiveOTPAndResetPassword(formData);
    if (res?.error) {
      setResetError(res.error);
      setResetLoading(false);
    } else {
      setLoginCreds(prev => ({ ...prev, email: resetData.email, password: "" }));
      setLoginSuccess(res?.message || "Password updated successfully! Please log in.");
      setLoginError("");
      setIsResetMode(false);
      setLoginStep("CREDENTIALS");
      setResetLoading(false);
    }
  }

  // --- REGISTRATION STATES ---
  const [regStep, setRegStep] = useState<"FORM" | "VERIFYING" | "PENDING_ADMIN">("FORM");
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Registration Polling Effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (regStep === "VERIFYING" && registeredEmail) {
      interval = setInterval(async () => {
        const res = await checkVerificationStatus(registeredEmail);
        if (res.verified) {
          setRegStep("PENDING_ADMIN");
          clearInterval(interval);
        }
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [regStep, registeredEmail]);

  // --- HANDLERS ---
  async function handleLoginSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginLoading(true); setLoginError(""); setLoginSuccess("");

    const formData = new FormData();
    formData.append("name", loginCreds.name);
    formData.append("email", loginCreds.email);
    formData.append("password", loginCreds.password);

    const res = await generateExecutiveOTP(formData);
    if (res?.error) {
      setLoginError(res.error);
    } else {
      setLoginSuccess(res?.message || "OTP Sent!");
      setLoginStep("OTP");
    }
    setLoginLoading(false);
  }

  async function handleOTPSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginLoading(true); setLoginError("");

    const formData = new FormData(e.currentTarget);
    formData.append("email", loginCreds.email);
    formData.append("password", loginCreds.password);

    const res = await verifyExecutiveOTPAndLogin(formData);
    if (res?.error) {
      setLoginError(res.error);
      setLoginLoading(false);
    }
  }

  async function handleRegSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRegLoading(true); setRegError("");

    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    
    const res = await registerExecutive(formData);
    if (res.error) {
      setRegError(res.error);
      setRegLoading(false);
    } else {
      setRegisteredEmail(email);
      setRegStep("VERIFYING");
    }
  }

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-3 sm:p-4 bg-transparent perspective-[2000px] w-full overflow-x-hidden">
      
      {/* THE 3D FLIP CONTAINER */}
      <div className={`relative w-full max-w-md transition-transform duration-700 [transform-style:preserve-3d] ${isFlipped ? '[transform:rotateY(180deg)]' : ''}`}>
        
        {/* ================= FRONT SIDE (LOGIN & PASSWORD RECOVERY) ================= */}
        <div className={`absolute inset-0 w-full h-full clay-card p-5 sm:p-8 [backface-visibility:hidden] flex flex-col justify-center overflow-y-auto ${isFlipped ? 'pointer-events-none' : ''}`}>
          
          {!isResetMode ? (
            <div className="animate-in fade-in duration-300">
              <div className="text-center mb-5 sm:mb-6 space-y-1">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl clay-navy flex items-center justify-center shadow-lg mx-auto mb-3 sm:mb-4">
                  <ShieldCheck className="w-7 h-7 sm:w-8 sm:h-8 text-blue-400" />
                </div>
                <span className="clay-badge-blue text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block">
                  Core Team Access
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2547]">Executive Login</h2>
              </div>

              {loginError && <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-bold text-center border border-red-200 animate-in fade-in">{loginError}</div>}
              {loginSuccess && <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold text-center border border-emerald-200 animate-in fade-in">{loginSuccess}</div>}

              {loginStep === "CREDENTIALS" ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">Exact Full Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                      <input type="text" required value={loginCreds.name} onChange={e => setLoginCreds({...loginCreds, name: e.target.value})} className="clay-input w-full pl-10 pr-4 py-3 text-base sm:text-sm" placeholder="Your Name" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">Registered Email</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                      <input type="email" required value={loginCreds.email} onChange={e => setLoginCreds({...loginCreds, email: e.target.value})} className="clay-input w-full pl-10 pr-4 py-3 text-base sm:text-sm" placeholder="student@csjmu.ac.in" />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1 ml-1">
                      <label className="block text-xs font-bold text-slate-700">Password</label>
                      <button 
                        type="button" 
                        onClick={handleOpenReset} 
                        className="text-[11px] font-extrabold text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
                      >
                        Forgot?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                      <input 
                        type={showLoginPassword ? "text" : "password"} 
                        required 
                        value={loginCreds.password} 
                        onChange={e => setLoginCreds({...loginCreds, password: e.target.value})} 
                        className="clay-input w-full pl-10 pr-10 py-3 text-base sm:text-sm" 
                        placeholder="••••••••" 
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors p-0.5 cursor-pointer"
                        aria-label={showLoginPassword ? "Hide password" : "Show password"}
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button type="submit" disabled={loginLoading} className="clay-btn-primary w-full py-3.5 mt-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                    {loginLoading ? "Authenticating..." : "Request OTP"} <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleOTPSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 ml-1 text-center">Enter 6-Digit OTP</label>
                    <input type="text" name="otp" required maxLength={6} autoComplete="one-time-code" className="clay-input w-full px-4 py-3 text-xl sm:text-2xl tracking-[0.4em] sm:tracking-[0.5em] text-center font-black text-blue-800" placeholder="------" autoFocus />
                  </div>
                  <button type="submit" disabled={loginLoading} className="clay-btn-primary w-full py-3.5 mt-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                    <KeyRound className="w-4 h-4" /> {loginLoading ? "Verifying..." : "Verify & Login"}
                  </button>
                  <button type="button" onClick={() => setLoginStep("CREDENTIALS")} className="w-full text-center text-xs font-bold text-slate-500 hover:text-slate-700 mt-2">
                    ⬅ Back to Credentials
                  </button>
                </form>
              )}

              <div className="mt-6 sm:mt-8 pt-4 border-t border-slate-200/80 text-center">
                <p className="text-xs text-slate-500 font-medium">Don&apos;t have executive access?</p>
                <button type="button" onClick={() => setIsFlipped(true)} className="text-xs font-extrabold text-blue-600 hover:text-blue-800 transition-colors mt-1">
                  Apply for Core Team ➔
                </button>
              </div>
            </div>
          ) : (
            <div className="animate-in fade-in duration-300">
              <div className="text-center mb-5 sm:mb-6 space-y-1">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl clay-navy flex items-center justify-center shadow-lg mx-auto mb-3 sm:mb-4">
                  <KeyRound className="w-7 h-7 sm:w-8 sm:h-8 text-amber-400" />
                </div>
                <span className="bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block">
                  Account Recovery
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2547]">
                  {resetStep === "REQUEST" ? "Reset Password" : "Set New Password"}
                </h2>
              </div>

              {resetError && <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-bold text-center border border-red-200 animate-in fade-in">{resetError}</div>}
              {resetSuccess && <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold text-center border border-emerald-200 animate-in fade-in">{resetSuccess}</div>}

              {resetStep === "REQUEST" ? (
                <form onSubmit={handleResetRequestSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">Exact Full Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                      <input type="text" required value={resetData.name} onChange={e => setResetData({...resetData, name: e.target.value})} className="clay-input w-full pl-10 pr-4 py-3 text-base sm:text-sm" placeholder="Your Name" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">Registered Email</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                      <input type="email" required value={resetData.email} onChange={e => setResetData({...resetData, email: e.target.value})} className="clay-input w-full pl-10 pr-4 py-3 text-base sm:text-sm" placeholder="student@csjmu.ac.in" />
                    </div>
                  </div>
                  <button type="submit" disabled={resetLoading} className="clay-btn-primary w-full py-3.5 mt-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                    {resetLoading ? "Sending OTP..." : "Request Reset OTP"} <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetVerifySubmit} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 ml-1 text-center">Enter 6-Digit Code</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={resetData.otp}
                      onChange={e => setResetData({...resetData, otp: e.target.value.replace(/\D/g, "")})}
                      className="clay-input w-full px-3 py-2 sm:py-2.5 text-lg sm:text-xl tracking-[0.4em] text-center font-black text-blue-800"
                      placeholder="------"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 ml-1">New Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                      <input
                        type={showResetPassword ? "text" : "password"}
                        required
                        maxLength={25}
                        value={resetData.password}
                        onChange={e => setResetData({...resetData, password: e.target.value})}
                        className="clay-input w-full pl-10 pr-10 py-2 sm:py-2.5 text-base sm:text-sm"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPassword(!showResetPassword)}
                        className="absolute right-3 top-2.5 sm:top-3 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors p-0.5 cursor-pointer"
                        aria-label={showResetPassword ? "Hide password" : "Show password"}
                      >
                        {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {resetData.password.length > 0 && (
                      <div className="mt-1.5 px-1 animate-in fade-in">
                        <div className="flex gap-1.5 h-1.5">
                          <div className={`flex-1 rounded-full transition-colors duration-300 ${strength >= 1 ? strengthColors[strength] : 'bg-slate-200'}`}></div>
                          <div className={`flex-1 rounded-full transition-colors duration-300 ${strength >= 2 ? strengthColors[strength] : 'bg-slate-200'}`}></div>
                          <div className={`flex-1 rounded-full transition-colors duration-300 ${strength >= 3 ? strengthColors[strength] : 'bg-slate-200'}`}></div>
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className={`text-[10px] font-bold ${strength < 2 ? 'text-red-500' : strength === 2 ? 'text-amber-500' : 'text-emerald-500'}`}>
                            {strengthLabels[strength]}
                          </span>
                          <span className="text-[9px] text-slate-400 font-medium">8-25 chars, 1 uppercase, 1 special, 1 number</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 ml-1">Confirm New Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        maxLength={25}
                        value={resetData.confirmPassword}
                        onChange={e => setResetData({...resetData, confirmPassword: e.target.value})}
                        className={`clay-input w-full pl-10 pr-10 py-2 sm:py-2.5 text-base sm:text-sm ${
                          resetData.confirmPassword && resetData.password !== resetData.confirmPassword ? "border-red-400 bg-red-50/50" : ""
                        }`}
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-2.5 sm:top-3 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors p-0.5 cursor-pointer"
                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button type="submit" disabled={resetLoading} className="clay-btn-primary w-full py-3 mt-1 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                    {resetLoading ? "Updating..." : "Update Password & Return"} <CheckCircle2 className="w-4 h-4" />
                  </button>
                </form>
              )}

              <div className="mt-5 pt-3 border-t border-slate-200/80 text-center">
                <button type="button" onClick={handleCloseReset} className="text-xs font-extrabold text-blue-600 hover:text-blue-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer">
                  <ArrowLeft className="w-3.5 h-3.5" /> Return to Login
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ================= BACK SIDE (REGISTRATION) ================= */}
        {/* We use relative here to give the flip container its actual height */}
        <div className={`relative w-full clay-card p-5 sm:p-8 [backface-visibility:hidden] [transform:rotateY(180deg)] ${!isFlipped ? 'pointer-events-none' : ''}`}>
          
          {regStep === "FORM" && (
            <div>
              <div className="text-center mb-5 sm:mb-6 space-y-1">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl clay-navy flex items-center justify-center shadow-lg mx-auto mb-3 sm:mb-4">
                  <ShieldAlert className="w-7 h-7 sm:w-8 sm:h-8 text-amber-400" />
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2547]">Apply for Executive</h2>
              </div>

              {regError && <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-bold text-center border border-red-200">{regError}</div>}

              <form onSubmit={handleRegSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                    <input type="text" name="name" required className="clay-input w-full pl-10 pr-4 py-3 text-base sm:text-sm" placeholder="John Doe" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">University Roll Number</label>
                  <div className="relative">
                    <Hash className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                    <input type="text" name="rollNumber" required className="clay-input w-full pl-10 pr-4 py-3 text-base sm:text-sm" placeholder="e.g. 2100456..." />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                    <input type="email" name="email" required className="clay-input w-full pl-10 pr-4 py-3 text-base sm:text-sm" placeholder="student@csjmu.ac.in" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">Create Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                    <input 
                      type={showRegPassword ? "text" : "password"} 
                      name="password" 
                      required 
                      minLength={6} 
                      className="clay-input w-full pl-10 pr-10 py-3 text-base sm:text-sm" 
                      placeholder="••••••••" 
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors p-0.5 cursor-pointer"
                      aria-label={showRegPassword ? "Hide password" : "Show password"}
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={regLoading} className="clay-btn-primary w-full py-3.5 mt-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                  {regLoading ? "Processing..." : "Create Identity"} <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {regStep === "VERIFYING" && (
            <div className="py-12 text-center flex flex-col items-center">
              <div className="relative w-24 h-24 mb-6">
                <div className="absolute inset-0 border-4 border-blue-100 rounded-full"></div>
                <div className="absolute inset-0 border-4 border-blue-600 rounded-full border-t-transparent animate-spin"></div>
                <Mail className="w-8 h-8 text-blue-600 absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
              </div>
              <h2 className="text-xl font-extrabold text-[#0F2547] mb-2">Awaiting Verification</h2>
              <p className="text-sm text-slate-500 font-medium px-4">
                We sent a verification link to <strong>{registeredEmail}</strong>. 
                Please open your email and click the link to continue.
              </p>
            </div>
          )}

          {regStep === "PENDING_ADMIN" && (
            <div className="py-12 text-center">
              <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-5 shadow-inner">
                <CheckCircle className="w-10 h-10" />
              </div>
              <h2 className="text-2xl font-extrabold text-[#0F2547] mb-2">Verification Complete!</h2>
              <div className="clay-inset p-4 rounded-xl bg-amber-50/50 border border-amber-100 mb-6">
                <p className="text-sm text-slate-600 font-medium">
                  Your request has been forwarded to the Supreme Admin. You will receive an email once approved.
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-slate-200/80 text-center">
            <p className="text-xs text-slate-500 font-medium">Already have executive access?</p>
            <button type="button" onClick={() => setIsFlipped(false)} className="text-xs font-extrabold text-blue-600 hover:text-blue-800 transition-colors mt-1">
              ⬅ Return to Login
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}