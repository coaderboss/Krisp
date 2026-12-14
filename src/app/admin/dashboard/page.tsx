"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { 
  LayoutDashboard, 
  Users, 
  Bell, 
  RefreshCw, 
  ShieldCheck, 
  Eye, 
  CheckCircle, 
  XCircle, 
  X, 
  Type, 
  List, 
  CheckSquare, 
  Upload 
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import OverviewTab from "@/components/admin/OverviewTab";
import TeamTab from "@/components/admin/TeamTab";
import { useAdminUI } from "@/components/admin/AdminUIProvider";
import { SubTabPillBar, type SubTabOption } from "@/components/admin/MotionPrimitives";
import { getPendingRequests, approveRequest, rejectRequest } from "@/actions/requests";
import { getTeamSummaryCounts } from "@/actions/team";
import { getLiveAdminSession } from "@/actions/attendance";
import { getAllFormsAdmin } from "@/actions/settings";
import { getOrCreateCurrentSlot } from "@/actions/admin";

interface DashboardSlotSummary {
  id: string;
  theme?: string | null;
  selectedTrainees?: { id: string }[];
}

interface PendingReqItem {
  id: string;
  actionType: string;
  payload: string | Record<string, unknown>;
  createdAt: Date | string;
  executive?: { name?: string | null; email?: string | null } | null;
}

interface FormFieldItem {
  fieldName: string;
  fieldLabel: string;
  fieldType: string;
  isRequired?: boolean;
  isHighlighted?: boolean;
  isTopicField?: boolean;
  placeholder?: string | null;
  maxLength?: number | null;
  isMultiSelect?: boolean;
  options?: unknown;
}

interface DashboardFormItem {
  id: string;
  title?: string | null;
  description?: string | null;
  instructionText?: string | null;
  isMaster?: boolean;
  hasDeclaration?: boolean;
  declarationText?: string | null;
  questions?: FormFieldItem[];
}

interface ParsedUpdateFormPayload {
  formId?: string;
  title?: string;
  description?: string;
  instructionText?: string;
  isMaster?: boolean;
  hasDeclaration?: boolean;
  declarationText?: string;
  fields?: FormFieldItem[];
}

