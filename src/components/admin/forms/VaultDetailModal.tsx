"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Download,
  Link as LinkIcon,
  MessageSquare,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { isSafeInlineDataUri, sanitizeExternalUrl } from "@/lib/sanitize";
import type { ReviewerEvaluation, TagColorValue, VaultRow } from "./types";

interface VaultDetailModalProps {
  rows: VaultRow[];
  selectedIndex: number | null;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number | null>>;
  submissionTags: Record<string, TagColorValue>;
  reviews?: Record<string, ReviewerEvaluation>;
  parsedByRowId: Map<string, Record<string, unknown>>;
  onToggleTag: (submissionId: string, color: TagColorValue) => void;
  onSaveReview?: (submissionId: string, score: number | null, note: string) => Promise<void>;
  isAdmin?: boolean;
  onNudge?: (row: VaultRow) => void;
  onReattempt?: (row: VaultRow) => void;
}

export default function VaultDetailModal({
  rows,
  selectedIndex,
  setSelectedIndex,
  submissionTags,
  reviews = {},
  parsedByRowId,
  onToggleTag,
  onSaveReview,
  isAdmin = false,
  onNudge,
  onReattempt,
}: VaultDetailModalProps) {
  const totalCount = rows.length;
  const currentRes = selectedIndex !== null ? rows[selectedIndex] : undefined;
  const currentReview = currentRes ? reviews[currentRes.id] : undefined;

  const [scoreDraft, setScoreDraft] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    const revScore = currentReview?.score ?? null;
    const revNote = currentReview?.note ?? "";
    queueMicrotask(() => {
      setScoreDraft(revScore);
      setNoteDraft(revNote);
    });
  }, [currentRes?.id, currentReview?.note, currentReview?.score]);

  useEffect(() => {
    if (selectedIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      const isTyping = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
      if (e.key === "ArrowLeft" && !isTyping) {
        setSelectedIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
      } else if (e.key === "ArrowRight" && !isTyping) {
        setSelectedIndex((prev) => (prev !== null && prev < totalCount - 1 ? prev + 1 : prev));
      } else if (e.key === "Escape") {
        setSelectedIndex(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIndex, setSelectedIndex, totalCount]);

  const hasPrev = selectedIndex !== null && selectedIndex > 0;
  const hasNext = selectedIndex !== null && selectedIndex < totalCount - 1;
  const parsedData = currentRes ? parsedByRowId.get(currentRes.id) || {} : {};

  const validEntries = Object.entries(parsedData).filter(
    ([k, v]) => !k.startsWith("$ACTION_") && v !== null && v !== ""
  );

  const initials = currentRes?.name
    ? currentRes.name.trim().split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase()
    : "U";

  const handleSaveEvaluation = async () => {
    if (!currentRes || !onSaveReview) return;
    setSavingNote(true);
    try {
      await onSaveReview(currentRes.id, scoreDraft, noteDraft);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <AnimatePresence>
      {selectedIndex !== null && currentRes && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Applicant Submission Inspector"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setSelectedIndex(null)}
          className="fixed inset-0 z-[120] flex items-end sm:items-stretch sm:justify-end bg-slate-900/45 backdrop-blur-xs"
        >
          <motion.div
            initial={{ y: "100%", x: 0 }}
            animate={{ y: 0, x: 0 }}
            exit={{ y: "100%", x: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg md:max-w-xl bg-white rounded-t-3xl sm:rounded-none sm:rounded-l-3xl shadow-2xl border-t sm:border-l border-slate-200 max-h-[92vh] sm:max-h-full sm:h-full flex flex-col overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>

            <div className="p-4 sm:p-6 border-b border-slate-100 bg-gradient-to-b from-slate-50/70 to-white space-y-3 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-black uppercase text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                        {selectedIndex + 1} / {totalCount}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">Applied {currentRes.date}</span>
                      {currentRes.hasIntegritySeal ? (
                        currentRes.integrityVerified ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ShieldCheck className="w-3 h-3" /> HMAC-SHA256 Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                            <ShieldAlert className="w-3 h-3" /> Integrity Mismatch
                          </span>
                        )
                      ) : (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                          Legacy Record
                        </span>
                      )}
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-[#0F2547] truncate mt-0.5">{currentRes.name}</h3>
                    <p className="text-xs text-slate-500 font-medium truncate">{currentRes.email}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedIndex(null)}
                  aria-label="Close Inspector"
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {(currentRes.user?.rollNumber || currentRes.user?.department || currentRes.user?.college) && (
                <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                  {currentRes.user.rollNumber && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80">
                      Roll: {currentRes.user.rollNumber}
                    </span>
                  )}
                  {currentRes.user.department && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80">
                      {currentRes.user.department}
                    </span>
                  )}
                  {currentRes.user.college && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/80 truncate max-w-[200px]">
                      {currentRes.user.college}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">My Tag:</span>
                <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => onToggleTag(currentRes.id, "GREEN")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      submissionTags[currentRes.id] === "GREEN" ? "bg-emerald-500 text-white shadow-xs" : "text-emerald-700 hover:bg-emerald-50"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-current" /> Shortlist
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleTag(currentRes.id, "YELLOW")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      submissionTags[currentRes.id] === "YELLOW" ? "bg-amber-500 text-white shadow-xs" : "text-amber-700 hover:bg-amber-50"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-current" /> Review
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleTag(currentRes.id, "RED")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      submissionTags[currentRes.id] === "RED" ? "bg-rose-500 text-white shadow-xs" : "text-rose-700 hover:bg-rose-50"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-current" /> Flag
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 bg-slate-50/50">
              {/* PRIVATE REVIEWER RUBRIC & NOTE CARD */}
              {onSaveReview && (
                <div className="bg-white p-4 rounded-2xl border border-blue-200/80 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" /> Private Evaluation (Visible Only To You)
                    </span>
                    {scoreDraft !== null && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        Score: {scoreDraft}/10
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: 10 }).map((_, idx) => {
                      const val = idx + 1;
                      const active = scoreDraft === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setScoreDraft(active ? null : val)}
                          className={`w-7 h-7 rounded-lg text-xs font-black border cursor-pointer transition-colors ${
                            active
                              ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300"
                          }`}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Add private screening notes, strengths, or follow-up points..."
                    className="w-full bg-slate-50/80 border border-slate-200 rounded-xl p-2.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 resize-none"
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveEvaluation}
                      disabled={savingNote}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingNote ? "Saving..." : "Save Evaluation"}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* SUBMITTED ANSWERS */}
              <div className="space-y-3">
                {validEntries.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 font-bold text-xs">
                    No additional form fields submitted.
                  </div>
                ) : (
                  validEntries.map(([key, value], idx) => {
                    const strVal = typeof value === "string" ? value : "";
                    const safeLinkUrl = strVal ? sanitizeExternalUrl(strVal, { allowRelativeUploadPath: true }) : null;
                    return (
                      <div key={idx} className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">{key}</span>
                        {safeLinkUrl ? (
                          <a href={safeLinkUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1.5">
                            <LinkIcon className="w-3.5 h-3.5" /> Open Attached Document
                          </a>
                        ) : strVal && isSafeInlineDataUri(strVal) ? (
                          <a href={strVal} download={`Upload_${currentRes.name}`} className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1.5">
                            <Download className="w-3.5 h-3.5" /> Download Attachment
                          </a>
                        ) : (
                          <p className="text-xs sm:text-sm font-bold text-[#0F2547] whitespace-pre-wrap break-words leading-relaxed">
                            {Array.isArray(value) ? (
                              <span className="inline-flex flex-wrap gap-1.5 mt-0.5">
                                {value.map((v, vIdx) => (
                                  <span key={vIdx} className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-lg text-xs">
                                    {String(v)}
                                  </span>
                                ))}
                              </span>
                            ) : (
                              String(value)
                            )}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="p-3.5 sm:p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev))}
                  disabled={!hasPrev}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndex((prev) => (prev !== null && prev < totalCount - 1 ? prev + 1 : prev))}
                  disabled={!hasNext}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1 disabled:opacity-30 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {isAdmin && (onNudge || onReattempt) && (
                <div className="flex items-center gap-1.5">
                  {onNudge && (
                    <button
                      type="button"
                      onClick={() => onNudge(currentRes)}
                      className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" /> Nudge
                    </button>
                  )}
                  {onReattempt && (
                    <button
                      type="button"
                      onClick={() => onReattempt(currentRes)}
                      className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reattempt
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
