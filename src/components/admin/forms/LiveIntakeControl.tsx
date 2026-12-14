"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  PlusCircle,
  Trash2,
  FolderKanban,
  Globe,
  Lock,
  PenTool,
  Play,
  PlugZap,
  Plug,
  Database,
  Search,
  Layers,
  QrCode,
  Copy,
  Check,
  X,
} from "lucide-react";
import type { FormItem } from "./types";

interface LiveIntakeControlProps {
  forms: FormItem[];
  isAdmin: boolean;
  loading: string;
  onCreateNewForm: () => void;
  onToggleActiveStatus: (formId: string, currentStatus: boolean) => void;
  onToggleExecVaultAccess: (formId: string, currentAccess: boolean) => void;
  onJumpToBuilder: (formId: string) => void;
  onQuickPreview: (formId: string) => void;
  onOpenFormVault?: (formId: string) => void;
  onPlugForm: (formId: string) => void;
  onUnplugForm: (formId: string) => void;
  onDeleteForm: (formId: string, formTitle: string) => void;
}

export default function LiveIntakeControl({
  forms,
  isAdmin,
  loading,
  onCreateNewForm,
  onToggleActiveStatus,
  onToggleExecVaultAccess,
  onJumpToBuilder,
  onQuickPreview,
  onOpenFormVault,
  onPlugForm,
  onUnplugForm,
  onDeleteForm,
}: LiveIntakeControlProps) {
  const [filterMode, setFilterMode] = useState<"ALL" | "LIVE" | "HIDDEN" | "MASTER">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [shareForm, setShareForm] = useState<FormItem | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const stats = useMemo(() => {
    let liveCount = 0;
    let totalResponses = 0;
    for (const f of forms) {
      if (f.isActive) liveCount++;
      totalResponses += f._count?.responses ?? 0;
    }
    return { totalForms: forms.length, liveCount, totalResponses };
  }, [forms]);

  const filteredForms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return forms.filter((f) => {
      if (filterMode === "LIVE" && !f.isActive) return false;
      if (filterMode === "HIDDEN" && f.isActive) return false;
      if (filterMode === "MASTER" && !f.isMaster) return false;
      if (q) {
        return (
          f.title.toLowerCase().includes(q) ||
          (f.description || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [forms, filterMode, searchQuery]);

  return (
    <div className="space-y-5 pb-8">
      {/* Compact Metrics Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="saas-card p-3.5 sm:p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">Total Forms</span>
            <strong className="text-lg sm:text-xl font-black text-[#0F2547] leading-none">{stats.totalForms}</strong>
          </div>
        </div>
        <div className="saas-card p-3.5 sm:p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">Live Portals</span>
            <strong className="text-lg sm:text-xl font-black text-emerald-700 leading-none">{stats.liveCount}</strong>
          </div>
        </div>
        <div className="saas-card p-3.5 sm:p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 border border-purple-200/70 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">Responses</span>
            <strong className="text-lg sm:text-xl font-black text-[#0F2547] leading-none">{stats.totalResponses}</strong>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="saas-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { key: "ALL", label: "All Portals" },
              { key: "LIVE", label: "Live Only" },
              { key: "HIDDEN", label: "Hidden" },
              { key: "MASTER", label: "Core Queue" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilterMode(item.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                filterMode === item.key
                  ? "bg-[#0F2547] text-white"
                  : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search form portals..."
              className="w-full pl-8 pr-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={onCreateNewForm}
            className="clay-btn-primary px-4 py-2 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>New Form</span>
          </button>
        </div>
      </div>

      {/* Portal Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
        {filteredForms.map((form) => {
          const isUnsavedDraft = form.id.startsWith("new_");
          const responseCount = form._count?.responses ?? 0;

          return (
            <motion.div
              key={form.id}
              whileHover={{ y: -2 }}
              className={`saas-card p-5 flex flex-col justify-between transition-shadow hover:shadow-md ${
                form.isMaster ? "ring-1 ring-amber-400/60 bg-gradient-to-br from-amber-50/30 via-white to-white" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {form.isMaster ? (
                      <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
                        <PlugZap className="w-3 h-3 text-amber-600" /> Core Queue
                      </span>
                    ) : form.formMode === "EVENT" ? (
                      <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        Event Portal
                      </span>
                    ) : (
                      <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                        Standard
                      </span>
                    )}

                    {form.isActive ? (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> LIVE
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                        HIDDEN
                      </span>
                    )}
                  </div>

                  <span className="text-[10px] font-bold text-slate-500 bg-slate-50 border border-slate-200/80 px-2.5 py-0.5 rounded-full">
                    {form.questions.length} Qs
                  </span>
                </div>

                <h3 className="text-base font-black text-[#0F2547] leading-snug truncate" title={form.title}>
                  {form.title}
                </h3>
                <p className="text-xs text-slate-500 font-medium line-clamp-2 mt-1 min-h-[32px]">
                  {form.description || "No description provided for this intake."}
                </p>

                {isUnsavedDraft ? (
                  <div className="p-3.5 rounded-2xl border border-amber-200/80 bg-amber-50/40 mt-4 text-center">
                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">Unsaved Local Draft</p>
                    <p className="text-[10px] font-medium text-amber-700 mt-0.5">
                      Publish inside Form Studio to unlock portal switches.
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/70 space-y-3 mt-4">
                    {/* Tactile Switch: Portal Status */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-blue-600" />
                        <span>Student Intake</span>
                      </span>
                      {isAdmin ? (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={form.isActive}
                          aria-label={`Toggle student intake for ${form.title}`}
                          onClick={() => onToggleActiveStatus(form.id, form.isActive)}
                          disabled={loading.startsWith("toggle")}
                          className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                            form.isActive ? "bg-emerald-500" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              form.isActive ? "translate-x-5" : "translate-x-1"
                            }`}
                          />
                        </button>
                      ) : (
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${form.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                          {form.isActive ? "LIVE" : "OFF"}
                        </span>
                      )}
                    </div>

                    {/* Tactile Switch: Exec Vault Access */}
                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                        <span>Executive Vault</span>
                      </span>
                      {isAdmin ? (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={form.execVaultAccess}
                          aria-label={`Toggle executive vault access for ${form.title}`}
                          onClick={() => onToggleExecVaultAccess(form.id, form.execVaultAccess)}
                          disabled={loading.startsWith("toggle")}
                          className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                            form.execVaultAccess ? "bg-blue-600" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              form.execVaultAccess ? "translate-x-5" : "translate-x-1"
                            }`}
                          />
                        </button>
                      ) : (
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${form.execVaultAccess ? "bg-blue-100 text-blue-800" : "bg-slate-200 text-slate-600"}`}>
                          {form.execVaultAccess ? "UNLOCKED" : "LOCKED"}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-1.5 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onJumpToBuilder(form.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-slate-200/80 text-[11px] font-bold text-slate-700 hover:text-blue-700 flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <PenTool className="w-3 h-3 text-blue-600" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickPreview(form.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200/80 text-[11px] font-bold text-slate-700 hover:text-emerald-700 flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Play className="w-3 h-3 text-emerald-600" />
                    <span>Preview</span>
                  </button>
                  {onOpenFormVault && !isUnsavedDraft && (isAdmin || form.execVaultAccess) && (
                    <button
                      type="button"
                      onClick={() => onOpenFormVault(form.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-blue-50/80 hover:bg-blue-100 border border-blue-200/80 text-[11px] font-black text-blue-700 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Database className="w-3 h-3" />
                      <span>Vault ({responseCount})</span>
                    </button>
                  )}
                  {!isUnsavedDraft && (
                    <button
                      type="button"
                      onClick={() => {
                        setShareForm(form);
                        setCopiedShareLink(false);
                      }}
                      title="Share direct portal link & QR poster"
                      className="p-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200/80 text-slate-600 hover:text-indigo-700 cursor-pointer transition-colors"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {!isUnsavedDraft && isAdmin && (
                    form.isMaster ? (
                      <button
                        type="button"
                        onClick={() => onUnplugForm(form.id)}
                        disabled={loading.startsWith("plug")}
                        className="px-2.5 py-1.5 text-[10px] font-black uppercase text-amber-800 bg-amber-100/90 border border-amber-300 rounded-xl flex items-center gap-1 hover:bg-red-50 hover:text-red-700 hover:border-red-300 transition-colors cursor-pointer"
                      >
                        <PlugZap className="w-3 h-3" />
                        <span>{loading === `plug_${form.id}` ? "..." : "Unplug"}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPlugForm(form.id)}
                        disabled={loading.startsWith("plug")}
                        className="px-2.5 py-1.5 text-[10px] font-bold text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded-xl flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Plug className="w-3 h-3 text-blue-600" />
                        <span>{loading === `plug_${form.id}` ? "..." : "Plug"}</span>
                      </button>
                    )
                  )}

                  {isAdmin && !form.isMaster && (
                    <button
                      type="button"
                      onClick={() => onDeleteForm(form.id, form.title)}
                      disabled={loading.startsWith("delete")}
                      aria-label={`Delete ${form.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {filteredForms.length === 0 && (
        <div className="text-center py-14 saas-card border-2 border-dashed border-slate-300 text-slate-400 space-y-3">
          <FolderKanban className="w-10 h-10 mx-auto opacity-40 text-blue-500" />
          <h3 className="font-extrabold text-sm text-[#0F2547]">No matching portals found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">Adjust your filter or create a brand-new registration portal.</p>
          <button type="button" onClick={onCreateNewForm} className="clay-btn-primary px-5 py-2 text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
            <PlusCircle className="w-4 h-4" /> Create Form
          </button>
        </div>
      )}

      {/* FORM SHARE & QR POSTER MODAL */}
      <AnimatePresence>
        {shareForm && (() => {
          const shareUrl =
            typeof window !== "undefined"
              ? `${window.location.origin}/dashboard?apply=${shareForm.id}`
              : `/dashboard?apply=${shareForm.id}`;
          return (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Share Portal QR & Link"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShareForm(null)}
              className="fixed inset-0 z-[120] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 8 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-5 text-center"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 text-left">
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-blue-600">Direct Application QR</span>
                    <h3 className="text-base font-black text-[#0F2547] truncate">{shareForm.title}</h3>
                  </div>
                  <button type="button" onClick={() => setShareForm(null)} className="p-1.5 rounded-xl bg-slate-100 text-slate-600 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="inline-flex p-5 rounded-3xl bg-slate-50 border border-slate-200 mx-auto">
                  <QRCodeSVG value={shareUrl} size={184} level="H" includeMargin={false} />
                </div>

                <p className="text-[11px] font-semibold text-slate-500">
                  Students scanning this QR code are routed straight into this form after login.
                </p>

                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 bg-transparent text-[11px] font-mono font-bold text-slate-700 outline-none px-2 truncate"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(shareUrl);
                        setCopiedShareLink(true);
                        setTimeout(() => setCopiedShareLink(false), 2000);
                      } catch {}
                    }}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedShareLink ? "Copied" : "Copy Link"}</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
