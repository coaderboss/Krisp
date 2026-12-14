"use client";

import { useState, useEffect, useCallback } from "react";
import { Video, Send, ScanLine, RefreshCw, AlertTriangle } from "lucide-react";
import WorkflowTab from "@/components/admin/WorkflowTab";
import CommunicationTab from "@/components/admin/CommunicationTab";
import AttendancePortal from "@/components/admin/AttendancePortal";
import { AdminSkeletonGrid, SubTabPillBar, type SubTabOption } from "@/components/admin/MotionPrimitives";
import { getOrCreateCurrentSlot, fetchAllApplications } from "@/actions/admin";
import { getLiveAdminSession } from "@/actions/attendance";

interface OperationSlot {
  id: string;
  theme?: string | null;
  isPublished?: boolean;
  selectedTrainees?: OperationApplication[];
}

interface OperationApplication {
  id: string;
  name?: string | null;
  email?: string | null;
  user?: { id?: string; name?: string | null; email?: string | null } | null;
  topicInterested?: string | null;
  topicSummary?: string | null;
  dynamicData?: string | Record<string, unknown> | null;
  highlightedData?: string | Record<string, unknown> | null;
  status: string;
  appliedAt?: Date | string;
  weeklySlotId?: string | null;
}

export default function AdminOperationsPage() {
  const [subTab, setSubTab] = useState<"WORKFLOW" | "COMMUNICATION" | "ATTENDANCE">("WORKFLOW");

  // Operational pipeline states
  const [slot, setSlot] = useState<OperationSlot | null>(null);
  const [applications, setApplications] = useState<OperationApplication[]>([]);
  const [isLiveSessionActive, setIsLiveSessionActive] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>("");

  const changeSubTab = useCallback((tab: "WORKFLOW" | "COMMUNICATION" | "ATTENDANCE") => {
    setSubTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState(null, "", url.toString());
      window.dispatchEvent(new CustomEvent("cb:admin-tab-changed", { detail: tab }));
    }
  }, []);

  const loadOperationsData = useCallback(async () => {
    setIsSyncing(true);
    setLoadError("");
    try {
      const [slotData, appsRes, sessRes] = await Promise.all([
        getOrCreateCurrentSlot(),
        fetchAllApplications(),
        getLiveAdminSession()
      ]);

      if (slotData) {
        setSlot(slotData);
      } else {
        setLoadError("Unable to load active weekly operational slot.");
      }
      if (appsRes?.success && appsRes.data) {
        const activeApps = (appsRes.data as OperationApplication[]).filter((a) => a.status !== "RECORDED");
        setApplications(activeApps);
      }
      setIsLiveSessionActive(Boolean(sessRes?.success && sessRes.data && sessRes.data.isActive));
    } catch (e) {
      console.error("Operations sync failed:", e);
      setLoadError("Operations sync failed. Please retry.");
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncFromUrl = () => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab")?.toUpperCase();
      if (tabParam === "WORKFLOW" || tabParam === "COMMUNICATION" || tabParam === "ATTENDANCE") {
        setSubTab(tabParam);
      }
    };
    queueMicrotask(() => {
      if (!active) return;
      syncFromUrl();
      loadOperationsData();
    });

    const onAdminNavigate = (event: Event) => {
      const custom = event as CustomEvent<{ path?: string; tab?: string }>;
      const t = (custom.detail?.tab || "").toUpperCase();
      if (t === "WORKFLOW" || t === "COMMUNICATION" || t === "ATTENDANCE") {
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
  }, [loadOperationsData]);

  // Guard against initial null render crash
  if (!slot && isSyncing) {
    return <AdminSkeletonGrid cards={3} />;
  }

  const waitingApplicantsCount = applications.filter((a) => a.status === "WAITING").length;

  const operationTabs: SubTabOption<"WORKFLOW" | "COMMUNICATION" | "ATTENDANCE">[] = [
    {
      key: "WORKFLOW",
      label: "Workflow Pipeline",
      icon: Video,
      badgeCount: waitingApplicantsCount,
      badgeTone: "blue",
    },
    {
      key: "COMMUNICATION",
      label: "Communications & Invites",
      icon: Send,
    },
    {
      key: "ATTENDANCE",
      label: "Attendance Terminal",
      icon: ScanLine,
    },
  ];

  return (
    <div className="w-full space-y-5 pb-8 selection:bg-blue-600 selection:text-white">
      <div className="lg:hidden">
        <SubTabPillBar
          layoutGroupId="operations-tabs"
          options={operationTabs}
          activeKey={subTab}
          onChange={changeSubTab}
          rightSlot={
            <button
              onClick={loadOperationsData}
              disabled={isSyncing}
              title="Sync live queue and allocations"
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
            {subTab === "WORKFLOW"
              ? "Presenter Workflow Pipeline"
              : subTab === "COMMUNICATION"
              ? "Communications & Mail Suite"
              : "Attendance Terminal Gateway"}
          </h2>
          <p className="text-[11px] font-semibold text-slate-500">
            {subTab === "WORKFLOW"
              ? "Queue candidates, manage weekly broadcast slots & portal media reels."
              : subTab === "COMMUNICATION"
              ? "Compose screening calls, mass announcements & direct dispatches."
              : "Run QR/PIN check-in sessions and export verified attendance sheets."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isLiveSessionActive && (
            <button
              onClick={() => changeSubTab("ATTENDANCE")}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE SESSION
            </button>
          )}
          <button
            onClick={loadOperationsData}
            disabled={isSyncing}
            className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-white hover:text-blue-600 rounded-xl border border-slate-200/80 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-blue-600" : ""}`} />
            <span>{isSyncing ? "Syncing..." : "Sync Queue"}</span>
          </button>
        </div>
      </div>

      {loadError && !slot && (
        <div className="saas-card p-6 border border-red-200 bg-red-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span className="text-xs font-bold">{loadError}</span>
          </div>
          <button
            onClick={loadOperationsData}
            disabled={isSyncing}
            className="clay-btn-primary px-4 py-2 text-xs shrink-0"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* Keep Workflow & Communication mounted to preserve unsaved drafts across sub-tab switches */}
      <div className="w-full">
        <div className={subTab === "WORKFLOW" ? "block" : "hidden"}>
          {slot && (
            <WorkflowTab 
              initialSlot={slot} 
              initialApplications={applications} 
              onNavigateToComm={() => changeSubTab("COMMUNICATION")}
              onRefreshApplications={(newApps) => setApplications(newApps.filter((a) => a.status !== "RECORDED"))}
              onRefreshSlot={(newSlot) => setSlot(newSlot)}
            />
          )}
        </div>

        <div className={subTab === "COMMUNICATION" ? "block" : "hidden"}>
          <CommunicationTab slot={slot} />
        </div>

        {subTab === "ATTENDANCE" && (
          <AttendancePortal
            onClose={() => changeSubTab("WORKFLOW")}
            onSessionStatusChange={(active: boolean) => setIsLiveSessionActive(active)}
          />
        )}
      </div>
    </div>
  );
}

