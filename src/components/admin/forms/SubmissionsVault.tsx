"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAdminUI } from "@/components/admin/AdminUIProvider";
import {
  Trash2,
  CheckSquare,
  Download,
  Eye,
  FolderKanban,
  ChevronLeft,
  ChevronRight,
  Link as LinkIcon,
  PlugZap,
  RotateCcw,
  Bell,
  Tag,
  Search,
  FileSpreadsheet,
  X,
  RefreshCw,
  BarChart3,
  Table2,
  Mail,
  Send,
} from "lucide-react";
import {
  getVaultSubmissions,
  getUserSubmissionTags,
  allowReattempt,
  deleteVaultEntry,
  sendDirectEmail,
  sendMassEmails,
  toggleSubmissionTag,
  batchTagSubmissions,
  saveSubmissionReviewNote,
} from "@/actions/admin";
import { getFormAnalytics } from "@/actions/settings";
import { isSafeInlineDataUri, sanitizeExternalUrl } from "@/lib/sanitize";
import {
  EMAIL_PRESET_OPTIONS,
  analyzeSpamRisk,
  type EmailTemplatePreset,
} from "@/lib/emailTemplates";
import ExportStudioModal from "./ExportStudioModal";
import VaultDetailModal from "./VaultDetailModal";
import type {
  ExportScope,
  FormItem,
  ReviewerEvaluation,
  TagColorValue,
  TagFilterValue,
  VaultRow,
  VaultTagCounts,
} from "./types";

interface SubmissionsVaultProps {
  allowedVaultForms: FormItem[];
  vaultFormId: string;
  setVaultFormId: (id: string) => void;
  isAdmin: boolean;
  notify: (text: string, type?: "success" | "error") => void;
  onDecrementFormCount: (formId: string) => void;
}

interface VaultFormAnalyticsData {
  formTitle: string;
  totalResponses: number;
  maxSubmissions: number | null;
  statusCounts: Record<string, number>;
  tagCounts: { GREEN: number; YELLOW: number; RED: number; UNTAGGED: number };
  timeline14d: { date: string; label: string; count: number }[];
  questionBreakdowns: {
    questionId: string;
    fieldLabel: string;
    fieldType: string;
    totalVotes: number;
    buckets: { option: string; count: number }[];
  }[];
}

const VAULT_PAGE_SIZE = 15;

