"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { 
  BellRing, 
  X, 
  Loader2, 
  ShieldCheck, 
  Download, 
  Smartphone, 
  Sparkles, 
  CheckCircle2, 
  ChevronRight,
  Zap,
  ArrowRight,
  Check
} from "lucide-react";

export default function PushSubscriber() {
  const { data: session } = useSession();
  
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  // PWA Install Prompt State
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Check if dismissed recently (3-day cooldown to prevent annoyance)
    try {
      const dismissedUntil = localStorage.getItem("cb_hub_dismissed_until");
      if (dismissedUntil && Number(dismissedUntil) > Date.now()) {
        setDismissed(true);
      }
    } catch {}

    // 2. Check if running in standalone mode (already installed PWA)
    const standaloneMode = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
    if (standaloneMode) {
      setIsStandalone(true);
    }

    // 3. Detect iOS device
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);

    // 4. Listen for PWA beforeinstallprompt event
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    // 5. Service Worker & Push Manager Check + Cross-User Binding Sync
    if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
      setIsSupported(true);
      navigator.serviceWorker.register("/sw.js")
        .then((registration) => registration.pushManager.getSubscription())
        .then(async (sub) => {
          if (sub) {
            setIsSubscribed(true);
            // Re-bind endpoint to current logged-in user so shared PCs don't send User A's alerts
            if (session?.user?.id) {
              await fetch("/api/push/subscribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(sub),
              }).catch(() => {});
            }
          }
        })
        .catch((err) => {
          console.warn("[Push] Service Worker check deferred:", err);
        });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [session?.user?.id]);

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const handleSubscribe = async () => {
    if (!session?.user) {
      alert("Please log in to link live push notifications directly to your account.");
      return;
    }

    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      alert("Push notifications require a supported browser or Home Screen Web App on iOS.");
      return;
    }

    setLoading(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        alert("Please enable notification permissions in your browser to receive real-time candidate & event alerts.");
        setLoading(false);
        return;
      }

      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidPublicKey) {
        alert("Notification Notice: Public VAPID key is not configured in this environment.");
        setLoading(false);
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
      });

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription)
      });

      if (response.ok) {
        setIsSubscribed(true);
        setIsExpanded(false);
      } else {
        const errData = await response.json().catch(() => ({}));
        alert(`Failed to save alert subscription: ${errData.error || "Server error"}`);
      }
    } catch (error: any) {
      console.error("[Push] Subscription failed:", error);
      const isBrave = typeof navigator !== "undefined" && ((navigator as any).brave !== undefined);
      const errorMsg = error?.message || String(error);

      if (isBrave || errorMsg.includes("push service error") || error?.name === "AbortError") {
        alert(
          "Brave Browser Notice:\n\n" +
          "Brave blocks push messaging by default.\n" +
          "1. Open brave://settings/privacy\n" +
          "2. Enable 'Use Google services for push messaging'\n" +
          "3. Relaunch Brave to enable alerts."
        );
      } else {
        alert(`Unable to register alerts: ${errorMsg}`);
      }
    }
    setLoading(false);
  };

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsStandalone(true);
        setDeferredPrompt(null);
        setIsExpanded(false);
      }
    } else if (isIOS) {
      alert(
        "📱 To Install CyberKrisp on iPhone / iPad:\n\n" +
        "1. Tap the Share button (⎋) at the bottom of Safari\n" +
        "2. Scroll down and tap 'Add to Home Screen' (➕)\n" +
        "3. Tap 'Add' in the top right. Launch directly from your home screen!"
      );
    } else {
      alert("In your browser menu (⋮ or ⋯), click 'Install App' or 'Add to Home Screen' to install CyberKrisp.");
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      // 3-day cooldown
      const expireTime = Date.now() + 3 * 24 * 60 * 60 * 1000;
      localStorage.setItem("cb_hub_dismissed_until", expireTime.toString());
    } catch {}
  };

  // If dismissed or if user already has BOTH push enabled and standalone app running, do not render
  if (dismissed || (isSubscribed && isStandalone)) return null;
  // If not supported at all, do not render
  if (!isSupported && !deferredPrompt && !isIOS) return null;

  return (
    <div className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-[90] animate-in slide-in-from-bottom-5 fade-in duration-500">
      
      {!isExpanded ? (
        /* ================= COLLAPSED MICRO-CAPSULE (Ultra-sleek & non-intrusive) ================= */
        <div 
          onClick={() => setIsExpanded(true)}
          className="clay-card bg-white/95 backdrop-blur-md px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full border-2 border-white/95 shadow-[0_12px_28px_rgba(15,37,71,0.14)] flex items-center gap-2.5 sm:gap-3 cursor-pointer hover:scale-105 active:scale-95 transition-all group"
          role="button"
          tabIndex={0}
        >
          {/* Glowing Live Radar Dot */}
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          
          <div className="flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 group-hover:rotate-12 transition-transform" />
            <span className="text-xs font-black text-[#0F2547] tracking-tight">
              {!isSubscribed ? "Priority Alerts" : "Install App"}
            </span>
          </div>

          <span className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shadow-xs flex items-center gap-0.5">
            Tap <ChevronRight className="w-3 h-3" />
          </span>

          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDismiss();
            }}
            className="text-slate-400 hover:text-slate-700 p-1 -mr-1 rounded-full transition-colors cursor-pointer"
            aria-label="Dismiss alert widget"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ) : (
        /* ================= EXPANDED ACTION SHEET (High-converting, claymorphic) ================= */
        <div className="clay-card bg-white/95 backdrop-blur-md p-5 sm:p-6 rounded-[28px] border-2 border-white/95 shadow-[0_20px_50px_rgba(15,37,71,0.22)] w-[92vw] max-w-[360px] sm:max-w-[390px] animate-in zoom-in-95 fade-in duration-300 relative space-y-4">
          
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
                <Sparkles className="w-4 h-4 text-amber-300" />
              </div>
              <div>
                <h4 className="text-sm font-black text-[#0F2547] leading-tight">Club Dispatcher</h4>
                <p className="text-[10px] font-bold text-slate-400">1-Tap Experience & Real-Time Sync</p>
              </div>
            </div>
            <button
              onClick={() => setIsExpanded(false)}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full transition-colors cursor-pointer"
              aria-label="Collapse"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Action 1: Push Notifications */}
          {!isSubscribed && (
            <div className="clay-inset p-3.5 rounded-2xl space-y-2.5 border border-blue-100/60 bg-blue-50/40">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-black text-[#0F2547]">Instant Shortlist Alerts</span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                Get alerted the second your interview round is shortlisted or live event attendance codes drop.
              </p>
              {session?.user ? (
                <button
                  onClick={handleSubscribe}
                  disabled={loading}
                  className="clay-btn-primary w-full py-2.5 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Zap className="w-3.5 h-3.5 text-amber-300" /> Enable Alerts (1-Click)</>}
                </button>
              ) : (
                <Link
                  href="/login"
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 text-center transition-colors"
                >
                  Login to Link Alerts <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>
          )}

          {/* Action 2: PWA Install App */}
          {!isStandalone && (
            <div className="clay-inset p-3.5 rounded-2xl space-y-2.5 border border-indigo-100/60 bg-indigo-50/40">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="text-xs font-black text-[#0F2547]">Add App to Home Screen</span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                1-tap direct launch from phone or desktop. Offline cache, zero browser address bar, and under 1MB storage.
              </p>
              <button
                onClick={handleInstallApp}
                className="w-full bg-[#0F2547] hover:bg-[#1A365D] text-white py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-300" />
                {isIOS ? "How to Install (iOS)" : "Install App (1-Click)"}
              </button>
            </div>
          )}

          {/* Dismiss Footer */}
          <div className="text-center pt-1">
            <button
              onClick={handleDismiss}
              className="text-[10px] font-extrabold text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              Don&apos;t show again for 3 days
            </button>
          </div>

        </div>
      )}

    </div>
  );
}
