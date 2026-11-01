"use client";

import { useState, useEffect } from "react";
import { Video, Send, ScanLine, RefreshCw, Sparkles } from "lucide-react";
import WorkflowTab from "@/components/admin/WorkflowTab";
import CommunicationTab from "@/components/admin/CommunicationTab";
import AttendancePortal from "@/components/admin/AttendancePortal";
import { getOrCreateCurrentSlot, fetchAllApplications } from "@/actions/admin";
import { getLiveAdminSession } from "@/actions/attendance";

export default function AdminOperationsPage() {
  const [subTab, setSubTab] = useState<"WORKFLOW" | "COMMUNICATION" | "ATTENDANCE">("WORKFLOW");

  // Operational pipeline states
  const [slot, setSlot] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [isLiveSessionActive, setIsLiveSessionActive] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    loadOperationsData();
  }, []);

  async function loadOperationsData() {
    setIsSyncing(true);
    try {
      const [slotData, appsRes, sessRes] = await Promise.all([
        getOrCreateCurrentSlot(),
        fetchAllApplications(),
        getLiveAdminSession()
      ]);

      if (slotData) setSlot(slotData);
      if (appsRes?.success && appsRes.data) {
        const activeApps = appsRes.data.filter((a: any) => a.weeklySlotId !== undefined && a.status !== "RECORDED");
        setApplications(activeApps);
      }
      if (sessRes?.success && sessRes.data && sessRes.data.isActive) {
        setIsLiveSessionActive(true);
      } else {
        setIsLiveSessionActive(false);
      }
    } catch (e) {
      console.error("Operations sync failed:", e);
    } finally {
      setIsSyncing(false);
    }
  }

  // Guard against initial null render crash
  if (!slot && isSyncing) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-slate-400">
           <RefreshCw className="w-8 h-8 animate-spin" />
           <p className="text-xs font-bold uppercase tracking-wider">Syncing Data Pipelines...</p>
        </div>
      </div>
    );
  }

  const waitingApplicantsCount = applications.filter((a) => a.status === "WAITING").length;

  return (
    <div className="w-full space-y-6 pb-12 selection:bg-blue-500 selection:text-white">
      {/* Sub-Tab Secondary Navigation Bar */}
      <div className="w-full clay-card p-2 sm:p-2.5 flex items-center justify-between gap-2 border border-white/80 shadow-md">
        <div className="overflow-x-auto no-scrollbar scroll-smooth flex items-center gap-1.5 sm:gap-2 flex-nowrap w-full">
          
          {/* SUB-TAB 1: PRESENTER WORKFLOW */}
          <button 
            onClick={() => setSubTab("WORKFLOW")} 
            className={`shrink-0 px-4 py-2.5 text-xs font-black uppercase tracking-wider rounded-2xl transition-all flex items-center gap-2 ${
              subTab === "WORKFLOW" 
                ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 scale-[1.02]" 
                : "text-slate-600 hover:text-blue-600 hover:bg-white/60"
            }`}
          >
            <Video className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Workflow Pipeline</span>
            {waitingApplicantsCount > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                subTab === "WORKFLOW" ? "bg-white text-blue-700 shadow-sm" : "bg-blue-100 text-blue-800"
              }`}>
                {waitingApplicantsCount}
              </span>
            )}
          </button>

          {/* SUB-TAB 2: COMMUNICATIONS HUB */}
          <button 
            onClick={() => setSubTab("COMMUNICATION")} 
            className={`shrink-0 px-4 py-2.5 text-xs font-black uppercase tracking-wider rounded-2xl transition-all flex items-center gap-2 ${
              subTab === "COMMUNICATION" 
                ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 scale-[1.02]" 
                : "text-slate-600 hover:text-blue-600 hover:bg-white/60"
            }`}
          >
            <Send className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Communications & Invites</span>
          </button>

          {/* SUB-TAB 3: ATTENDANCE GATEWAY */}
          <button 
            onClick={() => setSubTab("ATTENDANCE")} 
            className={`shrink-0 px-4 py-2.5 text-xs font-black uppercase tracking-wider rounded-2xl transition-all flex items-center gap-2 ${
              subTab === "ATTENDANCE" 
                ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-md shadow-purple-500/25 scale-[1.02]" 
                : "text-slate-600 hover:text-purple-600 hover:bg-white/60"
            }`}
          >
            <ScanLine className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Attendance Terminal</span>
            {isLiveSessionActive && (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500 text-white animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span> LIVE
              </span>
            )}
          </button>

          {/* QUICK SYNC DATA BUTTON */}
          <button
            onClick={loadOperationsData}
            disabled={isSyncing}
            title="Sync live queue and allocations"
            className="shrink-0 ml-auto p-2 sm:px-3 sm:py-2 text-xs font-bold text-slate-600 hover:text-blue-600 hover:bg-white/70 rounded-2xl transition-all flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-blue-600" : ""}`} />
            <span className="hidden md:inline text-[11px] font-extrabold">Sync</span>
          </button>
        </div>
      </div>

      {/* Conditionally Rendered Sub-Modules */}
      <div className="w-full">
        {subTab === "WORKFLOW" && (
          <WorkflowTab 
            initialSlot={slot} 
            initialApplications={applications} 
            onNavigateToComm={() => setSubTab("COMMUNICATION")}
            onRefreshApplications={(newApps: any[]) => setApplications(newApps)}
            onRefreshSlot={(newSlot: any) => setSlot(newSlot)}
          />
        )}

        {subTab === "COMMUNICATION" && (
          <CommunicationTab slot={slot} />
        )}

        {subTab === "ATTENDANCE" && (
          <AttendancePortal onClose={() => setSubTab("WORKFLOW")} />
        )}
      </div>
    </div>
  );
}

