"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { 
  Users, 
  FileText, 
  Database, 
  Calendar as CalendarIcon, 
  Plus, 
  ScanLine, 
  Video, 
  Send, 
  ChevronLeft, 
  ChevronRight, 
  MapPin, 
  Clock, 
  ArrowRight, 
  Trash2,
  Shield,
  EyeOff,
  ShieldCheck,
  Zap,
  HardDrive,
  MailCheck,
  TrendingUp,
  History,
  Search,
  Download
} from "lucide-react";
import { getOverviewMetrics, getClubEvents, createClubEvent, deleteClubEvent, getCommandBITelemetry } from "@/actions/admin";
import { sanitizeCsvCell } from "@/lib/sanitize";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { useAdminUI } from "@/components/admin/AdminUIProvider";
import { AdminSkeletonGrid, AnimatedCounter, RadialProgressRing } from "@/components/admin/MotionPrimitives";

interface OverviewSlotSummary {
  id?: string;
  theme?: string | null;
  selectedTrainees?: { id: string }[];
}

interface ClubEventItem {
  id: string;
  title: string;
  description: string | null;
  eventType: string;
  eventDate: Date | string;
  attendanceSession?: { id: string } | null;
}

interface OverviewTabProps {
  navigateTo?: (tab: "OVERVIEW" | "WORKFLOW" | "TEAM" | "COMMUNICATION" | "SETTINGS" | "INBOX" | "ATTENDANCE") => void;
  onNavigateToTab?: (tab: "OVERVIEW" | "TEAM" | "INBOX") => void;
  slot?: OverviewSlotSummary | null;
  pendingRequestsCount?: number;
  pendingTeamCount?: number;
  isLiveSessionActive?: boolean;
}

const toDateKey = (year: number, month: number, day: number) => `${year}-${month}-${day}`;

