"use client";

import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Eye, FileSpreadsheet, X } from "lucide-react";
import { sanitizeCsvCell } from "@/lib/sanitize";
import { getVaultSubmissions } from "@/actions/admin";
import type {
  ExportColumnDef,
  ExportScope,
  FormItem,
  TagColorValue,
  TagFilterValue,
  VaultRow,
} from "./types";

interface ExportStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  vaultFormConfig: FormItem | undefined;
  effectiveVaultId: string;
  currentRows: VaultRow[];
  totalFilteredCount: number;
  selectedSubmissions: Set<string>;
  submissionTags: Record<string, TagColorValue>;
  parsedByRowId: Map<string, Record<string, unknown>>;
  debouncedSearch: string;
  tagFilter: TagFilterValue;
  exportScope: ExportScope;
  setExportScope: (scope: ExportScope) => void;
  exportColumns: Record<string, boolean>;
  setExportColumns: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  notify: (text: string, type?: "success" | "error") => void;
}

export default function ExportStudioModal({
  isOpen,
  onClose,
  vaultFormConfig,
  effectiveVaultId,
  currentRows,
  totalFilteredCount,
  selectedSubmissions,
  submissionTags,
  parsedByRowId,
  debouncedSearch,
  tagFilter,
  exportScope,
  setExportScope,
  exportColumns,
  setExportColumns,
  notify,
}: ExportStudioModalProps) {
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const activeCols = useMemo<ExportColumnDef[]>(() => {
    const cols: ExportColumnDef[] = [];
    if (exportColumns["col_name"]) cols.push({ id: "col_name", label: "Applicant Name", getVal: (r) => r.name || "" });
    if (exportColumns["col_email"]) cols.push({ id: "col_email", label: "Registered Email", getVal: (r) => r.email || r.user?.email || "" });
    if (exportColumns["col_rollNumber"]) cols.push({ id: "col_rollNumber", label: "Roll Number", getVal: (r) => r.user?.rollNumber || "" });
    if (exportColumns["col_department"]) cols.push({ id: "col_department", label: "Department", getVal: (r) => r.user?.department || "" });
    if (exportColumns["col_college"]) cols.push({ id: "col_college", label: "College", getVal: (r) => r.user?.college || "" });
    if (exportColumns["col_tag"]) {
      cols.push({
        id: "col_tag",
        label: "Personal Markup Tag",
        getVal: (r, _p, tags) => tags[r.id] || "UNTAGGED",
      });
    }
    if (exportColumns["col_date"]) cols.push({ id: "col_date", label: "Applied On", getVal: (r) => r.date || "" });
    if (exportColumns["col_topic"]) cols.push({ id: "col_topic", label: "Form Track / Topic", getVal: (r) => r.topicInterested || "" });

    for (const q of vaultFormConfig?.questions || []) {
      if (exportColumns[`q_${q.id}`]) {
        cols.push({
          id: `q_${q.id}`,
          label: q.fieldLabel,
          getVal: (_r, parsed) => {
            const v = parsed[q.fieldLabel] ?? parsed[q.fieldName] ?? "";
            return Array.isArray(v) ? v.join(", ") : String(v);
          },
        });
      }
    }
    return cols;
  }, [exportColumns, vaultFormConfig?.questions]);

  const previewTargetRows =
    exportScope === "SELECTED" && selectedSubmissions.size > 0
      ? currentRows.filter((r) => selectedSubmissions.has(r.id))
      : currentRows;

  const setAllColumns = (enabled: boolean, keepEssential = false) => {
    const next: Record<string, boolean> = {
      col_name: keepEssential ? true : enabled,
      col_email: keepEssential ? true : enabled,
      col_rollNumber: enabled,
      col_department: enabled,
      col_college: enabled,
      col_tag: enabled,
      col_date: enabled,
      col_topic: enabled,
    };
    for (const q of vaultFormConfig?.questions || []) {
      next[`q_${q.id}`] = enabled;
    }
    setExportColumns(next);
  };

  async function handleDownloadCustomCSV() {
    if (activeCols.length === 0) {
      notify("Please select at least one column to export.", "error");
      return;
    }

    setIsExporting(true);
    try {
      let rowsToExport = previewTargetRows;
      let tagsForExport = submissionTags;
      const parsedMap = new Map<string, Record<string, unknown>>(parsedByRowId);

      // When exporting ALL_FILTERED across multi-page server datasets, pull full matching set (bounded 2000 rows)
      if (!(exportScope === "SELECTED" && selectedSubmissions.size > 0)) {
        const res = await getVaultSubmissions(effectiveVaultId, {
          search: debouncedSearch,
          tagFilter,
          exportAll: true,
        });
        if (!res?.success || !res.data) {
          notify(res?.error || "Failed to load filtered records for CSV export.", "error");
          return;
        }
        rowsToExport = res.data as VaultRow[];
        tagsForExport = { ...submissionTags, ...(res.tags || {}) };
        for (const r of rowsToExport) {
          if (!parsedMap.has(r.id)) {
            try {
              const p = JSON.parse(r.dynamicData || "{}");
              parsedMap.set(r.id, p && typeof p === "object" ? p : {});
            } catch {
              parsedMap.set(r.id, {});
            }
          }
        }
      }

      if (rowsToExport.length === 0) {
        notify("No records to export in the chosen scope.", "error");
        return;
      }

      const csvHeaders = activeCols.map((c) => sanitizeCsvCell(c.label)).join(",");
      const csvRows = [csvHeaders];
      for (const r of rowsToExport) {
        const parsed = parsedMap.get(r.id) || {};
        csvRows.push(activeCols.map((c) => sanitizeCsvCell(c.getVal(r, parsed, tagsForExport))).join(","));
      }

      const csvContent = "\uFEFF" + csvRows.join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const link = document.createElement("a");
      const safeTitle = (vaultFormConfig?.title || "DataVault").replace(/[^a-zA-Z0-9_-]/g, "_");
      link.href = URL.createObjectURL(blob);
      link.download = `${safeTitle}_Export_${rowsToExport.length}_records_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);

      notify(`Exported ${rowsToExport.length} candidate(s) (${activeCols.length} column(s)) successfully!`, "success");
      onClose();
    } catch {
      notify("CSV export failed due to a network error.", "error");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Selective CSV Export Studio"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-200/80 overflow-hidden"
          >
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50/50 via-white to-indigo-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-[#0F2547] leading-tight">Selective CSV Export Studio</h3>
              <p className="text-xs text-slate-500 font-medium">Pick exact fields &amp; target candidates &bull; No unwanted data exported</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Export Studio"
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-sm font-bold transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 flex-1 custom-scrollbar">
          <div>
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-2">
              1. Choose Target Candidates
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={`p-3.5 rounded-2xl border-2 transition-all flex items-start gap-3 cursor-pointer ${exportScope === "SELECTED" ? "border-blue-600 bg-blue-50/40 shadow-xs" : "border-slate-200/80 bg-white hover:border-slate-300"}`}>
                <input
                  type="radio"
                  name="exportScope"
                  value="SELECTED"
                  checked={exportScope === "SELECTED"}
                  onChange={() => setExportScope("SELECTED")}
                  disabled={selectedSubmissions.size === 0}
                  className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <div>
                  <p className="text-xs font-black text-[#0F2547]">Selected Candidates Only ({selectedSubmissions.size})</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {selectedSubmissions.size > 0 ? `Exports ONLY the ${selectedSubmissions.size} candidate(s) you checked` : "Enable 'Select Mode' and check candidate boxes first"}
                  </p>
                </div>
              </label>

              <label className={`p-3.5 rounded-2xl border-2 transition-all flex items-start gap-3 cursor-pointer ${exportScope === "ALL_FILTERED" ? "border-blue-600 bg-blue-50/40 shadow-xs" : "border-slate-200/80 bg-white hover:border-slate-300"}`}>
                <input
                  type="radio"
                  name="exportScope"
                  value="ALL_FILTERED"
                  checked={exportScope === "ALL_FILTERED"}
                  onChange={() => setExportScope("ALL_FILTERED")}
                  className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <div>
                  <p className="text-xs font-black text-[#0F2547]">All Filtered Candidates ({totalFilteredCount})</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Exports all {totalFilteredCount} records matching current filter</p>
                </div>
              </label>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                2. Choose Columns to Include in Excel
              </label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setAllColumns(true, false)} className="text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer">Select All</button>
                <span className="text-slate-300">|</span>
                <button type="button" onClick={() => setAllColumns(false, true)} className="text-[11px] font-bold text-slate-500 hover:text-slate-700 cursor-pointer">Reset Defaults</button>
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 mb-3 space-y-3">
              <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">👤 Account Profile Fields</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { id: "col_name", label: "Full Name", desc: "Candidate name" },
                  { id: "col_email", label: "Registered Email", desc: "User database email", badge: "Essential" },
                  { id: "col_rollNumber", label: "Roll Number", desc: "University roll number" },
                  { id: "col_department", label: "Department / Branch", desc: "Academic branch" },
                  { id: "col_college", label: "College Name", desc: "Campus affiliation" },
                  { id: "col_tag", label: "Personal Color Markup", desc: "Green / Yellow / Red mark", badge: "Personal" },
                  { id: "col_date", label: "Submission Date", desc: "Timestamp" },
                  { id: "col_topic", label: "Form Track / Topic", desc: "Intake / Event title" },
                ].map((f) => (
                  <label key={f.id} className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-white transition-colors cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(exportColumns[f.id])}
                      onChange={(e) => setExportColumns((prev) => ({ ...prev, [f.id]: e.target.checked }))}
                      className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-800">{f.label}</span>
                        {f.badge && (
                          <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md ${f.badge === "Essential" ? "bg-amber-100 text-amber-800 border border-amber-200" : "bg-purple-100 text-purple-800 border border-purple-200"}`}>
                            {f.badge}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 block">{f.desc}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {vaultFormConfig?.questions && vaultFormConfig.questions.length > 0 && (
              <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">
                  📝 Dynamic Form Questions ({vaultFormConfig.questions.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {vaultFormConfig.questions.map((q) => (
                    <label key={q.id} className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-white transition-colors cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(exportColumns[`q_${q.id}`])}
                        onChange={(e) => setExportColumns((prev) => ({ ...prev, [`q_${q.id}`]: e.target.checked }))}
                        className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate" title={q.fieldLabel}>{q.fieldLabel}</span>
                        <span className="text-[10px] text-slate-400 block">Type: {q.fieldType}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* LIVE PREVIEW */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-2.5 border border-slate-800 shadow-inner">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-bold flex items-center gap-1.5 text-blue-400">
                <Eye className="w-3.5 h-3.5" /> Live CSV Output Preview ({activeCols.length} Columns)
              </span>
              <span className="text-[11px] text-slate-500">
                {exportScope === "SELECTED" && selectedSubmissions.size > 0 ? selectedSubmissions.size : totalFilteredCount} Candidate(s) targeted
              </span>
            </div>

            {activeCols.length === 0 ? (
              <p className="text-xs text-amber-400 py-3 text-center">Please check at least 1 column above to preview output.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-[11px] border-collapse min-w-[300px]">
                  <thead>
                    <tr className="bg-slate-800 text-slate-300 font-bold border-b border-slate-700">
                      {activeCols.map((c) => (
                        <th key={c.id} className="py-1.5 px-3 whitespace-nowrap">{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewTargetRows.slice(0, 2).map((r) => (
                      <tr key={r.id} className="border-b border-slate-800/80 hover:bg-slate-800/40">
                        {activeCols.map((c) => (
                          <td key={c.id} className="py-1.5 px-3 whitespace-nowrap text-slate-300">
                            {c.getVal(r, parsedByRowId.get(r.id) || {}, submissionTags) || "-"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs font-medium text-slate-600">
            Target:{" "}
            <strong className="text-[#0F2547]">
              {exportScope === "SELECTED" && selectedSubmissions.size > 0 ? `${selectedSubmissions.size} Selected` : `${totalFilteredCount} Filtered`}
            </strong>{" "}
            &bull; Columns: <strong className="text-[#0F2547]">{activeCols.length}</strong>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="clay-btn px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownloadCustomCSV}
              disabled={activeCols.length === 0 || isExporting}
              className="clay-btn-primary px-5 py-2.5 text-xs font-black flex items-center gap-2 shadow-md disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? "Exporting..." : "Download Custom CSV"}</span>
            </button>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