export default function SubmissionsVault({
  allowedVaultForms,
  vaultFormId,
  setVaultFormId,
  isAdmin,
  notify,
  onDecrementFormCount,
}: SubmissionsVaultProps) {
  const { confirmDialog } = useAdminUI(notify);
  const vaultFormConfig = useMemo(
    () => allowedVaultForms.find((f) => f.id === vaultFormId) || allowedVaultForms[0],
    [allowedVaultForms, vaultFormId]
  );
  const effectiveVaultId = vaultFormConfig?.id || vaultFormId;
  const pinnedFields = useMemo(
    () => (vaultFormConfig?.questions || []).filter((f) => f.isHighlighted),
    [vaultFormConfig]
  );

  // Server-paginated state
  const [rows, setRows] = useState<VaultRow[]>([]);
  const [submissionTags, setSubmissionTags] = useState<Record<string, TagColorValue>>({});
  const [reviews, setReviews] = useState<Record<string, ReviewerEvaluation>>({});
  const [tagCounts, setTagCounts] = useState<VaultTagCounts>({ ALL: 0, GREEN: 0, YELLOW: 0, RED: 0, UNTAGGED: 0 });
  const [vaultPage, setVaultPage] = useState(1);
  const [totalFilteredCount, setTotalFilteredCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isVaultLoading, setIsVaultLoading] = useState(false);

  // Filter & Selection UI
  const [tagFilter, setTagFilter] = useState<TagFilterValue>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedSubmissions, setSelectedSubmissions] = useState<Set<string>>(() => new Set());
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [activeTagPopoverId, setActiveTagPopoverId] = useState<string | null>(null);
  const [selectedResponseIndex, setSelectedResponseIndex] = useState<number | null>(null);

  // Export Studio, Batch Mail & Analytics
  const [vaultViewMode, setVaultViewMode] = useState<"RECORDS" | "ANALYTICS">("RECORDS");
  const [analyticsData, setAnalyticsData] = useState<VaultFormAnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [isExportStudioOpen, setIsExportStudioOpen] = useState(false);
  const [isBatchMailOpen, setIsBatchMailOpen] = useState(false);
  const [batchMailPreset, setBatchMailPreset] = useState<EmailTemplatePreset>("ANNOUNCEMENT");
  const [batchMailSubject, setBatchMailSubject] = useState("Update from CyberKrisp Club");
  const [batchMailBody, setBatchMailBody] = useState("Hello {{name}},\n\nThank you for your application! Here is an important update regarding your submission.");
  const [sendingBatchMail, setSendingBatchMail] = useState(false);
  const [exportScope, setExportScope] = useState<ExportScope>("SELECTED");
  const [exportColumns, setExportColumns] = useState<Record<string, boolean>>({});
  const [batchTagging, setBatchTagging] = useState(false);
  const [busyRowActions, setBusyRowActions] = useState<Set<string>>(() => new Set());

  const loadAnalytics = useCallback(async () => {
    if (!effectiveVaultId) return;
    setAnalyticsLoading(true);
    try {
      const res = await getFormAnalytics(effectiveVaultId);
      if (res?.success && res.data) {
        setAnalyticsData(res.data);
      } else if (res?.error) {
        notify(res.error, "error");
      }
    } catch {
      notify("Failed to load form analytics.", "error");
    } finally {
      setAnalyticsLoading(false);
    }
  }, [effectiveVaultId, notify]);

  useEffect(() => {
    if (vaultViewMode !== "ANALYTICS") return;
    let active = true;
    queueMicrotask(() => {
      if (active) loadAnalytics();
    });
    return () => {
      active = false;
    };
  }, [vaultViewMode, loadAnalytics]);

  useEffect(() => {
    const closePopover = () => setActiveTagPopoverId(null);
    window.addEventListener("click", closePopover);
    return () => window.removeEventListener("click", closePopover);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setVaultPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Reset export columns when form changes
  useEffect(() => {
    const baseCols: Record<string, boolean> = {
      col_name: true,
      col_email: true,
      col_rollNumber: false,
      col_department: false,
      col_college: false,
      col_tag: false,
      col_date: false,
      col_topic: false,
    };
    for (const q of vaultFormConfig?.questions || []) {
      baseCols[`q_${q.id}`] = false;
    }
    queueMicrotask(() => setExportColumns(baseCols));
  }, [vaultFormConfig]);

  const fetchVaultPage = useCallback(async () => {
    if (!effectiveVaultId) return;
    setIsVaultLoading(true);
    try {
      const res = await getVaultSubmissions(effectiveVaultId, {
        page: vaultPage,
        pageSize: VAULT_PAGE_SIZE,
        search: debouncedSearch,
        tagFilter,
      });
      if (res?.success && res.data) {
        setRows(res.data as VaultRow[]);
        if (res.tags) {
          setSubmissionTags((prev) => ({ ...prev, ...res.tags }));
        }
        if ("reviews" in res && res.reviews) {
          setReviews((prev) => ({ ...prev, ...(res.reviews as Record<string, ReviewerEvaluation>) }));
        }
        if (res.meta) {
          setTotalFilteredCount(res.meta.totalFilteredCount);
          setTotalPages(res.meta.totalPages);
          setTagCounts(res.meta.tagCounts);
        }
        setSelectedResponseIndex(null);
      } else if (res?.error) {
        notify(res.error, "error");
      }
    } catch {
      notify("Failed to load Submissions Vault.", "error");
    } finally {
      setIsVaultLoading(false);
    }
  }, [debouncedSearch, effectiveVaultId, notify, tagFilter, vaultPage]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) fetchVaultPage();
    });
    return () => {
      active = false;
    };
  }, [fetchVaultPage]);

  // O(N) memoized JSON parse map for current page rows
  const parsedByRowId = useMemo(() => {
    const map = new Map<string, Record<string, unknown>>();
    for (const r of rows) {
      try {
        const parsed: unknown = typeof r.dynamicData === "string" ? JSON.parse(r.dynamicData) : r.dynamicData;
        map.set(r.id, parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {});
      } catch {
        map.set(r.id, {});
      }
    }
    return map;
  }, [rows]);

  const allOnPageSelected = rows.length > 0 && rows.every((r) => selectedSubmissions.has(r.id));
  const someOnPageSelected = rows.some((r) => selectedSubmissions.has(r.id));

  const toggleSelectRow = (id: string) => {
    setSelectedSubmissions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    setSelectedSubmissions((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.add(r.id));
      return next;
    });
  };

  const clearSelection = () => setSelectedSubmissions(new Set());

  const handleToggleTag = async (submissionId: string, color: TagColorValue) => {
    const current = submissionTags[submissionId];
    const target = current === color ? "CLEAR" : color;

    setSubmissionTags((prev) => {
      const next = { ...prev };
      if (target === "CLEAR") delete next[submissionId];
      else next[submissionId] = target;
      return next;
    });

    try {
      const res = await toggleSubmissionTag(submissionId, target);
      if (res?.success) {
        // Keep server tag counts & current filter accurate without jarring reset
        await fetchVaultPage();
      } else {
        notify(res?.error || "Failed to update markup tag.", "error");
        setSubmissionTags((prev) => {
          const next = { ...prev };
          if (current) next[submissionId] = current;
          else delete next[submissionId];
          return next;
        });
      }
    } catch {
      notify("Network error updating markup tag.", "error");
      setSubmissionTags((prev) => {
        const next = { ...prev };
        if (current) next[submissionId] = current;
        else delete next[submissionId];
        return next;
      });
    }
  };

  const handleBatchTag = async (color: TagColorValue | "CLEAR") => {
    const ids = Array.from(selectedSubmissions);
    if (ids.length === 0) return;

    setBatchTagging(true);
    setSubmissionTags((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        if (color === "CLEAR") delete next[id];
        else next[id] = color;
      });
      return next;
    });

    try {
      const res = await batchTagSubmissions(ids, color);
      if (res?.success) {
        notify(`Applied ${color === "CLEAR" ? "Clear" : color} tag to ${ids.length} candidate(s).`, "success");
        await fetchVaultPage();
      } else {
        notify(res?.error || "Failed to batch tag submissions.", "error");
        const ref = await getUserSubmissionTags(rows.map((r) => r.id));
        if (ref?.success && ref.data) setSubmissionTags((prev) => ({ ...prev, ...ref.data }));
      }
    } catch {
      notify("Network error while batch tagging.", "error");
    } finally {
      setBatchTagging(false);
    }
  };

  const addBusy = (key: string) => setBusyRowActions((prev) => new Set(prev).add(key));
  const removeBusy = (key: string) =>
    setBusyRowActions((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });

  const handleVaultNudge = async (res: VaultRow) => {
    const ok = await confirmDialog({
      title: "Send Reminder Nudge?",
      description: `Send an official email nudge to ${res.name || res.email}?`,
      confirmLabel: "Send Nudge",
      tone: "primary",
    });
    if (!ok) return;
    const key = `nudge_${res.id}`;
    addBusy(key);
    try {
      const plainNudgeBody = `Hello ${res.name || "Applicant"},\n\nThis is a quick reminder from the CyberKrisp Club team (UIET, CSJM University) regarding your recent application in the portal.\n\nPlease log in to your student dashboard to review any pending updates or schedule details.`;
      const response = await sendDirectEmail(
        res.email,
        "Reminder regarding your CyberKrisp Club application",
        plainNudgeBody,
        {
          preset: "REMINDER_NUDGE",
          badgeText: "Application Reminder",
          ctaLabel: "Open Student Portal",
        }
      );
      if (response?.success) notify("Nudge email sent successfully.", "success");
      else notify(response?.error || "Failed to send nudge.", "error");
    } catch {
      notify("Network error sending nudge email.", "error");
    } finally {
      removeBusy(key);
    }
  };

  const handleVaultReattempt = async (res: VaultRow) => {
    const ok = await confirmDialog({
      title: "Unlock Reattempt?",
      description: "This will clear the student's current submission and allow them to submit again.",
      confirmLabel: "Allow Reattempt",
      tone: "warning",
    });
    if (!ok) return;
    const key = `reattempt_${res.id}`;
    addBusy(key);
    try {
      const response = await allowReattempt(res.id, res.formId === "master");
      if (response?.success) {
        notify(response.message || "Reattempt allowed.", "success");
        setSelectedSubmissions((prev) => {
          const next = new Set(prev);
          next.delete(res.id);
          return next;
        });
        onDecrementFormCount(res.formId);
        await fetchVaultPage();
      } else {
        notify(response?.error || "Action failed.", "error");
      }
    } catch {
      notify("Network error enabling reattempt.", "error");
    } finally {
      removeBusy(key);
    }
  };

  const handleVaultDelete = async (res: VaultRow) => {
    const ok = await confirmDialog({
      title: "Delete Vault Entry?",
      description: `Permanently remove submission record for ${res.name || res.email}?`,
      confirmLabel: "Delete Entry",
      tone: "danger",
    });
    if (!ok) return;
    const key = `delete_${res.id}`;
    addBusy(key);
    try {
      const response = await deleteVaultEntry(res.id, res.formId === "master");
      if (response?.success) {
        notify(response.message || "Entry deleted.", "success");
        setSelectedSubmissions((prev) => {
          const next = new Set(prev);
          next.delete(res.id);
          return next;
        });
        onDecrementFormCount(res.formId);
        await fetchVaultPage();
      } else {
        notify(response?.error || "Deletion failed.", "error");
      }
    } catch {
      notify("Network error deleting entry.", "error");
    } finally {
      removeBusy(key);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Top Control Panel */}
      <div className="saas-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3.5">
          <div className="flex items-center gap-3 flex-wrap w-full lg:w-auto">
            <div className="flex-1 sm:flex-none">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">Active Dataset</span>
              <select
                value={effectiveVaultId}
                onChange={(e) => {
                  setVaultFormId(e.target.value);
                  setVaultPage(1);
                  setSelectedResponseIndex(null);
                  setSelectedSubmissions(new Set());
                  setIsSelectMode(false);
                }}
                className="w-full sm:w-auto bg-white text-[#0F2547] text-xs sm:text-sm font-black px-3.5 py-2 rounded-xl outline-none cursor-pointer border border-slate-200/90 shadow-2xs min-w-[220px]"
              >
                <optgroup label="CORE PROGRAM PIPELINE">
                  {allowedVaultForms.filter((f) => f.isMaster).map((form) => (
                    <option key={form.id} value={form.id}>
                      ★ {form.title} ({form._count?.responses ?? 0})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="EVENTS & CUSTOM INTAKES">
                  {allowedVaultForms.filter((f) => !f.isMaster).map((form) => (
                    <option key={form.id} value={form.id}>
                      {form.title} ({form._count?.responses ?? 0})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {vaultFormConfig?.isMaster ? (
              <div className="hidden xl:flex items-center gap-2 bg-amber-50/80 border border-amber-200 px-3 py-1.5 rounded-xl">
                <PlugZap className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="text-[10px] font-black uppercase text-amber-900">Synced with Candidate Workflow</span>
              </div>
            ) : (
              <div className="hidden xl:flex items-center gap-2 bg-blue-50/80 border border-blue-200 px-3 py-1.5 rounded-xl">
                <FolderKanban className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-[10px] font-black uppercase text-blue-900 truncate max-w-[180px]">{vaultFormConfig?.title}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search name, email, roll..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-8 pr-7 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={fetchVaultPage}
              disabled={isVaultLoading}
              title="Sync latest vault submissions"
              aria-label="Sync latest vault submissions"
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-blue-600 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${isVaultLoading ? "animate-spin text-blue-600" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isSelectMode) {
                  setIsSelectMode(false);
                  clearSelection();
                } else {
                  setIsSelectMode(true);
                }
              }}
              className={`px-3 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap border ${
                isSelectMode ? "bg-blue-600 text-white border-blue-600 font-black" : "bg-white border-slate-200 text-slate-700 hover:text-blue-700"
              }`}
            >
              {isSelectMode ? <X className="w-3.5 h-3.5" /> : <CheckSquare className="w-3.5 h-3.5 text-blue-600" />}
              <span>{isSelectMode ? `Done (${selectedSubmissions.size})` : "Select"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setExportScope(selectedSubmissions.size > 0 ? "SELECTED" : "ALL_FILTERED");
                setIsExportStudioOpen(true);
              }}
              className="clay-btn-primary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export</span>
              {selectedSubmissions.size > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] bg-white/20 rounded-full font-black">{selectedSubmissions.size}</span>
              )}
            </button>

            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80 shrink-0">
              <button
                type="button"
                onClick={() => setVaultViewMode("RECORDS")}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer transition-colors ${
                  vaultViewMode === "RECORDS" ? "bg-white text-[#0F2547] shadow-2xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Table2 className="w-3.5 h-3.5" /> Records
              </button>
              <button
                type="button"
                onClick={() => setVaultViewMode("ANALYTICS")}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer transition-colors ${
                  vaultViewMode === "ANALYTICS" ? "bg-white text-blue-700 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Analytics
              </button>
            </div>
          </div>
        </div>

        {/* Tri-Color Triage Chips + Breakdown Bar */}
        <div className="space-y-2.5 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1 mr-1 shrink-0">
              <Tag className="w-3 h-3 text-blue-500" /> Triage:
            </span>
            {(
              [
                { key: "ALL", label: "All", count: tagCounts.ALL, dot: null, colorClass: "text-[#0F2547] bg-white border-slate-300" },
                { key: "GREEN", label: "Shortlisted", count: tagCounts.GREEN, dot: "bg-emerald-500", colorClass: "text-emerald-700 bg-emerald-50 border-emerald-300" },
                { key: "YELLOW", label: "Review", count: tagCounts.YELLOW, dot: "bg-amber-500", colorClass: "text-amber-700 bg-amber-50 border-amber-300" },
                { key: "RED", label: "Flagged", count: tagCounts.RED, dot: "bg-rose-500", colorClass: "text-rose-700 bg-rose-50 border-rose-300" },
                { key: "UNTAGGED", label: "Untagged", count: tagCounts.UNTAGGED, dot: "bg-slate-300", colorClass: "text-slate-600 bg-slate-50 border-slate-200" },
              ] as const
            ).map((tab) => {
              const isActive = tagFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setTagFilter(tab.key);
                    setVaultPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border cursor-pointer ${
                    isActive ? `${tab.colorClass} font-black ring-2 ring-blue-500/25` : "bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50"
                  }`}
                >
                  {tab.dot && <span className={`w-2 h-2 rounded-full ${tab.dot}`} />}
                  <span>{tab.label}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-900/5 font-extrabold">{tab.count}</span>
                </button>
              );
            })}

            {(tagFilter !== "ALL" || searchInput) && (
              <button
                type="button"
                onClick={() => {
                  setTagFilter("ALL");
                  setSearchInput("");
                  setVaultPage(1);
                }}
                className="text-[11px] font-bold text-blue-600 hover:text-blue-800 ml-auto cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            )}
          </div>

          {/* Mini Stacked Triage Ratio Bar */}
          {tagCounts.ALL > 0 && (
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden flex">
              <div className="bg-emerald-500 transition-all duration-300" style={{ width: `${(tagCounts.GREEN / tagCounts.ALL) * 100}%` }} />
              <div className="bg-amber-400 transition-all duration-300" style={{ width: `${(tagCounts.YELLOW / tagCounts.ALL) * 100}%` }} />
              <div className="bg-rose-500 transition-all duration-300" style={{ width: `${(tagCounts.RED / tagCounts.ALL) * 100}%` }} />
            </div>
          )}
        </div>

        {isSelectMode && (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900 font-medium">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                <strong>Multi-Select Mode Active:</strong> Check candidates across pages to batch tag or export. (<strong>{selectedSubmissions.size}</strong> selected)
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button type="button" onClick={toggleSelectAllOnPage} className="text-xs font-bold text-blue-700 bg-white px-2.5 py-1 rounded-xl border border-blue-200 hover:bg-blue-100/50 cursor-pointer shadow-2xs">
                {allOnPageSelected ? "Deselect Page" : "Select All on Page"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSelectMode(false);
                  clearSelection();
                }}
                className="text-xs font-black text-slate-700 hover:text-red-600 px-2.5 py-1 rounded-xl bg-white/60 hover:bg-red-50 border border-slate-200 cursor-pointer transition-colors"
              >
                Exit Select Mode
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ANALYTICS OR DATA TABLE + MOBILE CARDS */}
      {vaultViewMode === "ANALYTICS" ? (
        <div className="space-y-5">
          {analyticsLoading ? (
            <div className="saas-card p-12 text-center space-y-2">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-black text-slate-500">Computing Form Analytics...</p>
            </div>
          ) : analyticsData ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="saas-card p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Responses</span>
                  <h4 className="text-2xl font-black text-[#0F2547] mt-1">{analyticsData.totalResponses}</h4>
                </div>
                <div className="saas-card p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Seat Cap Usage</span>
                  <h4 className="text-2xl font-black text-blue-700 mt-1">
                    {analyticsData.maxSubmissions ? `${analyticsData.totalResponses} / ${analyticsData.maxSubmissions}` : "Unlimited"}
                  </h4>
                </div>
                <div className="saas-card p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">My Shortlisted</span>
                  <h4 className="text-2xl font-black text-emerald-700 mt-1">{analyticsData.tagCounts.GREEN}</h4>
                </div>
                <div className="saas-card p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Shortlist Ratio</span>
                  <h4 className="text-2xl font-black text-indigo-700 mt-1">
                    {analyticsData.totalResponses > 0
                      ? `${Math.round((analyticsData.tagCounts.GREEN / analyticsData.totalResponses) * 100)}%`
                      : "0%"}
                  </h4>
                </div>
              </div>

              {/* 14-Day Velocity Bar Chart */}
              <div className="saas-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#0F2547]">14-Day Submission Velocity</h4>
                    <p className="text-[11px] text-slate-500 font-medium">Daily registration intake cadence</p>
                  </div>
                </div>
                {(() => {
                  const maxDay = Math.max(1, ...analyticsData.timeline14d.map((d) => d.count));
                  return (
                    <div className="h-36 flex items-end gap-1.5 sm:gap-2 pt-4">
                      {analyticsData.timeline14d.map((day) => {
                        const pct = Math.max(day.count > 0 ? 12 : 4, Math.round((day.count / maxDay) * 100));
                        return (
                          <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                            <span className="text-[9px] font-black text-blue-700 opacity-0 group-hover:opacity-100 transition-opacity">
                              {day.count}
                            </span>
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: `${pct}%` }}
                              transition={{ duration: 0.45 }}
                              className={`w-full rounded-t-lg ${day.count > 0 ? "bg-blue-600" : "bg-slate-200/70"}`}
                              title={`${day.label}: ${day.count} submissions`}
                            />
                            <span className="text-[8px] font-bold text-slate-400 truncate max-w-full hidden sm:block">
                              {day.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Per-Question Answer Breakdown */}
              {analyticsData.questionBreakdowns.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {analyticsData.questionBreakdowns.map((qb) => (
                    <div key={qb.questionId} className="saas-card p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                        <h5 className="text-xs font-black text-[#0F2547] truncate">{qb.fieldLabel}</h5>
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                          {qb.fieldType}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {qb.buckets.map((b) => {
                          const pct = qb.totalVotes > 0 ? Math.round((b.count / qb.totalVotes) * 100) : 0;
                          return (
                            <div key={b.option} className="space-y-1">
                              <div className="flex justify-between text-[11px] font-bold">
                                <span className="text-slate-700 truncate pr-2">{b.option}</span>
                                <span className="text-[#0F2547] shrink-0">
                                  {b.count} <span className="text-slate-400">({pct}%)</span>
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div className="h-full bg-indigo-600 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>
      ) : (
        <div className="saas-card p-3 sm:p-5 space-y-4">
        <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200/80 bg-white min-h-[460px] pb-32 shadow-xs">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead className="bg-slate-50/90 text-[10px] uppercase font-black text-slate-500 border-b border-slate-200 sticky top-0 z-10 backdrop-blur-xs">
              <tr>
                {isSelectMode && (
                  <th className="py-3.5 px-4 w-12 text-center">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      ref={(input) => {
                        if (input) input.indeterminate = someOnPageSelected && !allOnPageSelected;
                      }}
                      onChange={toggleSelectAllOnPage}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-3.5 px-4 whitespace-nowrap w-44">
                  <span className="flex items-center gap-1"><Tag className="w-3 h-3 text-slate-400" /> Markup Tag</span>
                </th>
                <th className="py-3.5 px-4 min-w-[220px]">Applicant Details</th>
                {pinnedFields.map((pf) => (
                  <th key={pf.id} className="py-3.5 px-4 text-amber-700 whitespace-nowrap">📌 {pf.fieldLabel}</th>
                ))}
                <th className="py-3.5 px-4 whitespace-nowrap w-32">Applied On</th>
                {isAdmin && <th className="py-3.5 px-4 text-right whitespace-nowrap w-36">Admin Actions</th>}
              </tr>
            </thead>
            <tbody className="text-xs text-slate-700 font-medium divide-y divide-slate-100">
              {isVaultLoading ? (
                <tr>
                  <td colSpan={10} className="p-16 text-center">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
                      <p className="text-xs font-black text-slate-500">Syncing Vault Page...</p>
                    </div>
                  </td>
                </tr>
              ) : rows.length > 0 ? (
                rows.map((res, index) => {
                  const parsedData = parsedByRowId.get(res.id) || {};
                  const rowTag = submissionTags[res.id];
                  const rowTagClass =
                    rowTag === "GREEN"
                      ? "border-l-4 border-l-emerald-500 bg-emerald-50/20"
                      : rowTag === "YELLOW"
                      ? "border-l-4 border-l-amber-500 bg-amber-50/20"
                      : rowTag === "RED"
                      ? "border-l-4 border-l-rose-500 bg-rose-50/20"
                      : "border-l-4 border-l-transparent";
                  const isNearBottom = rows.length > 2 && index >= rows.length - 2;

                  return (
                    <tr
                      key={res.id}
                      className={`hover:bg-blue-50/40 cursor-pointer transition-colors group ${rowTagClass}`}
                    >
                      {isSelectMode && (
                        <td className="py-3.5 px-4 w-12 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedSubmissions.has(res.id)}
                            onChange={() => toggleSelectRow(res.id)}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                          />
                        </td>
                      )}

                      <td className="py-3.5 px-4 whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTagPopoverId(activeTagPopoverId === res.id ? null : res.id);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer shadow-2xs ${
                            rowTag === "GREEN"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-300 ring-1 ring-emerald-400/40"
                              : rowTag === "YELLOW"
                              ? "bg-amber-50 text-amber-800 border-amber-300 ring-1 ring-amber-400/40"
                              : rowTag === "RED"
                              ? "bg-rose-50 text-rose-800 border-rose-300 ring-1 ring-rose-400/40"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full ${rowTag === "GREEN" ? "bg-emerald-500" : rowTag === "YELLOW" ? "bg-amber-500" : rowTag === "RED" ? "bg-rose-500" : "bg-slate-400"}`} />
                          <span>{rowTag === "GREEN" ? "Shortlisted" : rowTag === "YELLOW" ? "Review" : rowTag === "RED" ? "Flagged" : "+ Mark"}</span>
                        </button>

                        {activeTagPopoverId === res.id && (
                          <div
                            className={`absolute left-4 z-50 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 w-52 space-y-1 ${isNearBottom ? "bottom-full mb-2" : "top-full mt-2"}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="px-2.5 py-1 text-[9px] font-black uppercase text-slate-400 tracking-wider">Set Personal Markup</div>
                            <button type="button" onClick={() => { handleToggleTag(res.id, "GREEN"); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> 🟢 Shortlist</button>
                            <button type="button" onClick={() => { handleToggleTag(res.id, "YELLOW"); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 text-slate-700 hover:bg-amber-50 hover:text-amber-800"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> 🟡 Under Review</button>
                            <button type="button" onClick={() => { handleToggleTag(res.id, "RED"); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 text-slate-700 hover:bg-rose-50 hover:text-rose-800"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> 🔴 Flag / Reject</button>
                            {rowTag && (
                              <div className="pt-1 border-t border-slate-100">
                                <button type="button" onClick={() => { handleToggleTag(res.id, rowTag); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-2"><X className="w-3.5 h-3.5" /> Clear Markup</button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4" onClick={() => setSelectedResponseIndex(index)}>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500/10 to-indigo-500/20 border border-blue-200/60 text-blue-700 font-black text-xs flex items-center justify-center shrink-0">
                            {res.name ? res.name.trim().split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase() : "U"}
                          </div>
                          <div className="min-w-0">
                            <p className="font-extrabold text-[#0F2547] group-hover:text-blue-700 transition-colors truncate">{res.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">{res.email}</p>
                          </div>
                        </div>
                      </td>

                      {pinnedFields.map((pf) => {
                        const rawCell = parsedData[pf.fieldLabel] ?? parsedData[pf.fieldName];
                        const strCell = typeof rawCell === "string" ? rawCell : "";
                        const safeCellUrl = strCell ? sanitizeExternalUrl(strCell, { allowRelativeUploadPath: true }) : null;
                        return (
                          <td key={pf.id} className="py-3.5 px-4 text-slate-600" onClick={() => setSelectedResponseIndex(index)}>
                            {rawCell ? (
                              safeCellUrl ? (
                                <a href={safeCellUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 font-bold hover:underline flex items-center gap-1" onClick={(e) => e.stopPropagation()}><LinkIcon className="w-3 h-3" /> View File</a>
                              ) : strCell && isSafeInlineDataUri(strCell) ? (
                                <a href={strCell} download={`File_${String(res.name || "user").replace(/\s+/g, "_")}`} className="text-blue-500 hover:underline flex items-center gap-1" onClick={(e) => e.stopPropagation()}><Download className="w-3 h-3" /> Download</a>
                              ) : Array.isArray(rawCell) ? rawCell.join(", ") : String(rawCell)
                            ) : "-"}
                          </td>
                        );
                      })}

                      <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap" onClick={() => setSelectedResponseIndex(index)}>{res.date}</td>

                      {isAdmin && (
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleVaultNudge(res); }} disabled={busyRowActions.has(`nudge_${res.id}`)} className="p-1.5 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100 cursor-pointer disabled:opacity-40" title="Send Nudge Email"><Bell className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleVaultReattempt(res); }} disabled={busyRowActions.has(`reattempt_${res.id}`)} className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 cursor-pointer disabled:opacity-40" title="Allow Reattempt"><RotateCcw className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleVaultDelete(res); }} disabled={busyRowActions.has(`delete_${res.id}`)} className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 cursor-pointer disabled:opacity-40" title="Delete Record"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan={10} className="p-12 text-center text-slate-400 font-bold">No submissions found in this dataset.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* MOBILE CARD FEED */}
        <div className="block md:hidden space-y-3">
          {isVaultLoading ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
              <div className="flex flex-col items-center justify-center gap-3">
                <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-black text-slate-500">Syncing Vault Page...</p>
              </div>
            </div>
          ) : rows.length > 0 ? (
            rows.map((res, index) => {
              const parsedData = parsedByRowId.get(res.id) || {};
              const rowTag = submissionTags[res.id];
              const isMobileNearBottom = rows.length > 2 && index >= rows.length - 2;

              return (
                <div
                  key={res.id}
                  onClick={() => setSelectedResponseIndex(index)}
                  className={`saas-card p-4 space-y-3 cursor-pointer active:scale-[0.99] transition-transform ${rowTag === "GREEN" ? "border-emerald-300 bg-emerald-50/15" : rowTag === "YELLOW" ? "border-amber-300 bg-amber-50/15" : rowTag === "RED" ? "border-rose-300 bg-rose-50/15" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isSelectMode && (
                        <input type="checkbox" checked={selectedSubmissions.has(res.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggleSelectRow(res.id)} className="w-4 h-4 rounded text-blue-600 border-slate-300 cursor-pointer shrink-0" />
                      )}
                      <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200/70 text-blue-700 font-black text-xs flex items-center justify-center shrink-0">
                        {res.name ? res.name.trim().split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase() : "U"}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-sm text-[#0F2547] leading-tight truncate">{res.name}</h4>
                        <p className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">{res.email}</p>
                      </div>
                    </div>

                    <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTagPopoverId(activeTagPopoverId === res.id ? null : res.id);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer ${rowTag === "GREEN" ? "bg-emerald-100 text-emerald-800 border-emerald-300" : rowTag === "YELLOW" ? "bg-amber-100 text-amber-800 border-amber-300" : rowTag === "RED" ? "bg-rose-100 text-rose-800 border-rose-300" : "bg-slate-100 text-slate-600 border-slate-200"}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${rowTag === "GREEN" ? "bg-emerald-500" : rowTag === "YELLOW" ? "bg-amber-500" : rowTag === "RED" ? "bg-rose-500" : "bg-slate-400"}`} />
                        <span>{rowTag === "GREEN" ? "Shortlisted" : rowTag === "YELLOW" ? "Review" : rowTag === "RED" ? "Flagged" : "+ Mark"}</span>
                      </button>

                      {activeTagPopoverId === res.id && (
                        <div className={`absolute right-0 z-50 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 w-48 space-y-1 ${isMobileNearBottom ? "bottom-full mb-2" : "top-full mt-2"}`} onClick={(e) => e.stopPropagation()}>
                          <button type="button" onClick={() => { handleToggleTag(res.id, "GREEN"); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-emerald-50 text-emerald-800">🟢 Shortlist</button>
                          <button type="button" onClick={() => { handleToggleTag(res.id, "YELLOW"); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-amber-50 text-amber-800">🟡 Under Review</button>
                          <button type="button" onClick={() => { handleToggleTag(res.id, "RED"); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-rose-50 text-rose-800">🔴 Flag / Reject</button>
                          {rowTag && (
                            <button type="button" onClick={() => { handleToggleTag(res.id, rowTag); setActiveTagPopoverId(null); }} className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-2 border-t border-slate-100 mt-1 pt-1"><X className="w-3.5 h-3.5" /> Clear Markup</button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {pinnedFields.length > 0 && (
                    <div className="bg-slate-50/80 p-2.5 rounded-xl text-xs space-y-1.5">
                      {pinnedFields.map((pf) => {
                        const rawCell = parsedData[pf.fieldLabel] ?? parsedData[pf.fieldName];
                        const strCell = typeof rawCell === "string" ? rawCell : "";
                        const safeCellUrl = strCell ? sanitizeExternalUrl(strCell, { allowRelativeUploadPath: true }) : null;
                        return (
                          <div key={pf.id} className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-slate-400 shrink-0">{pf.fieldLabel}:</span>
                            {rawCell ? (
                              safeCellUrl ? (
                                <a href={safeCellUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 font-bold hover:underline flex items-center gap-1" onClick={(e) => e.stopPropagation()}><LinkIcon className="w-3 h-3" /> View File</a>
                              ) : strCell && isSafeInlineDataUri(strCell) ? (
                                <a href={strCell} download={`File_${String(res.name || "user").replace(/\s+/g, "_")}`} className="text-blue-500 font-bold hover:underline flex items-center gap-1" onClick={(e) => e.stopPropagation()}><Download className="w-3 h-3" /> Download</a>
                              ) : (
                                <span className="font-bold text-slate-700 truncate">{Array.isArray(rawCell) ? rawCell.join(", ") : String(rawCell)}</span>
                              )
                            ) : <span className="font-bold text-slate-400">-</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[10px] text-slate-400 font-bold">{res.date}</span>
                    <div className="flex items-center gap-1.5">
                      {isAdmin && (
                        <>
                          <button type="button" onClick={() => handleVaultNudge(res)} disabled={busyRowActions.has(`nudge_${res.id}`)} className="p-2 bg-amber-50 text-amber-600 rounded-xl hover:bg-amber-100 cursor-pointer disabled:opacity-40" aria-label="Send Nudge Email"><Bell className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => handleVaultReattempt(res)} disabled={busyRowActions.has(`reattempt_${res.id}`)} className="p-2 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 cursor-pointer disabled:opacity-40" aria-label="Allow Reattempt"><RotateCcw className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => handleVaultDelete(res)} disabled={busyRowActions.has(`delete_${res.id}`)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 cursor-pointer disabled:opacity-40" aria-label="Delete Record"><Trash2 className="w-3.5 h-3.5" /></button>
                        </>
                      )}
                      <button type="button" onClick={() => setSelectedResponseIndex(index)} className="px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer shadow-2xs">
                        <Eye className="w-3.5 h-3.5" /> <span>Inspect</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center text-slate-400 font-bold bg-white rounded-2xl border border-slate-200">No submissions found.</div>
          )}
        </div>

        {/* SERVER PAGINATION BAR */}
        {totalFilteredCount > VAULT_PAGE_SIZE && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-white/80 border border-slate-200/80 rounded-2xl shadow-xs">
            <span className="text-xs font-bold text-slate-500">
              Showing <strong className="text-[#0F2547]">{(vaultPage - 1) * VAULT_PAGE_SIZE + 1}</strong> to{" "}
              <strong className="text-[#0F2547]">{Math.min(vaultPage * VAULT_PAGE_SIZE, totalFilteredCount)}</strong> of{" "}
              <strong className="text-[#0F2547]">{totalFilteredCount}</strong> submissions
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVaultPage((p) => Math.max(1, p - 1))}
                disabled={vaultPage === 1 || isVaultLoading}
                className="clay-btn px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <span className="text-xs font-black text-blue-700 px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-xl">
                {vaultPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setVaultPage((p) => Math.min(totalPages, p + 1))}
                disabled={vaultPage >= totalPages || isVaultLoading}
                className="clay-btn px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* FLOATING BATCH DOCK */}
      <AnimatePresence>
        {selectedSubmissions.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50"
          >
            <div className="bg-[#0F2547]/95 backdrop-blur-md text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700/60 flex items-center gap-3 sm:gap-4 flex-wrap justify-center">
              <div className="flex items-center gap-2 pr-2 border-r border-slate-700/80">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse"></span>
                <span className="text-xs font-black tracking-wide whitespace-nowrap">{selectedSubmissions.size} Selected</span>
              </div>

              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700/80">
                <button type="button" onClick={() => handleBatchTag("GREEN")} disabled={batchTagging} className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /><span className="hidden md:inline">Shortlist</span></button>
                <button type="button" onClick={() => handleBatchTag("YELLOW")} disabled={batchTagging} className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /><span className="hidden md:inline">Review</span></button>
                <button type="button" onClick={() => handleBatchTag("RED")} disabled={batchTagging} className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"><span className="w-2.5 h-2.5 rounded-full bg-rose-400" /><span className="hidden md:inline">Flagged</span></button>
                <button type="button" onClick={() => handleBatchTag("CLEAR")} disabled={batchTagging} className="p-1.5 sm:px-2 sm:py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">✕</button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setExportScope("SELECTED");
                  setIsExportStudioOpen(true);
                }}
                className="clay-btn-primary px-3.5 py-1.5 text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Export ({selectedSubmissions.size})</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsBatchMailOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>Email ({selectedSubmissions.size})</span>
                </button>
              )}

              <button type="button" onClick={clearSelection} className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 text-xs cursor-pointer" title="Deselect all"><X className="w-4 h-4" /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BATCH EMAIL COMPOSER MODAL */}
      <AnimatePresence>
        {isBatchMailOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Send Batch Email to Selected Candidates"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsBatchMailOpen(false)}
            className="fixed inset-0 z-[120] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!batchMailSubject.trim() || !batchMailBody.trim()) return;
                setSendingBatchMail(true);
                try {
                  let pool = rows.filter((r) => selectedSubmissions.has(r.id));
                  if (pool.length < selectedSubmissions.size) {
                    const allRes = await getVaultSubmissions(effectiveVaultId, {
                      exportAll: true,
                      search: debouncedSearch,
                      tagFilter,
                    });
                    if (allRes?.success && allRes.data) {
                      pool = (allRes.data as VaultRow[]).filter((r) => selectedSubmissions.has(r.id));
                    }
                  }
                  const recipients = pool
                    .filter((r) => r.email && r.email.includes("@"))
                    .map((r) => ({ name: r.name || "Applicant", email: r.email }));
                  if (recipients.length === 0) {
                    notify("No valid recipient emails found in selection.", "error");
                    return;
                  }
                  const mailRes = await sendMassEmails(recipients, batchMailSubject.trim(), batchMailBody.trim(), {
                    preset: batchMailPreset,
                    ctaLabel: "Open Student Portal",
                  });
                  if (mailRes?.success) {
                    notify(mailRes.message || `Dispatched to ${recipients.length} candidate(s)!`, "success");
                    setIsBatchMailOpen(false);
                  } else {
                    notify(mailRes?.error || "Batch email failed.", "error");
                  }
                } catch {
                  notify("Network error sending batch emails.", "error");
                } finally {
                  setSendingBatchMail(false);
                }
              }}
              className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-[#0F2547]">Email Selected Candidates ({selectedSubmissions.size})</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Supports <code>{`{{name}}`}</code> personalization tag</p>
                </div>
                <button type="button" onClick={() => setIsBatchMailOpen(false)} className="p-1.5 rounded-xl bg-slate-100 text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Email Style Preset</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {EMAIL_PRESET_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setBatchMailPreset(p.id)}
                      className={`px-2.5 py-1.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        batchMailPreset === p.id
                          ? "bg-blue-50/70 border-blue-500 text-[#0F2547]"
                          : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.accentHex }} />
                      <span className="truncate">{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">Subject</label>
                  {(() => {
                    const check = analyzeSpamRisk(batchMailSubject, batchMailBody);
                    return (
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          check.level === "GREAT"
                            ? "bg-emerald-50 text-emerald-700"
                            : check.level === "FAIR"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        Inbox Score: {check.score}/100 ({check.level})
                      </span>
                    );
                  })()}
                </div>
                <input
                  type="text"
                  required
                  value={batchMailSubject}
                  onChange={(e) => setBatchMailSubject(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Message</label>
                <textarea
                  rows={5}
                  required
                  value={batchMailBody}
                  onChange={(e) => setBatchMailBody(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-2xl p-3 text-xs font-medium outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsBatchMailOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={sendingBatchMail} className="clay-btn-primary px-5 py-2 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                  <Send className="w-3.5 h-3.5" /> {sendingBatchMail ? "Dispatching..." : "Send Broadcast"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <ExportStudioModal
        isOpen={isExportStudioOpen}
        onClose={() => setIsExportStudioOpen(false)}
        vaultFormConfig={vaultFormConfig}
        effectiveVaultId={effectiveVaultId}
        currentRows={rows}
        totalFilteredCount={totalFilteredCount}
        selectedSubmissions={selectedSubmissions}
        submissionTags={submissionTags}
        parsedByRowId={parsedByRowId}
        debouncedSearch={debouncedSearch}
        tagFilter={tagFilter}
        exportScope={exportScope}
        setExportScope={setExportScope}
        exportColumns={exportColumns}
        setExportColumns={setExportColumns}
        notify={notify}
      />

      <VaultDetailModal
        rows={rows}
        selectedIndex={selectedResponseIndex}
        setSelectedIndex={setSelectedResponseIndex}
        submissionTags={submissionTags}
        reviews={reviews}
        parsedByRowId={parsedByRowId}
        onToggleTag={handleToggleTag}
        onSaveReview={async (submissionId, score, note) => {
          const res = await saveSubmissionReviewNote(submissionId, score, note);
          if (res?.success && res.data) {
            setReviews((prev) => ({ ...prev, [submissionId]: res.data! }));
            notify("Private evaluation note saved.", "success");
          } else {
            notify(res?.error || "Failed to save evaluation.", "error");
          }
        }}
        isAdmin={isAdmin}
        onNudge={handleVaultNudge}
        onReattempt={handleVaultReattempt}
      />
    </div>
  );
}