function formatBytesGB(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

interface CommandBITelemetry {
  dbPing: { status: "ONLINE" | "ERROR"; latencyMs: number };
  driveQuota: {
    status: "ONLINE" | "UNCONFIGURED" | "ERROR";
    usageBytes: number;
    limitBytes: number;
    errorMessage?: string;
  };
  smtpQuota: { used: number; limit: number; remaining: number; source: "redis" | "memory" };
  funnel: {
    totalUsers: number;
    onboardedUsers: number;
    uniqueApplicants: number;
    uniqueAttendees: number;
    completedPresenters: number;
  };
  departments: { department: string; count: number }[];
  auditLogs: {
    id: string;
    actorEmail: string | null;
    actorRole: string | null;
    action: string;
    targetType: string;
    targetId: string | null;
    createdAt: Date;
  }[];
}

export default function OverviewTab({ 
  navigateTo,
  onNavigateToTab,
  slot,
  pendingRequestsCount = 0,
  pendingTeamCount = 0,
  isLiveSessionActive = false
}: OverviewTabProps) {
  const router = useRouter();
  const { notify, confirmDialog } = useAdminUI();
  const [metrics, setMetrics] = useState({ totalUsers: 0, activeForms: 0, totalSubmissions: 0, todayEvents: 0 });
  const [biTelemetry, setBiTelemetry] = useState<CommandBITelemetry | null>(null);
  const [events, setEvents] = useState<ClubEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [auditFilter, setAuditFilter] = useState("");
  
  // Calendar States (stable reference for `today` avoids compiler bailouts)
  const today = useMemo(() => new Date(), []);
  const [currentMonth, setCurrentMonth] = useState(() => today.getMonth());
  const [currentYear, setCurrentYear] = useState(() => today.getFullYear());
  const [selectedDay, setSelectedDay] = useState<number>(() => today.getDate());
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  
  // Event Form State
  const [newEvent, setNewEvent] = useState({ 
    title: "", 
    type: "WORKSHOP", 
    customType: "", 
    time: "16:00",
    isInternal: false
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, eRes, biRes] = await Promise.all([
        getOverviewMetrics(),
        getClubEvents(),
        getCommandBITelemetry()
      ]);
      if (mRes?.success && mRes.data) setMetrics(mRes.data);
      else if (mRes && !mRes.success) notify("Failed to sync overview metrics.", "error");

      if (eRes?.success && eRes.data) setEvents(eRes.data);
      else if (eRes && !eRes.success) notify("Failed to load calendar events.", "error");

      if (biRes?.success && biRes.data) setBiTelemetry(biRes.data as CommandBITelemetry);
    } catch {
      notify("Failed to load command center data.", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) loadDashboard();
    });
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  // Calendar Math
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const monthName = new Date(currentYear, currentMonth).toLocaleString("default", { month: "long" });

  // O(E) single-pass index: Map<"YYYY-M-D", ClubEvent[]> + O(1) day cell lookup
  const { eventsByDateMap, currentMonthEventCount, upcomingEventsThisMonth } = useMemo(() => {
    const map = new Map<string, ClubEventItem[]>();
    const upcoming: ClubEventItem[] = [];
    let monthCount = 0;

    for (const ev of events) {
      const d = new Date(ev.eventDate);
      if (Number.isNaN(d.getTime())) continue;
      const y = d.getFullYear();
      const m = d.getMonth();
      const day = d.getDate();
      const key = toDateKey(y, m, day);
      const bucket = map.get(key);
      if (bucket) bucket.push(ev);
      else map.set(key, [ev]);

      if (m === currentMonth && y === currentYear) {
        monthCount++;
        if (day >= selectedDay) upcoming.push(ev);
      }
    }

    upcoming.sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());

    return {
      eventsByDateMap: map,
      currentMonthEventCount: monthCount,
      upcomingEventsThisMonth: upcoming.slice(0, 5),
    };
  }, [events, currentMonth, currentYear, selectedDay]);

  const eventsOnSelectedDate = useMemo(() => {
    return eventsByDateMap.get(toDateKey(currentYear, currentMonth, selectedDay)) || [];
  }, [eventsByDateMap, currentYear, currentMonth, selectedDay]);

  async function handleCreateEvent() {
    if (!newEvent.title.trim()) return notify("Please enter an event title", "error");
    
    const finalType = newEvent.type === "CUSTOM" ? newEvent.customType.toUpperCase() : newEvent.type;
    if (newEvent.type === "CUSTOM" && !finalType.trim()) return notify("Please specify a custom category", "error");

    const timeMatch = /^(\d{1,2}):(\d{2})$/.exec((newEvent.time || "").trim());
    if (!timeMatch) return notify("Please choose a valid event time", "error");
    const hours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
      return notify("Invalid event hour/minute selected", "error");
    }

    const description = (newEvent.type === "INTERNAL" || newEvent.isInternal) ? "INTERNAL" : "";

    setActionLoading(true);
    try {
      const eventDateTime = new Date(currentYear, currentMonth, selectedDay, hours, minutes);
      
      const res = (await createClubEvent(newEvent.title.trim(), description, finalType, eventDateTime)) as {
        success?: boolean;
        error?: string;
      };
      if (res?.success) {
        notify("Event successfully added to calendar!", "success");
        setNewEvent({ title: "", type: "WORKSHOP", customType: "", time: "16:00", isInternal: false });
        setIsAddingEvent(false);
        const eRes = (await getClubEvents()) as { success?: boolean; data?: ClubEventItem[] };
        if (eRes?.success) setEvents(eRes.data || []);
      } else {
        notify(res?.error || "Failed to create event", "error");
      }
    } catch {
      notify("Network error while creating event", "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeleteEvent(eventId: string) {
    const confirmed = await confirmDialog({
      title: "Remove Calendar Event?",
      description: "This will permanently remove the selected event from the club calendar.",
      confirmLabel: "Remove Event",
      tone: "danger",
    });
    if (!confirmed) return;
    setActionLoading(true);
    try {
      const res = (await deleteClubEvent(eventId)) as { success?: boolean; error?: string };
      if (res?.success) {
        notify("Event removed from calendar.", "success");
        setEvents((prev) => prev.filter((e) => e.id !== eventId));
      } else {
        notify(res?.error || "Failed to delete event", "error");
      }
    } catch {
      notify("Network error while deleting event", "error");
    } finally {
      setActionLoading(false);
    }
  }

  const changeMonth = (offset: number) => {
    let newMonth = currentMonth + offset;
    let newYear = currentYear;
    if (newMonth < 0) { newMonth = 11; newYear--; }
    else if (newMonth > 11) { newMonth = 0; newYear++; }
    setCurrentMonth(newMonth);
    setCurrentYear(newYear);
    setSelectedDay(
      newMonth === today.getMonth() && newYear === today.getFullYear() ? today.getDate() : 1
    );
    setIsAddingEvent(false);
  };

  const jumpToToday = () => {
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    setSelectedDay(today.getDate());
    setIsAddingEvent(false);
  };

  const filteredAuditLogs = useMemo(() => {
    const logs = biTelemetry?.auditLogs || [];
    const q = auditFilter.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (log) =>
        log.action.toLowerCase().includes(q) ||
        (log.actorEmail || "system").toLowerCase().includes(q) ||
        log.targetType.toLowerCase().includes(q)
    );
  }, [biTelemetry, auditFilter]);

  if (loading && !events.length) {
    return <AdminSkeletonGrid cards={5} />;
  }

  const selectedStudents = slot?.selectedTrainees || [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="w-full space-y-6 pb-16"
    >
      {/* ======================================================== */}
      {/* 1. HIGH-DENSITY LIGHT-FIRST 5-COLUMN METRICS RIBBON      */}
      {/* ======================================================== */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
        
        {/* Metric 1: Total Enrolled */}
        <motion.div whileHover={{ y: -2 }} className="saas-card p-4 sm:p-5 flex items-center gap-3.5 transition-shadow hover:shadow-md">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200/70 shadow-sm">
            <Users className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Total Enrolled</span>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">
              <AnimatedCounter value={metrics.totalUsers} />
            </h3>
            <span className="text-[10px] font-bold text-blue-600 flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> Live Roster
            </span>
          </div>
        </motion.div>

        {/* Metric 2: Active Forms */}
        <motion.div whileHover={{ y: -2 }} className="saas-card p-4 sm:p-5 flex items-center gap-3.5 transition-shadow hover:shadow-md">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200/70 shadow-sm">
            <FileText className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Active Forms</span>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">
              <AnimatedCounter value={metrics.activeForms} />
            </h3>
            <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Live Portal
            </span>
          </div>
        </motion.div>

        {/* Metric 3: Vault Entries */}
        <motion.div whileHover={{ y: -2 }} className="saas-card p-4 sm:p-5 flex items-center gap-3.5 transition-shadow hover:shadow-md">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-200/70 shadow-sm">
            <Database className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Submissions</span>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">
              <AnimatedCounter value={metrics.totalSubmissions} />
            </h3>
            <span className="text-[10px] font-bold text-purple-600 flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span> Vault Records
            </span>
          </div>
        </motion.div>

        {/* Metric 4: Club Events */}
        <motion.div whileHover={{ y: -2 }} className="saas-card p-4 sm:p-5 flex items-center gap-3.5 transition-shadow hover:shadow-md">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200/70 shadow-sm">
            <CalendarIcon className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Club Events</span>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">
              <AnimatedCounter value={events.length} />
            </h3>
            <span className="text-[10px] font-bold text-amber-600 flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Calendar Grid
            </span>
          </div>
        </motion.div>

        {/* Metric 5: Broadcast Slot Allocation */}
        <motion.div whileHover={{ y: -2 }} className="saas-card p-4 sm:p-5 flex items-center gap-3.5 transition-shadow hover:shadow-md col-span-2 sm:col-span-1">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-200/70 shadow-sm">
            <Video className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Broadcast Slot</span>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">
              <AnimatedCounter value={selectedStudents.length} /> / 2
            </h3>
            <span className={`text-[10px] font-bold flex items-center gap-1 mt-0.5 ${selectedStudents.length === 2 ? "text-emerald-600" : "text-indigo-600"}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${selectedStudents.length === 2 ? "bg-emerald-500" : "bg-indigo-500"}`}></span> 
              {selectedStudents.length === 2 ? "Capacity Full" : "Slots Available"}
            </span>
          </div>
        </motion.div>

      </section>

      {/* ======================================================== */}
      {/* 2. DUAL OPERATIONAL DECK: CALENDAR MATRIX & ATTENDANCE   */}
      {/* (1:1 Visual Alignment with Executive Dashboard UI)       */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* SMART CALENDAR & AGENDA MATRIX (8 Cols) */}
        <div className="lg:col-span-8 clay-card p-5 sm:p-6 flex flex-col md:flex-row gap-6">
          
          {/* Left Sub-Deck: Interactive Mini-Calendar (54%) */}
          <div className="w-full md:w-[54%] flex flex-col border-b md:border-b-0 md:border-r border-blue-200/60 pb-5 md:pb-0 md:pr-6">
            
            {/* Month Navigation & Controls */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#0F2547] uppercase tracking-wider">Schedule Matrix</h3>
                  <p className="text-[9px] font-bold text-slate-400">Club Sessions &amp; Workshops</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 clay-inset px-2 py-1 rounded-xl">
                <button 
                  onClick={() => changeMonth(-1)} 
                  aria-label="Previous Month"
                  className="p-1 hover:text-blue-600 text-slate-500 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#0F2547] min-w-[76px] text-center">
                  {monthName.slice(0, 3)} {currentYear}
                </span>
                <button 
                  onClick={() => changeMonth(1)} 
                  aria-label="Next Month"
                  className="p-1 hover:text-blue-600 text-slate-500 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={jumpToToday} 
                  className="ml-1 text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white text-blue-600 border border-blue-100 hover:bg-blue-50"
                >
                  Today
                </button>
              </div>
            </div>

            {/* Day Headers */}
            <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d, i) => (
                <div key={i} className="text-[9px] font-black uppercase tracking-wider text-slate-400 py-1">{d}</div>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1.5 flex-1 items-start">
              {Array.from({ length: firstDay }).map((_, i) => (
                <div key={`empty-${i}`} className="aspect-square opacity-0 pointer-events-none" />
              ))}

              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const isCurrentDay = dayNum === today.getDate() && currentMonth === today.getMonth() && currentYear === today.getFullYear();
                const isSelected = selectedDay === dayNum;
                
                const dayEvents = eventsByDateMap.get(toDateKey(currentYear, currentMonth, dayNum)) || [];
                
                const hasPublic = dayEvents.some((ev) => ev.description !== "INTERNAL");
                const hasInternal = dayEvents.some((ev) => ev.description === "INTERNAL");

                return (
                  <button
                    key={dayNum}
                    onClick={() => { setSelectedDay(dayNum); setIsAddingEvent(false); }}
                    className={`relative aspect-square flex flex-col items-center justify-center rounded-xl text-xs font-bold transition-all ${
                      isSelected
                        ? "bg-blue-600 text-white shadow-md shadow-blue-500/30 scale-105 z-10 font-black"
                        : isCurrentDay
                        ? "bg-white text-blue-600 border border-blue-300 font-black shadow-sm"
                        : dayEvents.length > 0
                        ? "bg-white/80 text-[#0F2547] hover:bg-white hover:shadow-sm"
                        : "bg-transparent text-slate-500 hover:bg-white/60"
                    }`}
                  >
                    <span>{dayNum}</span>
                    
                    {/* Event Indicator Dots */}
                    <div className="absolute bottom-1 flex items-center gap-0.5">
                      {hasPublic && (
                        <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? "bg-cyan-200" : "bg-emerald-500"}`} />
                      )}
                      {hasInternal && (
                        <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? "bg-amber-200" : "bg-amber-500"}`} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Calendar Legend */}
            <div className="flex items-center gap-4 pt-3 mt-3 border-t border-slate-200/50 text-[10px] font-bold text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Public Meetup
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span> Internal Briefing
              </span>
            </div>

          </div>

          {/* Right Sub-Deck: Smart Agenda (NEVER EMPTY) (46%) */}
          <div className="w-full md:w-[46%] flex flex-col justify-between">
            
            <div>
              {/* Header for Focus Day with Admin "+ Add Event" Action */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-blue-200/50">
                <div>
                  <span className="text-[9px] font-black uppercase tracking-widest text-blue-600 block">Agenda Focus</span>
                  <h4 className="text-sm font-extrabold text-[#0F2547]">
                    {selectedDay} {monthName} {currentYear}
                  </h4>
                </div>
                
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-50 text-blue-600 border border-blue-100">
                    {eventsOnSelectedDate.length} {eventsOnSelectedDate.length === 1 ? "Session" : "Sessions"}
                  </span>
                  {!isAddingEvent && (
                    <button 
                      onClick={() => setIsAddingEvent(true)}
                      className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl transition-colors flex items-center gap-1 text-[10px] font-black"
                      title="Schedule Event on this date"
                    >
                      <Plus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Add</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Event Cards, Inline Add Form, or Smart Fallback (No empty void) */}
              <div className="space-y-2.5 max-h-[280px] overflow-y-auto no-scrollbar pr-1">
                <AnimatePresence mode="wait">
                  {isAddingEvent ? (
                    <motion.div 
                      key="admin-add-form"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="space-y-3 p-3.5 bg-white/95 rounded-2xl border border-blue-200 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-blue-700">Schedule Event</span>
                        <span className="text-[9px] font-bold text-slate-400">{selectedDay} {monthName}</span>
                      </div>

                      <div>
                        <label className="block text-[9px] font-black text-slate-500 uppercase tracking-wider mb-1">Event Title</label>
                        <input 
                          type="text" 
                          value={newEvent.title} 
                          onChange={e => setNewEvent({...newEvent, title: e.target.value})} 
                          className="clay-input w-full px-3 py-2 text-xs font-bold" 
                          placeholder="e.g. Reverse Engineering Deep Dive" 
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] font-black text-slate-500 uppercase tracking-wider mb-1">Category</label>
                          <select 
                            value={newEvent.type} 
                            onChange={e => setNewEvent({...newEvent, type: e.target.value})} 
                            className="clay-input w-full px-2.5 py-2 text-xs font-bold bg-white"
                          >
                            <option value="WORKSHOP">Workshop</option>
                            <option value="INTERNAL">Internal Briefing</option>
                            <option value="MEETING">Team Meeting</option>
                            <option value="SHOOT">Broadcast Shoot</option>
                            <option value="CUSTOM">Custom...</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] font-black text-slate-500 uppercase tracking-wider mb-1">Time</label>
                          <input 
                            type="time" 
                            value={newEvent.time} 
                            onChange={e => setNewEvent({...newEvent, time: e.target.value})} 
                            className="clay-input w-full px-2.5 py-2 text-xs font-bold bg-white" 
                          />
                        </div>
                      </div>

                      {newEvent.type === "CUSTOM" && (
                        <input 
                          type="text" 
                          value={newEvent.customType} 
                          onChange={e => setNewEvent({...newEvent, customType: e.target.value})} 
                          className="clay-input w-full px-3 py-2 text-xs font-bold border-amber-200 bg-amber-50" 
                          placeholder="Custom Category (e.g. CTF COMPETITION)" 
                        />
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button 
                          onClick={() => setIsAddingEvent(false)} 
                          className="clay-btn flex-1 py-2 text-[10px] font-bold text-slate-600"
                        >
                          Cancel
                        </button>
                        <button 
                          onClick={handleCreateEvent} 
                          disabled={actionLoading}
                          className="clay-btn-primary flex-1 py-2 text-[10px] font-black shadow-md flex items-center justify-center gap-1"
                        >
                          {actionLoading ? "Saving..." : "Save Event"}
                        </button>
                      </div>
                    </motion.div>
                  ) : eventsOnSelectedDate.length > 0 ? (
                    eventsOnSelectedDate.map((ev) => (
                      <div 
                        key={ev.id}
                        className={`p-3.5 rounded-2xl border transition-all relative group ${
                          ev.description === "INTERNAL" 
                            ? "bg-amber-50/70 border-amber-200 shadow-sm" 
                            : "bg-white border-blue-100 shadow-[2px_4px_12px_rgba(15,37,71,0.04)]"
                        }`}
                      >
                        {/* Admin Delete Action */}
                        <button
                          onClick={() => handleDeleteEvent(ev.id)}
                          disabled={actionLoading}
                          aria-label="Delete Event"
                          className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all disabled:opacity-40"
                          title="Delete Event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        <div className="flex items-start justify-between gap-2 mb-1 pr-6">
                          <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-md tracking-wider ${
                            ev.description === "INTERNAL" 
                              ? "bg-amber-100 text-amber-800" 
                              : "bg-emerald-100 text-emerald-800"
                          }`}>
                            {ev.eventType || "CLUB SESSION"}
                          </span>
                          
                          {ev.description === "INTERNAL" && (
                            <span title="Internal Executive Only" className="text-amber-600">
                              <EyeOff className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>

                        <h5 className="text-xs font-black text-[#0F2547] leading-snug">{ev.title}</h5>
                        
                        <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500 mt-2">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {new Date(ev.eventDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {ev.attendanceSession && (
                            <span className="flex items-center gap-1 text-emerald-600 font-bold">
                              <ScanLine className="w-3 h-3" /> Gate Attached
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    /* SMART UPCOMING ROSTER - PREVENTS EMPTY DEAD SPACE */
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-2xl bg-white/70 border border-white text-center">
                        <MapPin className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                        <p className="text-[11px] font-black text-slate-600">No sessions scheduled on this day</p>
                        <p className="text-[9px] font-semibold text-slate-400 mt-0.5">Showing upcoming events for {monthName}:</p>
                      </div>

                      {upcomingEventsThisMonth.length > 0 ? (
                        upcomingEventsThisMonth.map(ev => {
                          const evDate = new Date(ev.eventDate);
                          return (
                            <div 
                              key={ev.id}
                              onClick={() => setSelectedDay(evDate.getDate())}
                              className="p-3 rounded-xl bg-white/80 border border-blue-100/70 hover:bg-white hover:shadow-sm cursor-pointer transition-all flex items-center justify-between gap-3 group"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex flex-col items-center justify-center font-black leading-none border border-blue-100">
                                  <span className="text-[11px]">{evDate.getDate()}</span>
                                  <span className="text-[7px] uppercase">{evDate.toLocaleDateString("en-US", { month: "short" })}</span>
                                </div>
                                <div className="min-w-0">
                                  <h6 className="text-[11px] font-black text-[#0F2547] truncate group-hover:text-blue-600 transition-colors">{ev.title}</h6>
                                  <span className="text-[9px] font-bold text-slate-400">{ev.eventType}</span>
                                </div>
                              </div>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                            </div>
                          );
                        })
                      ) : (
                        <div className="text-center py-4 space-y-2">
                          <p className="text-[10px] font-bold text-slate-400">No further events scheduled this month.</p>
                          <button 
                            onClick={() => setIsAddingEvent(true)}
                            className="text-[11px] font-black text-blue-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> Schedule First Event
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Bottom Quick-Tip */}
            <div className="pt-3 mt-2 border-t border-blue-200/40 text-[9px] font-bold text-slate-400 flex items-center justify-between">
              <span>{monthName} Month Load: {currentMonthEventCount} Event(s)</span>
              <span className="text-blue-600 font-extrabold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Today: {metrics.todayEvents} Session(s)
              </span>
            </div>

          </div>

        </div>

        {/* SECURE ATTENDANCE GATEWAY TERMINAL (4 Cols) */}
        <div className="lg:col-span-4 clay-card p-6 flex flex-col justify-between relative overflow-hidden group">
          
          {/* Top Security Status Header */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center border shadow-inner bg-emerald-100 text-emerald-700 border-emerald-200">
                <ScanLine className="w-6 h-6" />
              </div>

              <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border bg-emerald-50 text-emerald-700 border-emerald-200 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                {isLiveSessionActive ? "STREAMING LIVE" : "TERMINAL ACTIVE"}
              </span>
            </div>

            <h3 className="text-lg font-black text-[#0F2547] leading-snug">
              Attendance Terminal Gateway
            </h3>
            <p className="text-xs font-semibold text-slate-500 mt-1.5 leading-relaxed">
              Full Supreme Admin clearance. Launch QR check-in sessions, issue 6-character dynamic PIN codes, enforce active countdown timers, and stream verified presence records in real time.
            </p>

            {/* Informational Diagnostics */}
            <div className="mt-4 p-3.5 rounded-2xl bg-white/70 border border-white space-y-2 text-[10px] font-bold">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Security Clearance:</span>
                <span className="text-emerald-600 font-black">Level 1 (Supreme Root)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Scanner Engine:</span>
                <span className="text-[#0F2547]">Dual-Key QR + 6-Char PIN</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Verification Protocol:</span>
                <span className="text-blue-600 font-mono">HMAC-SHA256 Token</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Session Status:</span>
                <span className={isLiveSessionActive ? "text-emerald-600 font-black flex items-center gap-1" : "text-slate-600"}>
                  {isLiveSessionActive ? "🟢 Active Broadcast" : "Idle (Ready to Launch)"}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Action Area */}
          <div className="pt-5 mt-4 border-t border-blue-200/60">
            <button
              onClick={() => navigateTo ? navigateTo("ATTENDANCE") : router.push("/admin/operations?tab=ATTENDANCE")}
              className="w-full clay-btn-primary py-3.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 hover:shadow-lg transition-all"
            >
              <ScanLine className="w-4 h-4" />
              <span>Launch Attendance Terminal</span>
              <ArrowRight className="w-4 h-4 ml-auto" />
            </button>
          </div>

        </div>

      </div>

      {/* ======================================================== */}
      {/* 3. LONG-SCROLL COMMAND SYSTEM: TELEMETRY & OPERATIONS   */}
      {/* (Replaces redundant buttons with a true Mission Deck)   */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* PLATFORM INFRASTRUCTURE & SECURITY MATRIX (7 Cols) */}
        <div className="lg:col-span-7 clay-card p-6 space-y-5 border border-white">
          <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#0F2547] uppercase tracking-wider">Infrastructure &amp; Security Matrix</h3>
                <p className="text-[10px] font-bold text-slate-400">Live health of system pipelines, database connection pools, &amp; security guards.</p>
              </div>
            </div>
            <span className="clay-badge-blue text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase">
              LIVE TELEMETRY
            </span>
          </div>

          {/* 4 Real Telemetry Pillars in 2x2 Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            
            {/* Pillar 1: Real Neon PostgreSQL Ping */}
            <div className="clay-inset p-4 rounded-2xl space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-blue-600" /> Neon Postgres
                </span>
                <span className={`text-[9px] font-black px-2 py-0.5 rounded-md border ${
                  biTelemetry?.dbPing.status === "ERROR"
                    ? "text-red-700 bg-red-50 border-red-200"
                    : "text-emerald-600 bg-emerald-50 border-emerald-200"
                }`}>
                  {biTelemetry ? `${biTelemetry.dbPing.status} (${biTelemetry.dbPing.latencyMs}ms)` : "CHECKING"}
                </span>
              </div>
              <h5 className="text-xs font-black text-[#0F2547]">Database &amp; Calendar Pool</h5>
              <p className="text-[10px] font-semibold text-slate-500">
                {metrics.todayEvents} session(s) today &bull; {events.length} scheduled total
              </p>
            </div>

            {/* Pillar 2: Live Google Drive Storage Meter */}
            <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-600" /> Drive Storage
                </span>
                <h5 className="text-xs font-black text-[#0F2547] truncate">
                  {biTelemetry?.driveQuota.status === "ONLINE"
                    ? `${formatBytesGB(biTelemetry.driveQuota.usageBytes)} / ${formatBytesGB(biTelemetry.driveQuota.limitBytes)}`
                    : "Google Drive Vault"}
                </h5>
                <span className={`inline-block text-[9px] font-black px-2 py-0.5 rounded-md border ${
                  biTelemetry?.driveQuota.status === "ONLINE"
                    ? "text-emerald-600 bg-emerald-50 border-emerald-200"
                    : "text-amber-700 bg-amber-50 border-amber-200"
                }`}>
                  {biTelemetry?.driveQuota.status || "SYNCING"}
                </span>
              </div>
              <RadialProgressRing
                percentage={
                  biTelemetry?.driveQuota.status === "ONLINE" && biTelemetry.driveQuota.limitBytes > 0
                    ? Math.round((biTelemetry.driveQuota.usageBytes / biTelemetry.driveQuota.limitBytes) * 100)
                    : 0
                }
                size={52}
                strokeWidth={5}
                strokeColor="#10B981"
                label="USED"
              />
            </div>

            {/* Pillar 3: Daily Gmail SMTP Quota Guard */}
            <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <MailCheck className="w-3.5 h-3.5 text-purple-600" /> Daily SMTP Quota
                </span>
                <h5 className="text-xs font-black text-[#0F2547] truncate">
                  {biTelemetry ? `${biTelemetry.smtpQuota.remaining} dispatches left` : "Gmail Daily Relay"}
                </h5>
                <span className="inline-block text-[9px] font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 uppercase">
                  {biTelemetry ? `${biTelemetry.smtpQuota.used}/${biTelemetry.smtpQuota.limit}` : "0/480"}
                </span>
              </div>
              <RadialProgressRing
                percentage={Math.round(((biTelemetry?.smtpQuota.used || 0) / (biTelemetry?.smtpQuota.limit || 480)) * 100)}
                size={52}
                strokeWidth={5}
                strokeColor={(biTelemetry?.smtpQuota.used || 0) > 400 ? "#F59E0B" : "#7C3AED"}
                label="SENT"
              />
            </div>

            {/* Pillar 4: Governance & Approval Queue */}
            <div
              onClick={() => onNavigateToTab ? onNavigateToTab("INBOX") : navigateTo ? navigateTo("INBOX") : router.push("/admin/dashboard?tab=INBOX")}
              className="clay-inset p-4 rounded-2xl space-y-1.5 cursor-pointer hover:bg-white/80 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600" /> Governance Queue
                </span>
                <span className={`text-[9px] font-black px-2 py-0.5 rounded-md border ${
                  pendingRequestsCount > 0
                    ? "text-amber-700 bg-amber-50 border-amber-200"
                    : "text-emerald-600 bg-emerald-50 border-emerald-200"
                }`}>
                  {pendingRequestsCount > 0 ? `${pendingRequestsCount} PENDING` : "CLEARED"}
                </span>
              </div>
              <h5 className="text-xs font-black text-[#0F2547]">Executive Approvals</h5>
              <p className="text-[10px] font-semibold text-slate-500">
                {pendingRequestsCount > 0 ? "Action requests awaiting root signature" : `${metrics.activeForms} active form(s) • ${metrics.totalSubmissions} responses`}
              </p>
            </div>

          </div>
        </div>

        {/* FAST GOVERNANCE DISPATCH DECK (5 Cols) */}
        <div className="lg:col-span-5 clay-card p-6 flex flex-col justify-between space-y-4 border border-white">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-blue-200/50 mb-3.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-[#0F2547] uppercase tracking-wider">Mission Fast-Track</h4>
                  <p className="text-[9px] font-bold text-slate-400">Direct pipeline accelerators</p>
                </div>
              </div>
            </div>

            {/* Pipeline Action 1: Presenter Workflow */}
            <div 
              onClick={() => navigateTo ? navigateTo("WORKFLOW") : router.push("/admin/operations?tab=WORKFLOW")}
              className="p-3 rounded-2xl bg-white/90 border border-blue-100 hover:border-blue-300 hover:shadow-sm cursor-pointer transition-all flex items-center justify-between mb-2.5 group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Video className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h5 className="text-xs font-black text-[#0F2547] group-hover:text-blue-600 transition-colors">Presenter Workflow Pipeline</h5>
                  <p className="text-[10px] font-medium text-slate-500 truncate">
                    {slot?.theme ? `Theme: "${slot.theme}"` : "Theme: Not Assigned"} • {selectedStudents.length}/2 Allocated
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all shrink-0 ml-2" />
            </div>

            {/* Pipeline Action 2: Team Access Approvals */}
            <div 
              onClick={() => onNavigateToTab ? onNavigateToTab("TEAM") : navigateTo ? navigateTo("TEAM") : router.push("/admin/dashboard?tab=TEAM")}
              className="p-3 rounded-2xl bg-white/90 border border-blue-100 hover:border-blue-300 hover:shadow-sm cursor-pointer transition-all flex items-center justify-between mb-2.5 group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h5 className="text-xs font-black text-[#0F2547] group-hover:text-amber-700 transition-colors">Executive Team Access</h5>
                    {pendingTeamCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black bg-amber-100 text-amber-800">
                        {pendingTeamCount} PENDING
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] font-medium text-slate-500 truncate">Review promotion requests &amp; role clearance</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-700 group-hover:translate-x-1 transition-all shrink-0 ml-2" />
            </div>

            {/* Pipeline Action 3: Communications Hub */}
            <div 
              onClick={() => navigateTo ? navigateTo("COMMUNICATION") : router.push("/admin/operations?tab=COMMUNICATION")}
              className="p-3 rounded-2xl bg-white/90 border border-blue-100 hover:border-blue-300 hover:shadow-sm cursor-pointer transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h5 className="text-xs font-black text-[#0F2547] group-hover:text-purple-700 transition-colors">Broadcast &amp; Screening Mailer</h5>
                  <p className="text-[10px] font-medium text-slate-500 truncate">Screening invites matrix &amp; mass announcements</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-purple-700 group-hover:translate-x-1 transition-all shrink-0 ml-2" />
            </div>
          </div>

          <div className="pt-3 border-t border-blue-200/40 flex items-center justify-between text-[10px] font-bold text-slate-400">
            <span>Terminal Clearance: ROOT</span>
            <span className="text-blue-600 font-black">All Modules Operational</span>
          </div>
        </div>

      </div>

      {/* ======================================================== */}
      {/* 4. COMMANDBI ANALYTICS: FUNNEL, DEPARTMENTS & AUDIT LOG  */}
      {/* ======================================================== */}
      {biTelemetry && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Conversion Funnel & Departments (7 Cols) */}
          <div className="lg:col-span-7 clay-card p-6 space-y-5 border border-white">
            <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#0F2547] uppercase tracking-wider">Club Conversion Funnel &amp; Demographics</h3>
                  <p className="text-[10px] font-bold text-slate-400">Real member lifecycle progression across signups, forms, and check-ins.</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {[
                { label: "Total Registered Accounts", val: biTelemetry.funnel.totalUsers, color: "bg-blue-600" },
                { label: "Profile Onboarded", val: biTelemetry.funnel.onboardedUsers, color: "bg-indigo-600" },
                { label: "Submitted Form Intake", val: biTelemetry.funnel.uniqueApplicants, color: "bg-purple-600" },
                { label: "Attended Live Sessions", val: biTelemetry.funnel.uniqueAttendees, color: "bg-amber-500" },
                { label: "Completed Bulletin Presenters", val: biTelemetry.funnel.completedPresenters, color: "bg-emerald-600" },
              ].map((step) => {
                const denom = Math.max(1, biTelemetry.funnel.totalUsers);
                const pct = Math.min(100, Math.round((step.val / denom) * 100));
                return (
                  <div key={step.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-700">{step.label}</span>
                      <span className="text-[#0F2547] font-black">{step.val} <span className="text-slate-400 font-semibold">({pct}%)</span></span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(step.val > 0 ? 3 : 0, pct)}%` }}
                        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                        className={`h-full ${step.color} rounded-full`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {biTelemetry.departments.length > 0 && (
              <div className="pt-4 border-t border-blue-200/40 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Top Active Departments</span>
                <div className="flex flex-wrap gap-2">
                  {biTelemetry.departments.map((d) => (
                    <span key={d.department} className="clay-inset px-3 py-1.5 rounded-xl text-xs font-bold text-[#0F2547]">
                      {d.department}: <strong className="text-blue-600">{d.count}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Security AuditLog Timeline (5 Cols) */}
          <div className="lg:col-span-5 saas-card p-6 space-y-4 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-[#0F2547] uppercase tracking-wider">Security Audit Stream</h4>
                  <p className="text-[9px] font-bold text-slate-400">Latest cryptographic action logs</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    placeholder="Filter action or actor..."
                    className="pl-8 pr-3 py-1.5 text-[11px] font-semibold bg-white border border-slate-200/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 w-full sm:w-40"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (filteredAuditLogs.length === 0) return;
                    const header = ["Timestamp", "Action", "Actor Email", "Actor Role", "Target Type", "Target ID"].map(sanitizeCsvCell).join(",");
                    const lines = filteredAuditLogs.map((l) =>
                      [
                        new Date(l.createdAt).toISOString(),
                        l.action,
                        l.actorEmail || "System",
                        l.actorRole || "SYSTEM",
                        l.targetType,
                        l.targetId || "",
                      ]
                        .map(sanitizeCsvCell)
                        .join(",")
                    );
                    const blob = new Blob([[header, ...lines].join("\r\n")], { type: "text/csv;charset=utf-8;" });
                    const link = document.createElement("a");
                    link.href = URL.createObjectURL(blob);
                    link.download = `CyberKrisp_AuditLog_${new Date().toISOString().slice(0, 10)}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(link.href);
                  }}
                  title="Export filtered security audit CSV"
                  className="p-1.5 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-blue-600 cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 max-h-[290px] overflow-y-auto no-scrollbar space-y-2 pr-1">
              {filteredAuditLogs.length === 0 ? (
                <div className="p-6 text-center text-xs font-bold text-slate-400 bg-slate-50/70 border border-slate-200/70 rounded-2xl">
                  {auditFilter.trim() ? "No matching audit logs found." : "No recent audit events logged."}
                </div>
              ) : (
                filteredAuditLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-2xl bg-white/95 border border-slate-200/70 flex items-start justify-between gap-2 text-[11px] hover:border-blue-200 transition-colors">
                    <div className="min-w-0">
                      <span className="font-black text-[#0F2547] block truncate">{log.action.replace(/_/g, " ")}</span>
                      <span className="text-[10px] font-medium text-slate-500 block truncate">
                        {log.actorEmail || "System"} &bull; {log.targetType}
                      </span>
                    </div>
                    <span className="text-[9px] font-bold text-slate-400 shrink-0 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

    </motion.div>
  );
}
