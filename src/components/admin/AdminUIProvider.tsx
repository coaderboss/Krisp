"use client";

import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import { MotionConfig, AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertTriangle, Info, X, ShieldAlert } from "lucide-react";

export type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: string;
  text: string;
  type: ToastType;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
}

interface AdminUIContextValue {
  notify: (text: string, type?: ToastType) => void;
  confirmDialog: (options: ConfirmOptions) => Promise<boolean>;
}

const AdminUIContext = createContext<AdminUIContextValue | null>(null);

/**
 * Graceful hook: uses the Admin workspace toast stack + Confirmation modal when inside AdminUIProvider,
 * or falls back cleanly when components (e.g. SettingsTab) mount in Executive Dashboard.
 */
export function useAdminUI(fallbackNotify?: (text: string, type?: "success" | "error") => void) {
  const ctx = useContext(AdminUIContext);

  const notify = useCallback(
    (text: string, type: ToastType = "success") => {
      if (ctx) {
        ctx.notify(text, type);
      } else if (fallbackNotify) {
        fallbackNotify(text, type === "error" ? "error" : "success");
      }
    },
    [ctx, fallbackNotify]
  );

  const confirmDialog = useCallback(
    (options: ConfirmOptions): Promise<boolean> => {
      if (ctx) return ctx.confirmDialog(options);
      if (typeof window !== "undefined") {
        return Promise.resolve(window.confirm(`${options.title}\n\n${options.description}`));
      }
      return Promise.resolve(false);
    },
    [ctx]
  );

  return { notify, confirmDialog, hasProvider: Boolean(ctx) };
}

export default function AdminUIProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const seqRef = useRef(0);

  const [pendingConfirm, setPendingConfirm] = useState<{
    options: ConfirmOptions;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const dismissToast = useCallback((id: string) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, type: ToastType = "success") => {
      seqRef.current += 1;
      const id = `toast_${seqRef.current}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
      timersRef.current.set(id, timer);
    },
    []
  );

  const confirmDialog = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setPendingConfirm({ options, resolve });
    });
  }, []);

  const handleConfirmChoice = useCallback(
    (accepted: boolean) => {
      if (!pendingConfirm) return;
      pendingConfirm.resolve(accepted);
      setPendingConfirm(null);
    },
    [pendingConfirm]
  );

  useEffect(() => {
    if (!pendingConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleConfirmChoice(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleConfirmChoice, pendingConfirm]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AdminUIContext.Provider value={{ notify, confirmDialog }}>
        {children}

        {/* TOP-RIGHT SONNER-STYLE TOAST STACK */}
        <div
          aria-live="polite"
          className="fixed top-4 right-4 z-[150] flex flex-col gap-2.5 w-[min(92vw,390px)] pointer-events-none"
        >
          <AnimatePresence initial={false}>
            {toasts.map((toast) => (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: -14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 380, damping: 28 }}
                className={`pointer-events-auto rounded-2xl border px-4 py-3.5 shadow-xl backdrop-blur-md flex items-start gap-3 ${
                  toast.type === "error"
                    ? "bg-white/95 border-red-200 text-red-900 shadow-red-500/10"
                    : toast.type === "info"
                    ? "bg-white/95 border-blue-200 text-slate-900 shadow-blue-500/10"
                    : "bg-white/95 border-emerald-200 text-slate-900 shadow-emerald-500/10"
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                    toast.type === "error"
                      ? "bg-red-50 text-red-600"
                      : toast.type === "info"
                      ? "bg-blue-50 text-blue-600"
                      : "bg-emerald-50 text-emerald-600"
                  }`}
                >
                  {toast.type === "error" ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : toast.type === "info" ? (
                    <Info className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                </div>
                <p className="text-xs font-bold leading-snug flex-1 pt-0.5">{toast.text}</p>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* GLOBAL ACCESSIBLE CONFIRMATION MODAL */}
        <AnimatePresence>
          {pendingConfirm && (
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="admin-confirm-title"
              aria-describedby="admin-confirm-desc"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => handleConfirmChoice(false)}
              className="fixed inset-0 z-[160] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 6 }}
                transition={{ type: "spring", stiffness: 380, damping: 28 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white rounded-3xl border border-slate-200/90 shadow-2xl p-6 space-y-5"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                      pendingConfirm.options.tone === "danger"
                        ? "bg-red-50 text-red-600 border-red-200"
                        : pendingConfirm.options.tone === "warning"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-blue-50 text-blue-600 border-blue-200"
                    }`}
                  >
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 id="admin-confirm-title" className="text-base font-black text-[#0F2547]">
                      {pendingConfirm.options.title}
                    </h3>
                    <p id="admin-confirm-desc" className="text-xs font-medium text-slate-600 leading-relaxed">
                      {pendingConfirm.options.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleConfirmChoice(false)}
                    className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  >
                    {pendingConfirm.options.cancelLabel || "Cancel"}
                  </button>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => handleConfirmChoice(true)}
                    className={`px-5 py-2.5 text-xs font-black rounded-xl text-white shadow-md transition-all cursor-pointer ${
                      pendingConfirm.options.tone === "danger"
                        ? "bg-red-600 hover:bg-red-700 shadow-red-500/20"
                        : pendingConfirm.options.tone === "warning"
                        ? "bg-amber-600 hover:bg-amber-700 shadow-amber-500/20"
                        : "bg-blue-600 hover:bg-blue-700 shadow-blue-500/20"
                    }`}
                  >
                    {pendingConfirm.options.confirmLabel || "Confirm"}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </AdminUIContext.Provider>
    </MotionConfig>
  );
}