export default function AdminDashboardPage() {
  const [subTab, setSubTab] = useState<"OVERVIEW" | "TEAM" | "INBOX">("OVERVIEW");

  // Dynamic state for live governance and notifications
  const [slot, setSlot] = useState<DashboardSlotSummary | null>(null);
  const [pendingRequests, setPendingRequests] = useState<PendingReqItem[]>([]);
  const [pendingTeamCount, setPendingTeamCount] = useState<number>(0);
  const [isLiveSessionActive, setIsLiveSessionActive] = useState<boolean>(false);
  const [allForms, setAllForms] = useState<DashboardFormItem[]>([]);
  
  // Interactive UI states
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [loadingReqId, setLoadingReqId] = useState<string>("");
  const [viewingPayload, setViewingPayload] = useState<PendingReqItem | null>(null);
  const { notify } = useAdminUI();

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("cb:pending-requests-updated", { detail: pendingRequests.length })
    );
  }, [pendingRequests.length]);

  useEffect(() => {
    if (!viewingPayload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewingPayload(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewingPayload]);

  const changeSubTab = useCallback((tab: "OVERVIEW" | "TEAM" | "INBOX") => {
    setSubTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState(null, "", url.toString());
      window.dispatchEvent(new CustomEvent("cb:admin-tab-changed", { detail: tab }));
    }
  }, []);

  const loadSlotData = useCallback(async () => {
    const currentSlot = await getOrCreateCurrentSlot();
    if (currentSlot) setSlot(currentSlot);
  }, []);

  const loadRequests = useCallback(async () => {
    const res = await getPendingRequests();
    if (!res?.success) {
      throw new Error(res?.error || "Failed to fetch approval requests");
    }
    setPendingRequests(res.data || []);
  }, []);

  const loadTeamData = useCallback(async () => {
    const res = await getTeamSummaryCounts();
    if (!res?.success || !res.data) {
      throw new Error(res?.error || "Failed to fetch team access summary");
    }
    setPendingTeamCount(res.data.pendingCount);
  }, []);

  const checkLiveAttendance = useCallback(async () => {
    const sessRes = await getLiveAdminSession();
    if (!sessRes?.success) {
      throw new Error("Failed to check attendance session");
    }
    setIsLiveSessionActive(Boolean(sessRes.data && sessRes.data.isActive));
  }, []);

  const loadFormSchema = useCallback(async () => {
    const formsRes = await getAllFormsAdmin();
    if (!formsRes?.success) {
      throw new Error(formsRes?.error || "Failed to fetch form schemas");
    }
    setAllForms(formsRes.data || []);
  }, []);

  const loadDashboardData = useCallback(async () => {
    setIsSyncing(true);
    try {
      const results = await Promise.allSettled([
        loadRequests(),
        loadTeamData(),
        checkLiveAttendance(),
        loadFormSchema(),
        loadSlotData()
      ]);
      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length > 0) {
        notify(`Partial sync issue (${failed.length} loader(s) failed). Try Refresh.`, "error");
      }
    } finally {
      setIsSyncing(false);
    }
  }, [checkLiveAttendance, loadFormSchema, loadRequests, loadSlotData, loadTeamData, notify]);

  // Load live counts and data on mount & listen to sidebar / palette navigation
  useEffect(() => {
    let active = true;
    const syncFromUrl = () => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab")?.toUpperCase();
      if (tabParam === "INBOX" || tabParam === "TEAM" || tabParam === "OVERVIEW") {
        setSubTab(tabParam);
      }
    };
    queueMicrotask(() => {
      if (!active) return;
      syncFromUrl();
      loadDashboardData();
    });

    const onAdminNavigate = (event: Event) => {
      const custom = event as CustomEvent<{ path?: string; tab?: string }>;
      const t = (custom.detail?.tab || "").toUpperCase();
      if (t === "OVERVIEW" || t === "TEAM" || t === "INBOX") {
        setSubTab(t);
      }
    };

    window.addEventListener("cb:admin-navigate", onAdminNavigate);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      active = false;
      window.removeEventListener("cb:admin-navigate", onAdminNavigate);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, [loadDashboardData]);

  // Pre-parse pending request payloads once in O(N) instead of repeated inline JSON.parse
  const parsedRequestPayloads = useMemo(() => {
    const map = new Map<string, ParsedUpdateFormPayload | null>();
    for (const req of pendingRequests) {
      if (typeof req.payload === "string") {
        try {
          map.set(req.id, JSON.parse(req.payload) as ParsedUpdateFormPayload);
        } catch {
          map.set(req.id, null);
        }
      } else {
        map.set(req.id, (req.payload as ParsedUpdateFormPayload) ?? null);
      }
    }
    return map;
  }, [pendingRequests]);

  // O(1) lookup map of existing live forms for Diff Viewer
  const formsByIdMap = useMemo(() => {
    return new Map<string, DashboardFormItem>(allForms.map((f) => [f.id, f]));
  }, [allForms]);

  // Live approval execution with in-memory update
  async function handleApprove(id: string) {
    setLoadingReqId(id);
    try {
      const res = await approveRequest(id);
      if (res.success) {
        setPendingRequests((prev) => prev.filter((req) => req.id !== id));
        setViewingPayload(null);
        notify(res.message || "Request approved and executed successfully!", "success");
        await loadDashboardData();
      } else {
        notify(res.error || "Approval execution failed", "error");
      }
    } catch {
      notify("Network error while approving request", "error");
    } finally {
      setLoadingReqId("");
    }
  }

  // Live rejection execution
  async function handleReject(id: string) {
    setLoadingReqId(id);
    try {
      const res = await rejectRequest(id);
      if (res.success) {
        setPendingRequests((prev) => prev.filter((req) => req.id !== id));
        setViewingPayload(null);
        notify(res.message || "Request rejected.", "success");
      } else {
        notify(res.error || "Failed to reject request", "error");
      }
    } catch {
      notify("Network error while rejecting request", "error");
    } finally {
      setLoadingReqId("");
    }
  }

  const dashboardTabs: SubTabOption<"OVERVIEW" | "TEAM" | "INBOX">[] = [
    { key: "OVERVIEW", label: "Command Center", icon: LayoutDashboard },
    {
      key: "TEAM",
      label: "Team Access",
      icon: Users,
      badgeCount: pendingTeamCount,
      badgeTone: "blue",
    },
    {
      key: "INBOX",
      label: "Review Inbox",
      icon: Bell,
      badgeCount: pendingRequests.length,
      badgeTone: "amber",
    },
  ];

  return (
    <div className="w-full space-y-5 pb-8 selection:bg-blue-600 selection:text-white">
      <div className="lg:hidden">
        <SubTabPillBar
          layoutGroupId="dashboard-tabs"
          options={dashboardTabs}
          activeKey={subTab}
          onChange={changeSubTab}
          rightSlot={
            <button
              onClick={loadDashboardData}
              disabled={isSyncing}
              title="Sync all governance states without reload"
              className="shrink-0 p-2 text-xs font-bold text-slate-600 hover:text-blue-600 hover:bg-white rounded-xl transition-all flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-blue-600" : ""}`} />
            </button>
          }
        />
      </div>

      <div className="hidden lg:flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-[#0F2547] tracking-tight">
            {subTab === "OVERVIEW" ? "Command Center" : subTab === "TEAM" ? "Team & Access Control" : "Executive Approvals Inbox"}
          </h2>
          <p className="text-[11px] font-semibold text-slate-500">
            {subTab === "OVERVIEW"
              ? "Live telemetry, club event schedule & security governance."
              : subTab === "TEAM"
              ? "Manage executive clearances, promotions & user registry."
              : "Inspect change diffs and approve or reject executive submissions."}
          </p>
        </div>
        <button
          onClick={loadDashboardData}
          disabled={isSyncing}
          className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-white hover:text-blue-600 rounded-xl border border-slate-200/80 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-blue-600" : ""}`} />
          <span>{isSyncing ? "Syncing..." : "Sync Data"}</span>
        </button>
      </div>

      {/* Conditionally Rendered Sub-Modules */}
      <div className="w-full">
        {subTab === "OVERVIEW" && (
          <OverviewTab 
            slot={slot}
            onNavigateToTab={changeSubTab}
            pendingRequestsCount={pendingRequests.length}
            pendingTeamCount={pendingTeamCount}
            isLiveSessionActive={isLiveSessionActive}
          />
        )}

        {subTab === "TEAM" && (
          <TeamTab 
            onUpdatePendingCount={(count: number) => setPendingTeamCount(count)}
          />
        )}

        {subTab === "INBOX" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="saas-card p-5 sm:p-8 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200/70 gap-3">
              <div>
                <span className="clay-badge-amber text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider inline-block mb-1">
                  Governance Pipeline
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-[#0F2547]">Executive Approvals Inbox</h2>
                <p className="text-xs text-slate-500 mt-1 font-medium">Review and execute system changes requested by your core executive team.</p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 bg-white/70 px-3 py-1.5 rounded-xl border border-white">
                  Pending: <strong className="text-amber-600">{pendingRequests.length}</strong>
                </span>
                <button
                  onClick={async () => {
                    setIsSyncing(true);
                    try {
                      await loadRequests();
                    } catch {
                      notify("Failed to refresh inbox requests", "error");
                    } finally {
                      setIsSyncing(false);
                    }
                  }}
                  disabled={isSyncing}
                  className="clay-btn px-3 py-1.5 text-xs font-bold text-slate-600 flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-amber-600" : ""}`} /> Refresh
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {pendingRequests.length > 0 ? (
                pendingRequests.map((req) => (
                  <div key={req.id} className="saas-card p-4 sm:p-5 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center hover:border-blue-300/70 transition-all">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-black uppercase rounded-lg">
                          {req.actionType?.replace(/_/g, " ")}
                        </span>
                        <span className="text-[11px] font-bold text-slate-400">
                          {new Date(req.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>

                      {/* Display Target Form Preview */}
                      {(() => {
                        const parsedData = parsedRequestPayloads.get(req.id);
                        if (req.actionType === "UPDATE_FORM" && parsedData) {
                          return (
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">
                                Target: {parsedData.title || "Untitled Form"}
                              </span>
                              <span className="text-[11px] font-bold text-slate-400">
                                ({parsedData.fields?.length || 0} fields)
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })()}

                      <h4 className="font-extrabold text-[#0F2547] text-sm sm:text-base mt-1">
                        Requested by: <span className="text-blue-600">{req.executive?.name || "Executive"}</span>
                      </h4>
                      <p className="text-xs text-slate-500 font-medium">{req.executive?.email}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                      <button 
                        onClick={() => setViewingPayload(req)} 
                        className="clay-btn px-4 py-2.5 text-xs font-extrabold text-slate-700 flex-1 md:flex-none flex items-center gap-2 justify-center hover:text-blue-600"
                      >
                        <Eye className="w-4 h-4 text-blue-500" /> Compare Changes
                      </button>
                      <button 
                        onClick={() => handleReject(req.id)} 
                        disabled={loadingReqId === req.id} 
                        className="clay-btn px-3.5 py-2.5 text-xs font-extrabold text-red-600 hover:bg-red-50 flex-1 md:flex-none flex items-center gap-1.5 justify-center border-red-200"
                      >
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                      <button 
                        onClick={() => handleApprove(req.id)} 
                        disabled={loadingReqId === req.id} 
                        className="clay-btn-primary px-5 py-2.5 text-xs font-black flex-1 md:flex-none flex items-center gap-1.5 justify-center shadow-lg"
                      >
                        <CheckCircle className="w-4 h-4" /> {loadingReqId === req.id ? "Approving..." : "Approve & Execute"}
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="clay-inset p-12 rounded-3xl text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-white shadow-inner flex items-center justify-center text-slate-300 mx-auto">
                    <ShieldCheck className="w-7 h-7 text-emerald-500" />
                  </div>
                  <h4 className="text-base font-extrabold text-[#0F2547]">Inbox Clean & Cleared</h4>
                  <p className="text-xs font-medium text-slate-500 max-w-sm mx-auto">
                    All executive change requests and form configurations have been reviewed. No pending tasks.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </div>

      {/* SMART PAYLOAD PREVIEW MODAL (DIFF VIEWER) */}
      <AnimatePresence>
        {viewingPayload && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Executive request changes diff viewer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setViewingPayload(null)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-3 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] sm:max-h-[85vh] flex flex-col overflow-hidden border border-slate-200/80"
            >
            
            {/* Modal Header */}
            <div className="bg-slate-50 p-4 sm:p-6 border-b border-slate-200 flex items-center justify-between z-10">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 bg-blue-100 text-blue-800 text-[10px] font-black uppercase rounded-lg">
                    {viewingPayload.actionType?.replace(/_/g, " ")}
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-[#0F2547]">Changes Diff Viewer</h3>
                </div>
                {(() => {
                  const parsed = parsedRequestPayloads.get(viewingPayload.id);
                  const isMasterPayload = Boolean(parsed?.isMaster);
                  return (
                    <p className="text-xs text-slate-500 mt-2 flex items-center gap-2 font-medium">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest ${isMasterPayload ? 'bg-amber-100 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                        Target: {isMasterPayload ? '⭐ MASTER FORM' : '📄 EVENT FORM'}
                      </span>
                      <span>Requested by: <strong className="text-slate-800">{viewingPayload.executive?.name || "Executive"}</strong></span>
                    </p>
                  );
                })()}
              </div>
              <button 
                onClick={() => setViewingPayload(null)}
                aria-label="Close preview"
                className="w-9 h-9 rounded-2xl bg-white border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 flex items-center justify-center transition-colors font-bold shadow-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-50/50 space-y-4">
              {(() => {
                const data = parsedRequestPayloads.get(viewingPayload.id);
                if (!data) {
                  return <div className="text-red-500 font-bold text-sm">Failed to parse payload data.</div>;
                }

                if (viewingPayload.actionType === "UPDATE_FORM") {
                  const targetLiveForm = data.formId ? formsByIdMap.get(data.formId) : undefined;
                  const liveFields = targetLiveForm?.questions || [];
                  const proposedFields = data.fields || [];

                  const liveMap = new Map<string, FormFieldItem>(liveFields.map((f) => [f.fieldName, f]));
                  const proposedMap = new Map<string, FormFieldItem>(proposedFields.map((f) => [f.fieldName, f]));

                  // Find Deleted Fields
                  const deletedFields = liveFields.filter((f) => !proposedMap.has(f.fieldName));

                  const serializeOpts = (val: unknown) => {
                    if (Array.isArray(val)) return JSON.stringify(val);
                    if (typeof val === "string") return val;
                    if (val && typeof val === "object") return JSON.stringify(val);
                    return "";
                  };

                  // Find New & Modified Fields (comparing full question metadata)
                  const comparedFields = proposedFields.map((prop) => {
                    const live = liveMap.get(prop.fieldName);
                    if (!live) return { ...prop, diffStatus: "NEW" as const, changes: [] as string[], oldLive: undefined };
                    
                    const changes: string[] = [];
                    if (live.fieldLabel !== prop.fieldLabel) changes.push(`Label: "${live.fieldLabel}" -> "${prop.fieldLabel}"`);
                    if (live.fieldType !== prop.fieldType) changes.push(`Type: ${live.fieldType} -> ${prop.fieldType}`);
                    if (Boolean(live.isRequired) !== Boolean(prop.isRequired)) changes.push(`Required: ${Boolean(live.isRequired) ? "Yes" : "No"} -> ${Boolean(prop.isRequired) ? "Yes" : "No"}`);
                    if (Boolean(live.isHighlighted) !== Boolean(prop.isHighlighted)) changes.push(`Vault Pin: ${Boolean(live.isHighlighted) ? "Pinned" : "Off"} -> ${Boolean(prop.isHighlighted) ? "Pinned" : "Off"}`);
                    if (Boolean(live.isTopicField) !== Boolean(prop.isTopicField)) changes.push(`Topic Field: ${Boolean(live.isTopicField) ? "Yes" : "No"} -> ${Boolean(prop.isTopicField) ? "Yes" : "No"}`);
                    if ((live.placeholder || "") !== (prop.placeholder || "")) changes.push("Placeholder/Config updated");
                    if ((live.maxLength ?? null) !== (prop.maxLength ?? null)) changes.push(`Max Length: ${live.maxLength ?? "None"} -> ${prop.maxLength ?? "None"}`);
                    if (Boolean(live.isMultiSelect) !== Boolean(prop.isMultiSelect)) changes.push(`Multi-Select: ${Boolean(live.isMultiSelect) ? "Yes" : "No"} -> ${Boolean(prop.isMultiSelect) ? "Yes" : "No"}`);
                    if (serializeOpts(live.options) !== serializeOpts(prop.options)) changes.push("Options updated");

                    return { ...prop, diffStatus: changes.length > 0 ? ("MODIFIED" as const) : ("UNCHANGED" as const), oldLive: live, changes };
                  });

                  const metadataChanges: string[] = [];
                  if (!targetLiveForm) {
                    metadataChanges.push(`Creating brand-new form: "${data.title || "Untitled Form"}"`);
                  } else {
                    if ((targetLiveForm.title || "") !== (data.title || "")) metadataChanges.push(`Title: "${targetLiveForm.title || ""}" -> "${data.title || ""}"`);
                    if ((targetLiveForm.description || "") !== (data.description || "")) metadataChanges.push("Description changed");
                    if ((targetLiveForm.instructionText || "") !== (data.instructionText || "")) metadataChanges.push("Instructions updated");
                    if (Boolean(targetLiveForm.hasDeclaration) !== Boolean(data.hasDeclaration)) metadataChanges.push(`Declaration: ${targetLiveForm.hasDeclaration ? "Enabled" : "Disabled"} -> ${data.hasDeclaration ? "Enabled" : "Disabled"}`);
                    if ((targetLiveForm.declarationText || "") !== (data.declarationText || "")) metadataChanges.push("Declaration text updated");
                  }

                  return (
                    <div className="space-y-4">
                      {metadataChanges.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200 space-y-1.5">
                          <span className="text-[10px] font-black uppercase tracking-wider text-blue-700">Form Metadata Changes</span>
                          <ul className="text-xs font-bold text-slate-700 space-y-1 list-disc pl-4">
                            {metadataChanges.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="flex items-center gap-4 text-xs font-black text-slate-500 uppercase tracking-wider pb-2 border-b border-slate-200">
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Added</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Modified</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-500"></span> Deleted</span>
                      </div>

                      {comparedFields.map((field, idx) => (
                        <div key={field.fieldName || idx} className={`p-4 rounded-2xl border flex items-start gap-4 shadow-sm transition-all
                          ${field.diffStatus === "NEW" ? "bg-emerald-50/70 border-emerald-300" : 
                            field.diffStatus === "MODIFIED" ? "bg-amber-50/50 border-amber-300" : "bg-white border-slate-200"}`}>
                          
                          <div className={`p-2.5 rounded-xl ${field.diffStatus === "NEW" ? "bg-emerald-100 text-emerald-800" : field.diffStatus === "MODIFIED" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
                            {field.fieldType === "TEXT" && <Type className="w-5 h-5" />}
                            {field.fieldType === "DROPDOWN" && <List className="w-5 h-5" />}
                            {field.fieldType === "CHECKBOX" && <CheckSquare className="w-5 h-5" />}
                            {field.fieldType === "FILE_UPLOAD" && <Upload className="w-5 h-5" />}
                          </div>
                          
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h5 className="font-extrabold text-[#0F2547] text-sm">{field.fieldLabel}</h5>
                              {field.diffStatus === "NEW" && <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-100 text-emerald-800 uppercase">New Field</span>}
                              {field.diffStatus === "MODIFIED" && <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-100 text-amber-800 uppercase">Modified</span>}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">Type: {field.fieldType}</span>
                              {field.isRequired && <span className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-md border border-red-200">Required</span>}
                              {field.isHighlighted && <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">📌 Pinned to Vault</span>}
                              {field.isMultiSelect && <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">Multi-Select</span>}
                            </div>

                            {field.diffStatus === "MODIFIED" && field.changes?.length > 0 && (
                              <div className="mt-3 p-2.5 bg-white/80 border border-amber-200 rounded-xl text-xs flex flex-col gap-1">
                                <span className="text-slate-400 font-black uppercase text-[9px] tracking-wider">Changed Properties:</span>
                                {field.changes.map((chg: string, cIdx: number) => (
                                  <span key={cIdx} className="text-slate-700 font-medium">{chg}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}

                      {deletedFields.map((field, idx) => (
                        <div key={`del-${field.fieldName || idx}`} className="p-4 rounded-2xl border border-red-200 bg-red-50/60 flex items-start gap-4">
                          <div className="p-2.5 rounded-xl bg-red-100 text-red-600">
                            <XCircle className="w-5 h-5" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h5 className="font-extrabold text-slate-800 text-sm line-through">{field.fieldLabel}</h5>
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-red-100 text-red-700 uppercase">Will be Deleted</span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">This question field and its configuration will be removed.</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">Raw Action Payload:</h4>
                    <pre className="bg-slate-900 text-emerald-400 p-4 rounded-2xl shadow-inner text-xs font-mono overflow-x-auto leading-relaxed">
                      {JSON.stringify(data, null, 2)}
                    </pre>
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="bg-white p-4 sm:p-5 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 z-10">
              <button 
                onClick={() => setViewingPayload(null)} 
                className="w-full sm:w-auto px-5 py-2.5 text-xs font-extrabold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors text-center"
              >
                Close Preview
              </button>
              <button 
                onClick={() => handleReject(viewingPayload.id)} 
                disabled={loadingReqId === viewingPayload.id} 
                className="w-full sm:w-auto px-5 py-2.5 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <XCircle className="w-4 h-4" /> Reject Request
              </button>
              <button 
                onClick={() => handleApprove(viewingPayload.id)} 
                disabled={loadingReqId === viewingPayload.id} 
                className="clay-btn-primary w-full sm:w-auto px-6 py-2.5 text-xs flex items-center justify-center gap-2 shadow-lg"
              >
                <CheckCircle className="w-4 h-4" /> {loadingReqId === viewingPayload.id ? "Applying..." : "Approve & Apply Live"}
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

