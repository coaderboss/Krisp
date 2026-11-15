"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { 
  getOrCreateCurrentSlot, 
  runAutoQueue, 
  toggleStudentSelection, 
  updateApplicationStatus, 
  fetchAllApplications, 
  getGlobalMedia, 
  getOverviewMetrics, // 🟢 FIX: Added missing import here
  getClubEvents, 
  checkAttendanceClearance,
  sendInvitesToShortlisted,
  sendMassEmails,
  sendDirectEmail
} from "@/actions/admin";
import { submitReviewRequest, getExecutiveGamificationAndAudit } from "@/actions/requests";
import { 
  Video, 
  Send, 
  Settings, 
  Zap, 
  ShieldAlert, 
  CheckCircle2,
  Clock, 
  UserPlus, 
  UserMinus, 
  Search, 
  Lock, 
  MonitorPlay, 
  LayoutTemplate, 
  Calendar as CalendarIcon, 
  FileText, 
  Database, 
  MapPin, 
  EyeOff, 
  ChevronLeft, 
  ChevronRight, 
  Activity, 
  Shield, 
  ScanLine, 
  KeySquare, 
  Loader2,
  Users,
  Sparkles,
  ExternalLink,
  RefreshCw,
  SlidersHorizontal,
  Mail,
  Copy,
  Check,
  ChevronDown,
  X,
  Flame,
  Signal, 
  PlusCircle,
  Trash2,
  UserCheck,
  Trophy,
  Award,
  Crown,
  Medal,
  TrendingUp,
  Compass,
  ArrowRight,
  Code2,
} from "lucide-react";
import SettingsTab from "@/components/admin/SettingsTab";
import AttendancePortal from "@/components/admin/AttendancePortal";
import { motion, AnimatePresence } from "framer-motion";

export default function ExecutiveDashboard() {
  const [activeTab, setActiveTab] = useState<"OVERVIEW" | "WORKFLOW" | "COMMUNICATION" | "SETTINGS">("OVERVIEW");
  const [commSubTab, setCommSubTab] = useState<"SCREENING" | "MASS" | "DIRECT">("SCREENING");
  
  const [loading, setLoading] = useState<string>("init");
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // --- OVERVIEW / COMMAND CENTER STATES ---
  const [metrics, setMetrics] = useState({ 
    activeForms: 0, 
    totalSubmissions: 0, 
    todayEvents: 0,
    totalUsers: 0 
  });
  const [events, setEvents] = useState<any[]>([]);
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [selectedDay, setSelectedDay] = useState<number | null>(today.getDate());
  
  // --- EXECUTIVE GAMIFICATION & AUDIT TELEMETRY ---
  const [execProfile, setExecProfile] = useState<{
    id?: string;
    name?: string;
    email?: string;
    department?: string | null;
    rollNumber?: string | null;
    credits: number;
    approvedRequests: number;
    rejectedRequests: number;
    pendingRequests: number;
    totalSubmitted: number;
    rank: number;
    totalExecutives: number;
  }>({
    credits: 0,
    approvedRequests: 0,
    rejectedRequests: 0,
    pendingRequests: 0,
    totalSubmitted: 0,
    rank: 1,
    totalExecutives: 1,
    department: "",
    name: ""
  });
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [timelineFilter, setTimelineFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [expandedPayloadIds, setExpandedPayloadIds] = useState<Record<string, boolean>>({});

  const toggleExpandPayload = (id: string) => {
    setExpandedPayloadIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredTimeline = useMemo(() => {
    if (timelineFilter === "ALL") return timeline;
    return timeline.filter(t => t.status === timelineFilter);
  }, [timeline, timelineFilter]);

  // --- HORIZONTAL ZIGZAG PATHWAY CONTROLS ---
  const pathwayScrollRef = useRef<HTMLDivElement>(null);
  const [selectedStationIndex, setSelectedStationIndex] = useState<number | null>(null);
  const [isPathwayDragging, setIsPathwayDragging] = useState(false);
  const [pathwayDragStartX, setPathwayDragStartX] = useState(0);
  const [pathwayScrollLeftStart, setPathwayScrollLeftStart] = useState(0);

  const scrollPathway = (direction: "left" | "right") => {
    if (pathwayScrollRef.current) {
      const scrollAmount = 260;
      pathwayScrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth"
      });
    }
  };

  const handlePathwayWheel = (e: React.WheelEvent) => {
    if (pathwayScrollRef.current && e.deltaY !== 0) {
      pathwayScrollRef.current.scrollLeft += e.deltaY * 0.9;
    }
  };

  const handlePathwayMouseDown = (e: React.MouseEvent) => {
    if (!pathwayScrollRef.current) return;
    setIsPathwayDragging(true);
    setPathwayDragStartX(e.pageX - pathwayScrollRef.current.offsetLeft);
    setPathwayScrollLeftStart(pathwayScrollRef.current.scrollLeft);
  };

  const handlePathwayMouseLeaveOrUp = () => {
    setIsPathwayDragging(false);
  };

  const handlePathwayMouseMove = (e: React.MouseEvent) => {
    if (!isPathwayDragging || !pathwayScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - pathwayScrollRef.current.offsetLeft;
    const walk = (x - pathwayDragStartX) * 1.3;
    pathwayScrollRef.current.scrollLeft = pathwayScrollLeftStart - walk;
  };

  // Keyboard navigation for Telemetry Inspector
  useEffect(() => {
    if (selectedStationIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedStationIndex(null);
      if (e.key === "ArrowLeft") {
        setSelectedStationIndex(prev => (prev !== null && prev > 0 ? prev - 1 : prev));
      }
      if (e.key === "ArrowRight") {
        setSelectedStationIndex(prev => (prev !== null && prev < filteredTimeline.length - 1 ? prev + 1 : prev));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedStationIndex, filteredTimeline.length]);
  
  // --- ATTENDANCE SECURITY STATES ---
  const [attendanceAccess, setAttendanceAccess] = useState<"LOCKED" | "PENDING" | "GRANTED">("LOCKED");
  const [isAttendancePortalOpen, setIsAttendancePortalOpen] = useState(false);

  // --- DATA STATES ---
  const [slot, setSlot] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [pendingWorkflowCount, setPendingWorkflowCount] = useState(0);

  // --- COMMUNICATION 1: SCREENING TEMPLATE STATES ---
  const defaultScreeningText = `Hello {{name}},

Congratulations! You have been shortlisted for our upcoming Weekly Cybersecurity Video Bulletin.

Approved Topic: {{topic}}
Screening Schedule: Friday, 4:00 PM IST (UIET Media Cell)

Please prepare 3-4 presentation slides covering the core technical concepts of your topic.

Best regards,
Cybersecurity Club • UIET CSJM University`;

  const [screeningTemplate, setScreeningTemplate] = useState(defaultScreeningText);
  const [emailSubject, setEmailSubject] = useState("Update on your Cyber Bulletin Presenter Application");
  const [copiedTag, setCopiedTag] = useState<string | null>(null);
  const [templateSaved, setTemplateSaved] = useState(false);

  // --- COMMUNICATION 2: MASS BROADCAST STATES ---
  const [massRecipients, setMassRecipients] = useState<{ name: string; email: string }[]>([
    { name: "", email: "" }
  ]);
  const [massSubject, setMassSubject] = useState("Official Club Bulletin & Technical Briefing");
  const [massTemplate, setMassTemplate] = useState(`Hello {{name}},

This is an official announcement from the Cybersecurity Club, UIET CSJMU.

Please stay tuned for upcoming technical workshops, presenter auditions, and bulletin broadcasts.

Best regards,
Executive Editorial Board • CyberKrisp`);

  // --- COMMUNICATION 3: DIRECT MAIL STATES ---
  const [directEmail, setDirectEmail] = useState("");
  const [directName, setDirectName] = useState("");
  const [directSubject, setDirectSubject] = useState("Direct Message from Cybersecurity Club Executive");
  const [directBody, setDirectBody] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [groupField, setGroupField] = useState<string | null>(null);

  // --- MEDIA BROADCASTING STATES ---
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [mediaTitle, setMediaTitle] = useState("Featured Cyber Bulletin Episode");
  const [mediaLimit, setMediaLimit] = useState(1);
  const [mediaUrls, setMediaUrls] = useState<any[]>([]);

  const selectedStudents = slot?.selectedTrainees || [];

  function notify(text: string, type: "success" | "error" = "success") {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 5000);
  }

  // Check clearance state for Attendance Gateway
  async function fetchClearance() {
    try {
      const clearanceRes = await checkAttendanceClearance();
      if (clearanceRes.status === "APPROVED") setAttendanceAccess("GRANTED");
      else if (clearanceRes.status === "PENDING") setAttendanceAccess("PENDING");
      else setAttendanceAccess("LOCKED");
    } catch {
      setAttendanceAccess("LOCKED");
    }
  }

  async function loadDashboardData() {
    try {
      await fetchClearance();

      // 🟢 FIX: Fetching actual metrics. Since requireAdmin now allows EXECUTIVES (updated in admin.ts), 
      // this will fetch actual data without throwing unauthorized errors.
      try {
        const mRes: any = await getOverviewMetrics();
        if (mRes.success && mRes.data) {
          setMetrics({
            activeForms: mRes.data.activeForms || 0,
            totalSubmissions: mRes.data.totalSubmissions || 0,
            todayEvents: mRes.data.todayEvents || 0,
            totalUsers: mRes.data.totalUsers || 0
          });
        }
      } catch (e) {
        console.error("Metrics restricted:", e);
      }
      
      try {
        const eRes: any = await getClubEvents();
        if (eRes.success && eRes.data) {
           setEvents(eRes.data);
        }
      } catch (e) {
         console.error("Events fetch failed:", e);
      }

      const slotData = await getOrCreateCurrentSlot();
      setSlot(slotData);
      
      const appsRes = await fetchAllApplications();
      if (appsRes.success && appsRes.data) {
        const realData = appsRes.data
          .filter((app: any) => app.weeklySlotId !== undefined && app.status !== "RECORDED")
          .map((app: any) => ({
            id: app.id,
            name: app.user?.name || app.name || "Unknown User",
            email: app.user?.email || app.email || "No Email",
            topicInterested: app.topicInterested || app.topic || "Not Specified",
            status: app.status || "WAITING",
            appliedAt: app.appliedAt || app.date || new Date().toISOString(),
            weeklySlotId: app.weeklySlotId || null,
            user: app.user || { name: app.name || "Unknown User", email: app.email || "No Email" },
            dynamicData: app.dynamicData || "{}", 
            description: app.description || "",
            highlightedData: app.highlightedData || null
        }));
        setApplications(realData);
        setPendingWorkflowCount(realData.filter((a: any) => a.status === "WAITING").length);
      }

      const savedTemplate = localStorage.getItem("savedScreeningTemplate");
      if (savedTemplate) setScreeningTemplate(savedTemplate);

      // 🟢 GAMIFICATION & AUDIT TELEMETRY
      try {
        const gRes = await getExecutiveGamificationAndAudit();
        if (gRes.success && gRes.data) {
          setExecProfile(gRes.data.profile);
          setLeaderboard(gRes.data.leaderboard);
          setTimeline(gRes.data.timeline);
        }
      } catch (err) {
        console.error("Failed to load gamification telemetry:", err);
      }

      const mediaRes = await getGlobalMedia();
      if (mediaRes.success && mediaRes.data) {
        setMediaTitle(mediaRes.data.title || "Featured Cyber Bulletin Episode");
        setMediaLimit(mediaRes.data.limit || 1);
        try { 
          const parsed = typeof mediaRes.data.urls === "string" ? JSON.parse(mediaRes.data.urls) : mediaRes.data.urls;
          setMediaUrls(Array.isArray(parsed) ? parsed : []); 
        } catch(e) {
          setMediaUrls([]);
        }
      }
    } catch (error) {
      notify("Failed to load dashboard data. Retrying...", "error");
    } finally {
      setLoading("");
    }
  }

  useEffect(() => {
    loadDashboardData();
  }, []);

  // 🟢 UX FIX: Automatically scroll to top whenever executive activeTab changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [activeTab]);

  // Calendar math
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const monthName = new Date(currentYear, currentMonth).toLocaleString('default', { month: 'long' });

  const eventsOnSelectedDate = useMemo(() => {
    if (!selectedDay) return [];
    return events.filter(ev => {
      const d = new Date(ev.eventDate);
      return d.getDate() === selectedDay && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });
  }, [events, selectedDay, currentMonth, currentYear]);

  // Upcoming events in this month (to ensure agenda is NEVER an empty dead void)
  const upcomingEventsThisMonth = useMemo(() => {
    return events
      .filter(ev => {
        const d = new Date(ev.eventDate);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear && d.getDate() >= (selectedDay || today.getDate());
      })
      .slice(0, 3);
  }, [events, currentMonth, currentYear, selectedDay]);

  const changeMonth = (offset: number) => {
    let newMonth = currentMonth + offset;
    let newYear = currentYear;
    if (newMonth < 0) { newMonth = 11; newYear--; }
    else if (newMonth > 11) { newMonth = 0; newYear++; }
    setCurrentMonth(newMonth);
    setCurrentYear(newYear);
    setSelectedDay(1);
  };

  const jumpToToday = () => {
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    setSelectedDay(today.getDate());
  };

  // Clearance Request handler
  async function handleRequestAttendanceAccess() {
    setLoading("attendance-req");
    try {
      const res = await submitReviewRequest("ATTENDANCE_ACCESS", { note: "Executive requested live attendance terminal clearance." });
      if (res.success) {
        notify("Clearance request dispatched to Supreme Admin.", "success");
        await fetchClearance();
      } else {
        notify(res.error || "Failed to dispatch clearance request", "error");
      }
    } catch {
      notify("Network error requesting clearance.", "error");
    } finally {
      setLoading("");
    }
  }

  // Publish Slot Request
  async function handleRequestPublish() {
    if (!slot?.id) return;
    setLoading("request-publish");
    try {
      const res = await submitReviewRequest("PUBLISH_SLOT", { slotId: slot.id });
      if (res.success) notify(res.message || "Broadcast publish request submitted.", "success"); 
      else notify(res.error || "Failed to request broadcast publish", "error");
    } catch {
      notify("Network error submitting publish request.", "error");
    } finally {
      setLoading("");
    }
  }

  // Template change review request
  async function handleRequestTemplateChange() {
    setLoading("request-template");
    try {
      const res = await submitReviewRequest("UPDATE_MAIL_TEMPLATE", { template: screeningTemplate });
      if (res.success) {
        localStorage.setItem("savedScreeningTemplate", screeningTemplate);
        notify("Template change submitted for Supreme Admin review.", "success");
      } else {
        notify(res.error || "Failed to submit template", "error");
      }
    } catch {
      notify("Network error submitting template.", "error");
    } finally {
      setLoading("");
    }
  }

  function handleSaveLocalDraft() {
    localStorage.setItem("savedScreeningTemplate", screeningTemplate);
    setTemplateSaved(true);
    notify("Template saved as local executive draft.", "success");
    setTimeout(() => setTemplateSaved(false), 3000);
  }

  function insertMergeTag(tag: string, target: "screening" | "mass" = "screening") {
    if (target === "screening") {
      setScreeningTemplate(prev => prev + ` ${tag} `);
    } else {
      setMassTemplate(prev => prev + ` ${tag} `);
    }
    setCopiedTag(tag);
    setTimeout(() => setCopiedTag(null), 2000);
  }

  // 1. Dispatch Screening Invites
  async function handleSendScreeningInvites() {
    if (!slot?.id || selectedStudents.length === 0) {
      return notify("No shortlisted students found in current slot.", "error");
    }
    setLoading("screening-email");
    try {
      const formattedHtml = `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #0F2547; max-width: 600px; margin: 0 auto; line-height: 1.6;">
          <div style="background: #2563EB; padding: 16px 20px; border-radius: 12px; color: #ffffff; font-weight: bold; margin-bottom: 20px;">
            Cybersecurity Club • UIET CSJM University
          </div>
          <div>${screeningTemplate.replace(/\n/g, '<br/>')}</div>
        </div>
      `;
      const res = await sendInvitesToShortlisted(slot.id, formattedHtml);
      if (res.error) {
        // If locked to supreme admin, offer request flow
        notify(res.error, "error");
      } else {
        notify(res.message || "Invites dispatched successfully.", "success");
      }
    } catch (e: any) {
      notify("Failed to transmit invites. Request Supreme Admin authorization.", "error");
    } finally {
      setLoading("");
    }
  }

  // 2. Mass Broadcast Handlers
  const addMassRecipientRow = () => setMassRecipients([...massRecipients, { name: "", email: "" }]);
  const removeMassRecipientRow = (index: number) => setMassRecipients(massRecipients.filter((_, i) => i !== index));
  const updateMassRecipient = (index: number, field: "name" | "email", value: string) => {
    const updated = [...massRecipients];
    updated[index][field] = value;
    setMassRecipients(updated);
  };

  const importAllCandidatesToMass = () => {
    const valid = applications
      .filter((a: any) => a.user?.email && a.user.email !== "No Email")
      .map((a: any) => ({
        name: a.user?.name || a.name || "Student",
        email: a.user?.email || a.email
      }));
    if (valid.length === 0) return notify("No valid candidate emails in pipeline.", "error");
    setMassRecipients(valid);
    notify(`Imported ${valid.length} candidate(s) into broadcast recipients list.`, "success");
  };

  async function handleSendMassEmail(e: React.FormEvent) {
    e.preventDefault();
    const validRecipients = massRecipients.filter(r => r.name && r.email);
    if (validRecipients.length === 0) return notify("Please add at least one recipient.", "error");
    setLoading("mass-email");
    try {
      const res = await sendMassEmails(validRecipients, massSubject, massTemplate.replace(/\n/g, '<br/>'));
      if (res.error) notify(res.error, "error");
      else {
        notify(res.message || "Mass broadcast successful.", "success");
        setMassRecipients([{ name: "", email: "" }]);
      }
    } catch {
      notify("Broadcast restricted. Submit review request to Supreme Admin.", "error");
    } finally {
      setLoading("");
    }
  }

  async function handleRequestMassBroadcast() {
    const validRecipients = massRecipients.filter(r => r.name && r.email);
    if (validRecipients.length === 0) return notify("Please add at least one recipient.", "error");
    setLoading("mass-req");
    try {
      const res = await submitReviewRequest("MASS_BROADCAST_REQUEST", {
        recipients: validRecipients,
        subject: massSubject,
        template: massTemplate
      });
      if (res.success) notify("Broadcast request submitted to Supreme Admin.", "success");
      else notify(res.error || "Failed to submit request", "error");
    } catch {
      notify("Network error submitting broadcast request.", "error");
    } finally {
      setLoading("");
    }
  }

  // 3. Direct Message Handlers
  async function handleSendDirectEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!directEmail || !directSubject || !directBody) {
      return notify("All direct email fields are required.", "error");
    }
    setLoading("direct-email");
    try {
      const formattedHtml = `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #0F2547; max-width: 600px; margin: 0 auto; line-height: 1.6;">
          <div style="background: #0F2547; padding: 14px 18px; border-radius: 10px; color: #ffffff; font-weight: bold; margin-bottom: 16px;">
            Cybersecurity Club • Official Executive Communication
          </div>
          <div>${directBody.replace(/\n/g, '<br/>')}</div>
        </div>
      `;
      const res = await sendDirectEmail(directEmail, directSubject, formattedHtml);
      if (res.error) notify(res.error, "error");
      else {
        notify(res.message || "Direct email dispatched.", "success");
        setDirectBody("");
      }
    } catch {
      notify("Direct email failed. Requires Supreme Admin authorization.", "error");
    } finally {
      setLoading("");
    }
  }

  async function handleAutoQueue() {
    if (!slot?.id) return;
    setLoading("auto-queue");
    try {
      // Cast the response to any
      const res: any = await runAutoQueue(slot.id);
      if (res.error) notify(res.error, "error"); 
      else {
        notify(`Auto-Queue successfully assigned ${res.count || 0} candidate(s).`, "success");
        await loadDashboardData();
      }
    } catch {
      notify("Failed to execute auto-queue", "error");
    } finally {
      setLoading("");
    }
  }

  async function handleToggleSelect(appId: string) {
    if (!slot?.id) return;
    setLoading(appId);
    try {
      // Cast the response to any to bypass the strict type checking on res.error
      const res: any = await toggleStudentSelection(appId, slot.id);
      if (res.error) notify(res.error, "error"); 
      else await loadDashboardData();
    } catch {
      notify("Failed to update candidate slot allocation", "error");
    } finally {
      setLoading("");
    }
  }

  async function handleStatusChange(appId: string, status: string) {
    setLoading(appId);
    try {
      // Cast the string to the expected Prisma enum type explicitly if needed, or leave it cleaner
      const res = await updateApplicationStatus(appId, status as "WAITING" | "SHORTLISTED" | "SCREENING_DONE" | "COMPLETED" | "REJECTED");
      if (res.success) {
        notify(`Application status updated to ${status}`, "success");
        await loadDashboardData();
      } else {
        notify("Failed to update status", "error");
      }
    } catch {
      notify("Status update network error", "error");
    } finally {
      setLoading("");
    }
  }

  // Dynamic grouping options
  const availableGroupFields = Array.from(new Set(
    applications.flatMap((app: any) => {
      try { 
        const data = JSON.parse(app.dynamicData || "{}"); 
        return Object.keys(data).filter(k => !k.startsWith("$ACTION") && typeof data[k] !== "object"); 
      } catch { 
        return []; 
      }
    })
  ));

  // Filtered & Sorted applications
  const processedApps = useMemo(() => {
    return applications.filter((app: any) => {
      const matchesStatus = filter === "ALL" ? true : app.status === filter;
      const searchLower = searchTerm.toLowerCase();
      const userName = app.user?.name || app.name || "";
      const userEmail = app.user?.email || app.email || "";
      const userTopic = app.topicInterested || "";
      const matchesSearch = 
        userName.toLowerCase().includes(searchLower) || 
        userEmail.toLowerCase().includes(searchLower) ||
        userTopic.toLowerCase().includes(searchLower) || 
        (app.dynamicData && app.dynamicData.toLowerCase().includes(searchLower));
      return matchesStatus && matchesSearch;
    }).sort((a: any, b: any) => {
      if (a.status === "COMPLETED" && b.status !== "COMPLETED") return 1;
      if (b.status === "COMPLETED" && a.status !== "COMPLETED") return -1;
      return new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime();
    });
  }, [applications, filter, searchTerm]);

  // Status counts for interactive filter badges
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: applications.length,
      WAITING: 0,
      SHORTLISTED: 0,
      SCREENING_DONE: 0,
      COMPLETED: 0,
      REJECTED: 0,
    };
    applications.forEach(a => {
      if (counts[a.status] !== undefined) counts[a.status]++;
    });
    return counts;
  }, [applications]);

  // Grouping logic
  let groupedApps: Record<string, any[]> = { "All Enrolled Candidates": processedApps };
  if (groupField) {
    groupedApps = {};
    processedApps.forEach((app: any) => {
      let val = "Unspecified";
      try {
        const data = JSON.parse(app.dynamicData || "{}");
        if (data[groupField]) {
          val = Array.isArray(data[groupField]) ? data[groupField].join(", ") : String(data[groupField]);
        }
      } catch {}
      if (!groupedApps[val]) groupedApps[val] = [];
      groupedApps[val].push(app);
    });
  }

  if (loading === "init") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-3xl clay-card border-2 border-white/95 flex items-center justify-center text-blue-600 mb-4 animate-pulse shadow-lg">
          <Activity className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-black text-[#0F2547] uppercase tracking-wider">Loading Operations Command</h2>
        <p className="text-xs font-semibold text-slate-500 mt-1">Connecting to Club Datastream & Broadcast Grid...</p>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen pb-28 text-[#0F2547] selection:bg-blue-200">
      
      {/* GLOBAL TOAST NOTIFICATION */}
      <AnimatePresence>
        {message && (
          <motion.div 
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] max-w-lg w-[90%] px-4"
          >
            <div className={`p-4 rounded-2xl text-xs font-black shadow-xl border flex items-center justify-between gap-3 backdrop-blur-md ${
              message.type === "success" 
                ? "bg-emerald-500/95 text-white border-emerald-400 shadow-emerald-500/20" 
                : "bg-red-500/95 text-white border-red-400 shadow-red-500/20"
            }`}>
              <div className="flex items-center gap-2">
                {message.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <ShieldAlert className="w-4 h-4 shrink-0" />}
                <span>{message.text}</span>
              </div>
              <button onClick={() => setMessage(null)} className="p-1 hover:bg-white/20 rounded-lg transition-colors">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 🟢 FULL-SCREEN RESPONSIVE CONTAINER (Native edge-to-edge max-w-[1600px]) */}
      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">

        {/* ======================================================== */}
        {/* 1. EXECUTIVE CONSOLE HEADER BANNER                       */}
        {/* ======================================================== */}
        <header className="clay-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-2 border-white/95 shadow-md rounded-[32px]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl clay-navy flex items-center justify-center shrink-0 shadow-lg">
              <Shield className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="clay-badge-blue text-[9px] sm:text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider shrink-0">
                  EXECUTIVE CONSOLE
                </span>
                <span className="flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Live Telemetry
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0F2547] tracking-tight">
                Executive Operations Command
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 font-semibold truncate max-w-[240px] sm:max-w-md mt-0.5">
                Presenter pipelines, broadcast roster &amp; attendance clearance
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
            <button 
              onClick={loadDashboardData}
              disabled={loading !== ""}
              title="Refresh datastream"
              className="clay-btn px-4 py-2.5 text-xs font-black flex items-center gap-2 text-slate-700 hover:text-blue-600 shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading !== "" ? "animate-spin text-blue-600" : ""}`} />
              <span className="hidden sm:inline">Sync Data</span>
            </button>
            
            <div className="px-3.5 py-2 rounded-2xl bg-white/70 border border-white shadow-sm text-right hidden sm:block">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Session Date</span>
              <span className="text-xs font-extrabold text-[#0F2547]">
                {today.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>
          </div>
        </header>

        {/* ======================================================== */}
        {/* 2. TOP NAVIGATION BAR (Consolidated 4-Tab Hub)           */}
        {/* ======================================================== */}
        <div className="w-full clay-card p-2 sm:p-2.5 rounded-[28px] border-2 border-white/95 shadow-md">
          <nav className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth w-full p-0.5" aria-label="Executive Tabs">
            
            {/* Tab 1: Overview & Ops */}
            <button
              onClick={() => setActiveTab("OVERVIEW")}
              className={`flex-1 min-w-[140px] sm:min-w-[180px] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl transition-all duration-200 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3 ${
                activeTab === "OVERVIEW"
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/25 scale-[1.01]"
                  : "text-slate-600 hover:text-[#0F2547] hover:bg-white/80"
              }`}
            >
              <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${activeTab === "OVERVIEW" ? "bg-white/20 text-white" : "clay-inset text-slate-500"}`}>
                <Activity className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <span className="text-xs sm:text-sm font-black tracking-tight block truncate">Overview &amp; Ops</span>
                <span className={`text-[10px] hidden sm:block truncate ${activeTab === "OVERVIEW" ? "text-purple-100" : "text-slate-400"}`}>
                  KPIs • Calendar • Gateway
                </span>
              </div>
            </button>

            {/* Tab 2: Presenter Workflow */}
            <button
              onClick={() => setActiveTab("WORKFLOW")}
              className={`flex-1 min-w-[140px] sm:min-w-[180px] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl transition-all duration-200 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3 ${
                activeTab === "WORKFLOW"
                  ? "bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-blue-500/25 scale-[1.01]"
                  : "text-slate-600 hover:text-[#0F2547] hover:bg-white/80"
              }`}
            >
              <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${activeTab === "WORKFLOW" ? "bg-white/20 text-white" : "clay-inset text-slate-500"}`}>
                <Video className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-black tracking-tight block truncate">Workflow</span>
                  <span className={`px-1.5 py-0.2 rounded-md text-[9px] font-black ${activeTab === "WORKFLOW" ? "bg-white/25 text-white" : "bg-blue-100 text-blue-700"}`}>
                    {applications.length}
                  </span>
                </div>
                <span className={`text-[10px] hidden sm:block truncate ${activeTab === "WORKFLOW" ? "text-cyan-100" : "text-slate-400"}`}>
                  Roster • Intake • Queue
                </span>
              </div>
            </button>

            {/* Tab 3: Communication Studio */}
            <button
              onClick={() => setActiveTab("COMMUNICATION")}
              className={`flex-1 min-w-[140px] sm:min-w-[180px] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl transition-all duration-200 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3 ${
                activeTab === "COMMUNICATION"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/25 scale-[1.01]"
                  : "text-slate-600 hover:text-[#0F2547] hover:bg-white/80"
              }`}
            >
              <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${activeTab === "COMMUNICATION" ? "bg-white/20 text-white" : "clay-inset text-slate-500"}`}>
                <Send className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <span className="text-xs sm:text-sm font-black tracking-tight block truncate">Communication</span>
                <span className={`text-[10px] hidden sm:block truncate ${activeTab === "COMMUNICATION" ? "text-emerald-100" : "text-slate-400"}`}>
                  Invites • Mass • Direct
                </span>
              </div>
            </button>

            {/* Tab 4: Form Vault & Settings */}
            <button
              onClick={() => setActiveTab("SETTINGS")}
              className={`flex-1 min-w-[140px] sm:min-w-[180px] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl transition-all duration-200 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3 ${
                activeTab === "SETTINGS"
                  ? "bg-gradient-to-r from-slate-800 to-slate-900 text-white shadow-lg shadow-slate-900/30 scale-[1.01]"
                  : "text-slate-600 hover:text-[#0F2547] hover:bg-white/80"
              }`}
            >
              <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${activeTab === "SETTINGS" ? "bg-white/20 text-white" : "clay-inset text-slate-500"}`}>
                <Settings className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <span className="text-xs sm:text-sm font-black tracking-tight block truncate">Form Vault</span>
                <span className={`text-[10px] hidden sm:block truncate ${activeTab === "SETTINGS" ? "text-slate-300" : "text-slate-400"}`}>
                  Builder • Submissions
                </span>
              </div>
            </button>

          </nav>
        </div>

        {/* ======================================================== */}
        {/* 3. DYNAMIC TAB CONTENT AREA                              */}
        {/* ======================================================== */}
        <div className="pt-1 min-h-[500px]">

          {/* ------------------------------------------------------ */}
          {/* TAB 0: OVERVIEW & TELEMETRY                            */}
          {/* ------------------------------------------------------ */}
          {activeTab === "OVERVIEW" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              
              {/* 5-Column High-Density KPI Ribbon */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
            
            {/* KPI 1: Active Intakes */}
            <div className="clay-card p-4 sm:p-5 flex items-center gap-3.5 group hover:-translate-y-0.5 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-blue-100/70 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200/50 shadow-inner">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Active Forms</span>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">{metrics.activeForms}</h3>
                <span className="text-[10px] font-bold text-blue-600 flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> Live Portal
                </span>
              </div>
            </div>

            {/* KPI 2: Total Processed */}
            <div className="clay-card p-4 sm:p-5 flex items-center gap-3.5 group hover:-translate-y-0.5 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100/70 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200/50 shadow-inner">
                <Database className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Submissions</span>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">{metrics.totalSubmissions}</h3>
                <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Vault Records
                </span>
              </div>
            </div>

            {/* KPI 3: Queue Backlog */}
            <div className="clay-card p-4 sm:p-5 flex items-center gap-3.5 group hover:-translate-y-0.5 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-amber-100/70 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200/50 shadow-inner">
                <Clock className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Queue Backlog</span>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">{pendingWorkflowCount}</h3>
                <span className="text-[10px] font-bold text-amber-600 flex items-center gap-1 mt-0.5">
                  <Flame className="w-3 h-3 text-amber-500" /> Awaiting Review
                </span>
              </div>
            </div>

            {/* KPI 4: Events Scheduled */}
            <div className="clay-card p-4 sm:p-5 flex items-center gap-3.5 group hover:-translate-y-0.5 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-purple-100/70 text-purple-600 flex items-center justify-center shrink-0 border border-purple-200/50 shadow-inner">
                <CalendarIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Club Events</span>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">{events.length}</h3>
                <span className="text-[10px] font-bold text-purple-600 flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span> Calendar Grid
                </span>
              </div>
            </div>

            {/* KPI 5: Weekly Slot Allotments */}
            <div className="clay-card p-4 sm:p-5 flex items-center gap-3.5 group hover:-translate-y-0.5 transition-all col-span-2 sm:col-span-1">
              <div className="w-12 h-12 rounded-2xl bg-indigo-100/70 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-200/50 shadow-inner">
                <Video className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block truncate">Broadcast Slot</span>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] leading-tight">{selectedStudents.length} / 2</h3>
                <span className={`text-[10px] font-bold flex items-center gap-1 mt-0.5 ${selectedStudents.length === 2 ? "text-emerald-600" : "text-indigo-600"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${selectedStudents.length === 2 ? "bg-emerald-500" : "bg-indigo-500"}`}></span> 
                  {selectedStudents.length === 2 ? "Capacity Full" : "Slots Available"}
                </span>
              </div>
            </div>

          </div>

        {/* ======================================================== */}
        {/* 1.5. EXECUTIVE HONOR & GAMIFICATION DECK                 */}
        {/* ======================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          
          {/* LEFT: EXECUTIVE CREDIT VAULT & PERFORMANCE CARD (7 Cols) */}
          <div className="lg:col-span-7 clay-card p-6 sm:p-7 rounded-[32px] border-2 border-white/95 shadow-sm flex flex-col justify-between relative overflow-hidden bg-gradient-to-br from-white via-slate-50/40 to-blue-50/20">
            <div>
              {/* Top Header & Dynamic Tier Badge */}
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-amber-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/25 border-2 border-white/80 shrink-0">
                    <Award className="w-6 h-6 animate-pulse" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Executive Clearance</span>
                    <h3 className="text-base sm:text-lg font-black text-[#0F2547]">Operational Credits Vault</h3>
                  </div>
                </div>

                {/* Tier Badge with Animated Shimmer */}
                <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-amber-100 via-yellow-100 to-amber-200 border border-amber-300 text-amber-950 shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-spin-slow" />
                  <span className="text-[10px] font-black uppercase tracking-wider">
                    {execProfile.credits >= 150 ? "Grand Marshal" : execProfile.credits >= 80 ? "Vanguard Lead" : execProfile.credits >= 30 ? "Club Sentinel" : "Operational Operative"}
                  </span>
                </div>
              </div>

              {/* Central Credit Spotlight & Clearance Rate */}
              <div className="clay-inset p-5 sm:p-6 rounded-3xl border border-slate-200/80 mb-5 bg-white/80">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 block">Verified Operational Balance</span>
                    <div className="flex items-baseline gap-2.5 mt-1.5">
                      <span className="text-4xl sm:text-5xl font-black text-[#0F2547] tracking-tight bg-gradient-to-r from-[#0F2547] via-blue-900 to-indigo-900 bg-clip-text text-transparent">
                        {execProfile.credits}
                      </span>
                      <span className="text-base font-extrabold text-blue-600">Credits</span>
                      <span className="text-xs font-bold text-slate-400">(+{execProfile.credits * 10} XP Telemetry)</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center">
                    <div className="px-4 py-2.5 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-emerald-800 text-right shadow-xs">
                      <span className="text-[9px] font-black uppercase tracking-widest block text-emerald-600">Clearance Win-Rate</span>
                      <span className="text-base font-black flex items-center justify-end gap-1 text-emerald-700">
                        <TrendingUp className="w-4 h-4 text-emerald-600" />
                        {execProfile.approvedRequests + execProfile.rejectedRequests > 0 
                          ? `${Math.round((execProfile.approvedRequests / (execProfile.approvedRequests + execProfile.rejectedRequests)) * 100)}%` 
                          : "100%"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Milestone Progression Bar with Level Nodes */}
                <div className="mt-5 pt-3.5 border-t border-slate-200/60">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-2">
                    <span className="flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-500" />
                      Milestone Level Track
                    </span>
                    <span className="font-black text-[#0F2547]">
                      {execProfile.credits} / {execProfile.credits >= 150 ? "300" : execProfile.credits >= 80 ? "150" : execProfile.credits >= 30 ? "80" : "30"} Credits
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200/90 overflow-hidden relative shadow-inner">
                    <div 
                      className="h-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 rounded-full transition-all duration-700 relative"
                      style={{ 
                        width: `${Math.min(100, Math.max(8, (execProfile.credits / (execProfile.credits >= 150 ? 300 : execProfile.credits >= 80 ? 150 : execProfile.credits >= 30 ? 80 : 30)) * 100))}%` 
                      }}
                    >
                      <div className="absolute inset-0 bg-white/20 animate-pulse" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[9px] font-extrabold text-slate-400 mt-1.5 px-0.5">
                    <span>Operative (0)</span>
                    <span>Sentinel (30)</span>
                    <span>Vanguard (80)</span>
                    <span>Marshal (150+)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 3-Stat Inset Pod Grid */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/90 text-center shadow-xs">
                <span className="text-[9px] font-black uppercase tracking-wider text-emerald-700 block">Approved</span>
                <span className="text-xl font-black text-emerald-950 mt-0.5 block">{execProfile.approvedRequests}</span>
                <span className="text-[9px] font-bold text-emerald-600">+15 cr each</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/90 text-center shadow-xs">
                <span className="text-[9px] font-black uppercase tracking-wider text-amber-700 block">In Review</span>
                <span className="text-xl font-black text-amber-950 mt-0.5 block">{execProfile.pendingRequests}</span>
                <span className="text-[9px] font-bold text-amber-600">Admin Queue</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200 text-center shadow-xs">
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-600 block">Total Dispatched</span>
                <span className="text-xl font-black text-slate-800 mt-0.5 block">{execProfile.totalSubmitted}</span>
                <span className="text-[9px] font-bold text-slate-400">Operations</span>
              </div>
            </div>
          </div>

          {/* RIGHT: TOP 3 EXECUTIVE 3D PODIUM LEADERBOARD (5 Cols) */}
          <div className="lg:col-span-5 clay-card p-6 sm:p-7 rounded-[32px] border-2 border-white/95 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-yellow-400 to-amber-500 text-white flex items-center justify-center shadow-md shadow-amber-500/25 shrink-0 border border-white">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Honor Roll</span>
                    <h3 className="text-base font-black text-[#0F2547]">Top 3 Podium</h3>
                  </div>
                </div>

                <span className="text-[10px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full shadow-xs">
                  Standing: <strong className="text-[#0F2547]">#{execProfile.rank}</strong> of {execProfile.totalExecutives}
                </span>
              </div>

              <p className="text-xs text-slate-500 font-medium mb-5">
                Official podium ranked by verified contributions and approved operations.
              </p>

              {/* 3D Visual Podium Layout (2nd - 1st - 3rd) */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3 items-end pt-4 pb-2">
                {/* 2ND PLACE (SILVER - LEFT) */}
                {(() => {
                  const item = leaderboard.find(x => x.rank === 2) || leaderboard[1];
                  return (
                    <div className="flex flex-col items-center text-center">
                      {/* Avatar / Medal */}
                      <div className="mb-2 relative">
                        {item?.isCurrentUser && (
                          <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase px-1.5 py-0.2 rounded-full bg-blue-600 text-white shadow-xs z-10 whitespace-nowrap">
                            ★ YOU
                          </span>
                        )}
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-slate-200 to-slate-400 text-slate-800 shadow-md flex items-center justify-center font-black text-base border-2 border-white">
                          🥈
                        </div>
                      </div>
                      <h4 className="text-[11px] font-black text-[#0F2547] truncate max-w-[85px]">{item?.name || "Vacant"}</h4>
                      <span className="text-[9px] font-extrabold text-blue-600 block mt-0.5">{item?.credits ?? 0} Cr</span>
                      {/* Pedestal Base */}
                      <div className="w-full h-24 sm:h-28 mt-2 rounded-t-2xl bg-gradient-to-t from-slate-300/80 via-slate-100 to-white/90 border-t-4 border-slate-400 shadow-inner flex flex-col justify-end pb-3 text-center">
                        <span className="text-2xl font-black text-slate-300">2ND</span>
                        <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider">Silver</span>
                      </div>
                    </div>
                  );
                })()}

                {/* 1ST PLACE (GOLD CHAMPION - CENTER - TALLEST) */}
                {(() => {
                  const item = leaderboard.find(x => x.rank === 1) || leaderboard[0];
                  return (
                    <div className="flex flex-col items-center text-center -translate-y-2">
                      {/* Crown & Medal */}
                      <div className="mb-2 relative">
                        <Crown className="w-5 h-5 text-amber-500 absolute -top-4 left-1/2 -translate-x-1/2 animate-bounce" />
                        {item?.isCurrentUser && (
                          <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase px-2 py-0.2 rounded-full bg-blue-600 text-white shadow-md z-10 whitespace-nowrap">
                            ★ YOU
                          </span>
                        )}
                        <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 text-white shadow-lg shadow-amber-500/30 flex items-center justify-center font-black text-xl border-2 border-white animate-pulse">
                          🥇
                        </div>
                      </div>
                      <h4 className="text-xs font-black text-[#0F2547] truncate max-w-[95px]">{item?.name || "Vacant"}</h4>
                      <span className="text-[10px] font-extrabold text-amber-700 block mt-0.5">{item?.credits ?? 0} Cr</span>
                      {/* Pedestal Base */}
                      <div className="w-full h-32 sm:h-36 mt-2 rounded-t-2xl bg-gradient-to-t from-amber-300/80 via-yellow-100 to-amber-50 border-t-4 border-amber-400 shadow-xl shadow-amber-500/20 flex flex-col justify-end pb-4 text-center ring-2 ring-amber-300/40">
                        <span className="text-3xl font-black text-amber-400">1ST</span>
                        <span className="text-[8px] font-black uppercase text-amber-700 tracking-wider">Champion</span>
                      </div>
                    </div>
                  );
                })()}

                {/* 3RD PLACE (BRONZE - RIGHT) */}
                {(() => {
                  const item = leaderboard.find(x => x.rank === 3) || leaderboard[2];
                  return (
                    <div className="flex flex-col items-center text-center">
                      {/* Avatar / Medal */}
                      <div className="mb-2 relative">
                        {item?.isCurrentUser && (
                          <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase px-1.5 py-0.2 rounded-full bg-blue-600 text-white shadow-xs z-10 whitespace-nowrap">
                            ★ YOU
                          </span>
                        )}
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-700 to-orange-800 text-white shadow-md flex items-center justify-center font-black text-sm border-2 border-white">
                          🥉
                        </div>
                      </div>
                      <h4 className="text-[11px] font-black text-[#0F2547] truncate max-w-[85px]">{item?.name || "Vacant"}</h4>
                      <span className="text-[9px] font-extrabold text-amber-800 block mt-0.5">{item?.credits ?? 0} Cr</span>
                      {/* Pedestal Base */}
                      <div className="w-full h-20 sm:h-22 mt-2 rounded-t-2xl bg-gradient-to-t from-orange-200/60 via-amber-100/50 to-white border-t-4 border-amber-600/40 shadow-inner flex flex-col justify-end pb-2 text-center">
                        <span className="text-xl font-black text-amber-600/50">3RD</span>
                        <span className="text-[8px] font-black uppercase text-amber-800 tracking-wider">Bronze</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Bottom Motivation Banner */}
            <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>Your Standing: <strong className="text-[#0F2547]">#{execProfile.rank}</strong></span>
              <span className="text-blue-600 font-black">+15 Cr per approved operation</span>
            </div>
          </div>

        </div>

        {/* ======================================================== */}
        {/* 1.8. HORIZONTAL ZIGZAG PATHWAY & ANIMATED LASER BEAM     */}
        {/* ======================================================== */}
        <div className="clay-card p-6 sm:p-7 rounded-[32px] border-2 border-white/95 shadow-sm space-y-6 overflow-hidden">
          
          {/* Header & Filter / Navigation Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200/70">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center border border-white shadow-md shadow-blue-500/20 shrink-0">
                  <Compass className="w-5 h-5 animate-spin-slow" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-[#0F2547]">
                    Operational Expedition &amp; Activity Pathway
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Horizontal zigzag expedition trail of your operational dispatches and review milestones.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Controls: Filters & Pathway Scroll Buttons */}
            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
              {/* Filter Chips */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 overflow-x-auto">
                <button
                  onClick={() => setTimelineFilter("ALL")}
                  className={`px-3 py-1.5 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                    timelineFilter === "ALL" ? "bg-white text-[#0F2547] shadow-xs" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  All ({timeline.length})
                </button>
                <button
                  onClick={() => setTimelineFilter("APPROVED")}
                  className={`px-3 py-1.5 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-1 ${
                    timelineFilter === "APPROVED" ? "bg-emerald-600 text-white shadow-xs" : "text-slate-500 hover:text-emerald-700"
                  }`}
                >
                  <Check className="w-3 h-3" />
                  Approved ({timeline.filter(t => t.status === "APPROVED").length})
                </button>
                <button
                  onClick={() => setTimelineFilter("PENDING")}
                  className={`px-3 py-1.5 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-1 ${
                    timelineFilter === "PENDING" ? "bg-amber-500 text-white shadow-xs" : "text-slate-500 hover:text-amber-700"
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  Pending ({timeline.filter(t => t.status === "PENDING").length})
                </button>
                <button
                  onClick={() => setTimelineFilter("REJECTED")}
                  className={`px-3 py-1.5 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-1 ${
                    timelineFilter === "REJECTED" ? "bg-red-500 text-white shadow-xs" : "text-slate-500 hover:text-red-700"
                  }`}
                >
                  <X className="w-3 h-3" />
                  Rejected ({timeline.filter(t => t.status === "REJECTED").length})
                </button>
              </div>

              {/* Pathway Scroll Navigation Buttons */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => scrollPathway("left")}
                  className="clay-btn p-2 rounded-xl text-slate-700 hover:text-blue-600 transition-colors shadow-xs cursor-pointer"
                  title="Scroll Pathway Left"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => scrollPathway("right")}
                  className="clay-btn p-2 rounded-xl text-slate-700 hover:text-blue-600 transition-colors shadow-xs cursor-pointer"
                  title="Scroll Pathway Right"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Horizontal Zigzag Trail View */}
          {filteredTimeline.length > 0 ? (
            <div 
              ref={pathwayScrollRef}
              onWheel={handlePathwayWheel}
              onMouseDown={handlePathwayMouseDown}
              onMouseLeave={handlePathwayMouseLeaveOrUp}
              onMouseUp={handlePathwayMouseLeaveOrUp}
              onMouseMove={handlePathwayMouseMove}
              className={`overflow-x-auto overflow-y-hidden py-3 px-3 sm:px-6 relative custom-scrollbar select-none rounded-3xl bg-gradient-to-b from-slate-50/70 via-white to-blue-50/30 border border-slate-200/80 shadow-inner ${
                isPathwayDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
            >
              {(() => {
                const STATION_PITCH = 250;
                const START_OFFSET = 50;
                const stageWidth = Math.max(860, START_OFFSET + filteredTimeline.length * STATION_PITCH + 80);
                const points = filteredTimeline.map((_, i) => ({
                  x: START_OFFSET + i * STATION_PITCH + STATION_PITCH / 2,
                  y: i % 2 === 0 ? 140 : 200
                }));

                let d = "";
                if (points.length === 1) {
                  d = `M ${Math.max(0, points[0].x - 120)} ${points[0].y} L ${points[0].x + 120} ${points[0].y}`;
                } else if (points.length > 1) {
                  d = `M ${Math.max(0, points[0].x - 60)} ${points[0].y} L ${points[0].x} ${points[0].y}`;
                  for (let i = 1; i < points.length; i++) {
                    const prev = points[i - 1];
                    const curr = points[i];
                    const cx = (prev.x + curr.x) / 2;
                    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
                  }
                  d += ` L ${points[points.length - 1].x + 60} ${points[points.length - 1].y}`;
                }

                return (
                  <div 
                    className="relative h-[340px]"
                    style={{ width: stageWidth }}
                  >
                    {/* SVG ANIMATED LASER BEAM PIPELINE */}
                    <svg className="absolute inset-0 pointer-events-none w-full h-full" style={{ zIndex: 1 }}>
                      <defs>
                        <linearGradient id="pathwayLaserBeam" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#3b82f6" />
                          <stop offset="35%" stopColor="#6366f1" />
                          <stop offset="70%" stopColor="#8b5cf6" />
                          <stop offset="100%" stopColor="#06b6d4" />
                        </linearGradient>
                        <filter id="laserGlowEffect" x="-20%" y="-20%" width="140%" height="140%">
                          <feGaussianBlur stdDeviation="3.5" result="blur" />
                          <feComposite in="SourceGraphic" in2="blur" operator="over" />
                        </filter>
                      </defs>

                      {/* Base Guide Track */}
                      <path 
                        d={d} 
                        fill="none" 
                        stroke="#cbd5e1" 
                        strokeWidth="3" 
                        strokeDasharray="6 6" 
                        strokeLinecap="round"
                        opacity="0.55" 
                      />

                      {/* Outer Glow Halo */}
                      <path 
                        d={d} 
                        fill="none" 
                        stroke="#60a5fa" 
                        strokeWidth="6" 
                        strokeLinecap="round"
                        opacity="0.25" 
                        filter="url(#laserGlowEffect)" 
                      />

                      {/* Animated Glowing Laser Conduit (Framer Motion strokeDashoffset) */}
                      <motion.path 
                        d={d} 
                        fill="none" 
                        stroke="url(#pathwayLaserBeam)" 
                        strokeWidth="3.5" 
                        strokeLinecap="round"
                        strokeDasharray="14 10"
                        animate={{ strokeDashoffset: [0, -96] }}
                        transition={{ repeat: Infinity, duration: 2.2, ease: "linear" }}
                        filter="url(#laserGlowEffect)" 
                      />

                      {/* Dynamic Travelling Energy Comet Orb */}
                      {points.length > 1 && (
                        <g>
                          <circle r="5" fill="#38bdf8" filter="url(#laserGlowEffect)">
                            <animateMotion path={d} dur="5s" repeatCount="indefinite" />
                          </circle>
                          <circle r="2.5" fill="#ffffff">
                            <animateMotion path={d} dur="5s" repeatCount="indefinite" />
                          </circle>
                        </g>
                      )}
                    </svg>

                    {/* STATIONS ALONG THE ZIGZAG TRAIL (FRAMER MOTION SCROLL REVEAL) */}
                    {filteredTimeline.map((item, index) => {
                      const isEven = index % 2 === 0;
                      const isApproved = item.status === "APPROVED";
                      const isPending = item.status === "PENDING";
                      const isRejected = item.status === "REJECTED";

                      let actionLabel = item.actionType;
                      let actionDesc = "Operational review request dispatched.";
                      let parsedPayload: any = null;

                      try {
                        parsedPayload = typeof item.payload === "string" ? JSON.parse(item.payload) : item.payload;
                      } catch (e) {}

                      if (item.actionType === "UPDATE_FORM") {
                        actionLabel = "Form Engine Architecture";
                        actionDesc = parsedPayload?.title 
                          ? `Questions updated for "${parsedPayload.title}".` 
                          : "Form questions and settings reconfigured.";
                      } else if (item.actionType === "ATTENDANCE_ACCESS") {
                        actionLabel = "Attendance Terminal Clearance";
                        actionDesc = parsedPayload?.note || "Cryptographic QR scanner unlock requested.";
                      } else if (item.actionType === "PUBLISH_SLOT") {
                        actionLabel = "Weekly Broadcast Slot Release";
                        actionDesc = "Presenter roster submitted for official broadcast.";
                      } else if (item.actionType === "UPDATE_MAIL_TEMPLATE") {
                        actionLabel = "Broadcast Email Template";
                        actionDesc = "Automated outreach template modified.";
                      }

                      const itemDate = new Date(item.createdAt);

                      const stalkGradient = isApproved
                        ? (isEven ? "from-blue-300 to-emerald-400" : "from-emerald-400 to-blue-300")
                        : isPending
                        ? (isEven ? "from-blue-300 to-amber-400" : "from-amber-400 to-blue-300")
                        : (isEven ? "from-blue-300 to-rose-400" : "from-rose-400 to-blue-300");

                      return (
                        <motion.div 
                          key={item.id} 
                          initial={{ opacity: 0, y: isEven ? -26 : 26, scale: 0.9 }}
                          whileInView={{ opacity: 1, y: 0, scale: 1 }}
                          viewport={{ once: false, amount: 0.3 }}
                          transition={{ 
                            type: "spring", 
                            stiffness: 280, 
                            damping: 22,
                            delay: Math.min((index % 5) * 0.05, 0.25)
                          }}
                          className="absolute top-0 h-full flex flex-col items-center select-none"
                          style={{
                            left: START_OFFSET + index * STATION_PITCH,
                            width: STATION_PITCH,
                            zIndex: 10
                          }}
                        >
                          {/* 1. COMPACT SOFT CLAY CARD (Top for Even, Bottom for Odd) */}
                          <motion.div 
                            onClick={() => setSelectedStationIndex(index)}
                            whileHover={{ y: isEven ? -2 : 2, scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className={`absolute w-[220px] bg-white/95 backdrop-blur-md p-3 rounded-2xl border border-white shadow-[0_6px_18px_rgba(15,37,71,0.06),0_1px_3px_rgba(15,37,71,0.04)] hover:shadow-[0_10px_24px_rgba(59,130,246,0.18)] transition-all cursor-pointer group overflow-hidden ${
                              isEven ? "top-[10px]" : "top-[228px]"
                            }`}
                          >
                            {/* Card Accent Top Line */}
                            <div className={`absolute top-0 inset-x-0 h-1 ${
                              isApproved ? "bg-gradient-to-r from-emerald-400 to-teal-500" :
                              isPending ? "bg-gradient-to-r from-amber-400 to-orange-400" :
                              "bg-gradient-to-r from-rose-400 to-red-500"
                            }`} />

                            {/* Card Header: Waypoint & Date */}
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100/80">
                                WP #{String(index + 1).padStart(2, "0")}
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {itemDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                              </span>
                            </div>

                            {/* Action Title */}
                            <h4 className="text-xs font-black text-[#0F2547] leading-snug group-hover:text-blue-600 transition-colors truncate">
                              {actionLabel}
                            </h4>

                            {/* Short Description */}
                            <p className="text-[10.5px] text-slate-500 font-medium truncate mt-0.5 leading-tight">
                              {actionDesc}
                            </p>

                            {/* Reward Pill & Inspect Link */}
                            <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1">
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 ${
                                isApproved ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60" :
                                isPending ? "bg-amber-50 text-amber-800 border border-amber-200/60" :
                                "bg-rose-50 text-rose-800 border border-rose-200/60"
                              }`}>
                                {isApproved ? "+15 Cr 💎" : isPending ? "Pending ⏳" : "Rejected"}
                              </span>

                              <span className="text-[10px] font-bold text-blue-600 flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                                <span>Inspect</span>
                                <ArrowRight className="w-2.5 h-2.5" />
                              </span>
                            </div>
                          </motion.div>

                          {/* 2. GLOWING CONNECTOR STALK */}
                          <div 
                            className={`absolute left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b ${stalkGradient} z-10 ${
                              isEven ? "top-[112px] h-[10px]" : "top-[218px] h-[10px]"
                            }`}
                            style={{
                              boxShadow: isApproved 
                                ? "0 0 6px rgba(16, 185, 129, 0.5)" 
                                : isPending 
                                ? "0 0 6px rgba(245, 158, 11, 0.5)" 
                                : "0 0 6px rgba(239, 68, 68, 0.5)"
                            }}
                          />

                          {/* 3. WAYPOINT NODE ORB (CENTERED ON THE LASER BEAM) */}
                          <motion.div 
                            onClick={() => setSelectedStationIndex(index)}
                            whileHover={{ scale: 1.18 }}
                            whileTap={{ scale: 0.92 }}
                            className={`absolute w-9 h-9 rounded-xl flex items-center justify-center font-black text-white shadow-md cursor-pointer z-20 border-2 border-white transition-all ${
                              isEven ? "top-[122px]" : "top-[182px]"
                            } ${
                              isApproved 
                                ? "bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-emerald-500/30 ring-4 ring-emerald-100/80" 
                                : isPending 
                                ? "bg-gradient-to-br from-amber-400 to-amber-600 shadow-amber-500/30 ring-4 ring-amber-100/80 animate-pulse" 
                                : "bg-gradient-to-br from-rose-400 to-rose-600 shadow-rose-500/30 ring-4 ring-rose-100/80"
                            }`}
                            title={`Inspect Waypoint #${index + 1}`}
                          >
                            {isApproved ? (
                              <CheckCircle2 className="w-4 h-4 text-white" />
                            ) : isPending ? (
                              <Clock className="w-4 h-4 text-white" />
                            ) : (
                              <X className="w-4 h-4 text-white" />
                            )}
                          </motion.div>
                        </motion.div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="text-center py-16 clay-inset rounded-3xl border border-slate-200/80 p-8 space-y-3">
              <Compass className="w-12 h-12 text-blue-500 mx-auto opacity-50 animate-pulse" />
              <h4 className="text-base font-extrabold text-[#0F2547]">No operations found along this pathway</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Submit form adjustments, attendance clearance, or broadcast releases from the sub-tabs to start lighting up stations along your operational expedition.
              </p>
            </div>
          )}
        </div>

        {/* ======================================================== */}
        {/* 1.9. TELEMETRY INSPECTOR MODAL WITH NEXT/PREV CONTROLS  */}
        {/* ======================================================== */}
        {selectedStationIndex !== null && filteredTimeline[selectedStationIndex] && (() => {
          const item = filteredTimeline[selectedStationIndex];
          const hasPrev = selectedStationIndex > 0;
          const hasNext = selectedStationIndex < filteredTimeline.length - 1;

          let parsedPayload: any = null;
          try {
            parsedPayload = typeof item.payload === "string" ? JSON.parse(item.payload) : item.payload;
          } catch (e) {}

          const itemDate = new Date(item.createdAt);
          const isApproved = item.status === "APPROVED";
          const isPending = item.status === "PENDING";

          return (
            <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/75 backdrop-blur-md p-4 animate-in fade-in zoom-in-95">
              <div className="bg-white rounded-[32px] w-full max-w-2xl max-h-[90vh] flex flex-col clay-card shadow-2xl border-2 border-white/95 overflow-hidden">
                
                {/* Header with Navigation and Station Indicator */}
                <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50 via-white to-blue-50/30">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-black uppercase text-blue-700 bg-blue-100/90 px-2.5 py-0.5 rounded-full border border-blue-200">
                        Station #{selectedStationIndex + 1} of {filteredTimeline.length}
                      </span>
                      <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                        isApproved ? "bg-emerald-100 text-emerald-800" : isPending ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"
                      }`}>
                        {item.status}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-[#0F2547] truncate">
                      {item.actionType === "UPDATE_FORM" 
                        ? "Form Engine Architecture" 
                        : item.actionType === "ATTENDANCE_ACCESS" 
                        ? "Attendance Terminal Clearance" 
                        : item.actionType}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Dispatched on {itemDate.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} at {itemDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>

                  {/* Header Nav Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setSelectedStationIndex(prev => (prev !== null && prev > 0 ? prev - 1 : prev))}
                      disabled={!hasPrev}
                      className="clay-btn p-2 rounded-xl text-slate-700 hover:text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed shadow-xs cursor-pointer"
                      title="Previous Station (Left Arrow)"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setSelectedStationIndex(prev => (prev !== null && prev < filteredTimeline.length - 1 ? prev + 1 : prev))}
                      disabled={!hasNext}
                      className="clay-btn p-2 rounded-xl text-slate-700 hover:text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed shadow-xs cursor-pointer"
                      title="Next Station (Right Arrow)"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setSelectedStationIndex(null)}
                      className="w-9 h-9 bg-slate-100 hover:bg-red-100 hover:text-red-600 rounded-xl font-bold flex items-center justify-center transition-colors ml-1 cursor-pointer"
                      title="Close (Esc)"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Body Details */}
                <div className="p-6 overflow-y-auto space-y-4 bg-slate-50/40 flex-1 custom-scrollbar">
                  
                  {/* Status Banner */}
                  <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                    isApproved 
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900" 
                      : isPending 
                      ? "bg-amber-50 border-amber-200 text-amber-900" 
                      : "bg-red-50 border-red-200 text-red-900"
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-white ${
                        isApproved ? "bg-emerald-600" : isPending ? "bg-amber-600" : "bg-red-600"
                      }`}>
                        {isApproved ? <Check className="w-4 h-4" /> : isPending ? <Clock className="w-4 h-4" /> : <X className="w-4 h-4" />}
                      </div>
                      <div>
                        <span className="text-xs font-black block">
                          {isApproved ? "Review Approved & Applied to Production" : isPending ? "Queued for Supreme Admin Authorization" : "Closed / Denied by Administration"}
                        </span>
                        <span className="text-[11px] font-medium opacity-80">
                          {isApproved ? "+15 Executive Credits awarded to your balance" : "Status automatically updates upon admin action"}
                        </span>
                      </div>
                    </div>

                    <span className="text-xs font-black px-3 py-1 rounded-full bg-white/80 border border-current shadow-xs">
                      {isApproved ? "+15 CR 💎" : isPending ? "PENDING ⏳" : "0 CR"}
                    </span>
                  </div>

                  {/* Dispatched Configuration Payload Code Box */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                        <Code2 className="w-4 h-4 text-blue-600" />
                        Dispatched JSON Telemetry
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(JSON.stringify(parsedPayload, null, 2));
                          notify("Configuration JSON copied to clipboard!", "success");
                        }}
                        className="clay-btn px-2.5 py-1 text-[10px] font-black uppercase text-slate-600 hover:text-blue-600 flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy JSON</span>
                      </button>
                    </div>

                    <pre className="p-4 rounded-2xl bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto max-h-64 border border-slate-800 shadow-inner custom-scrollbar">
                      {JSON.stringify(parsedPayload, null, 2)}
                    </pre>
                  </div>

                </div>

                {/* Footer Controls */}
                <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    onClick={() => setSelectedStationIndex(prev => (prev !== null && prev > 0 ? prev - 1 : prev))}
                    disabled={!hasPrev}
                    className="clay-btn px-4 py-2 text-xs font-bold text-slate-700 hover:text-blue-600 flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous Station</span>
                  </button>

                  <span className="text-[10px] text-slate-400 font-bold hidden sm:inline">
                    Use ← and → keyboard keys to browse expedition stations
                  </span>

                  <button
                    onClick={() => setSelectedStationIndex(prev => (prev !== null && prev < filteredTimeline.length - 1 ? prev + 1 : prev))}
                    disabled={!hasNext}
                    className="clay-btn px-4 py-2 text-xs font-bold text-slate-700 hover:text-blue-600 flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span>Next Station</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

              </div>
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* 2. DUAL OPERATIONAL DECK: CALENDAR MATRIX & ATTENDANCE   */}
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
                    <p className="text-[9px] font-bold text-slate-400">Club Sessions & Workshops</p>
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
                  
                  const dayEvents = events.filter(ev => {
                    const d = new Date(ev.eventDate);
                    return d.getDate() === dayNum && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
                  });
                  
                  const hasPublic = dayEvents.some(ev => ev.description !== 'INTERNAL');
                  const hasInternal = dayEvents.some(ev => ev.description === 'INTERNAL');

                  return (
                    <button
                      key={dayNum}
                      onClick={() => setSelectedDay(dayNum)}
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
                {/* Header for Focus Day */}
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-blue-200/50">
                  <div>
                    <span className="text-[9px] font-black uppercase tracking-widest text-blue-600 block">Agenda Focus</span>
                    <h4 className="text-sm font-extrabold text-[#0F2547]">
                      {selectedDay ? `${selectedDay} ${monthName} ${currentYear}` : "Select a Date"}
                    </h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-50 text-blue-600 border border-blue-100">
                    {eventsOnSelectedDate.length} {eventsOnSelectedDate.length === 1 ? "Session" : "Sessions"}
                  </span>
                </div>

                {/* Event Cards or Smart Fallback (No empty void) */}
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto no-scrollbar pr-1">
                  {eventsOnSelectedDate.length > 0 ? (
                    eventsOnSelectedDate.map((ev) => (
                      <div 
                        key={ev.id}
                        className={`p-3.5 rounded-2xl border transition-all ${
                          ev.description === "INTERNAL" 
                            ? "bg-amber-50/70 border-amber-200 shadow-sm" 
                            : "bg-white border-blue-100 shadow-[2px_4px_12px_rgba(15,37,71,0.04)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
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
                        <p className="text-[10px] font-bold text-center text-slate-400 py-3">No further events scheduled this month.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Quick-Tip */}
              <div className="pt-3 mt-2 border-t border-blue-200/40 text-[9px] font-bold text-slate-400 flex items-center justify-between">
                <span>Total Month Load: {events.length} Event(s)</span>
                <span className="text-blue-600">Sync with Google Calendar</span>
              </div>

            </div>

          </div>

          {/* SECURE ATTENDANCE GATEWAY TERMINAL (4 Cols) */}
          <div className="lg:col-span-4 clay-card p-6 flex flex-col justify-between relative overflow-hidden group">
            
            {/* Top Security Status Header */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-inner ${
                  attendanceAccess === "GRANTED"
                    ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                    : attendanceAccess === "PENDING"
                    ? "bg-amber-100 text-amber-700 border-amber-200 animate-pulse"
                    : "bg-blue-100/70 text-blue-600 border-blue-200"
                }`}>
                  {attendanceAccess === "GRANTED" ? (
                    <ScanLine className="w-6 h-6" />
                  ) : attendanceAccess === "PENDING" ? (
                    <Clock className="w-6 h-6" />
                  ) : (
                    <KeySquare className="w-6 h-6" />
                  )}
                </div>

                <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                  attendanceAccess === "GRANTED" 
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200" 
                    : attendanceAccess === "PENDING"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-red-50 text-red-600 border-red-200"
                }`}>
                  {attendanceAccess === "GRANTED" ? "TERMINAL ACTIVE" : attendanceAccess === "PENDING" ? "REVIEW IN PROGRESS" : "GATEWAY LOCKED"}
                </span>
              </div>

              <h3 className="text-lg font-black text-[#0F2547] leading-snug">
                Attendance Terminal
              </h3>
              <p className="text-xs font-semibold text-slate-500 mt-1.5 leading-relaxed">
                {attendanceAccess === "GRANTED"
                  ? "Clearance verified. Launch scanner to record student attendances, issue time tokens, or verify QR codes."
                  : attendanceAccess === "PENDING"
                  ? "Access request is currently queued for Supreme Admin authorization. Real-time poll active."
                  : "Attendance scanning requires explicit cryptographic clearance from the Supreme Admin."}
              </p>

              {/* Informational Diagnostics */}
              <div className="mt-4 p-3.5 rounded-2xl bg-white/70 border border-white space-y-2 text-[10px] font-bold">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Security Clearance:</span>
                  <span className={attendanceAccess === "GRANTED" ? "text-emerald-600 font-black" : "text-[#0F2547]"}>
                    {attendanceAccess === "GRANTED" ? "Level 1 (Full Access)" : "Level 0 (Restricted)"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Scanner Engine:</span>
                  <span className="text-[#0F2547]">QR + 6-Char Code</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Verification Protocol:</span>
                  <span className="text-blue-600 font-mono">HMAC-SHA256 Token</span>
                </div>
              </div>
            </div>

            {/* Bottom Action Area */}
            <div className="pt-5 mt-4 border-t border-blue-200/60">
              {attendanceAccess === "LOCKED" && (
                <button
                  onClick={handleRequestAttendanceAccess}
                  disabled={loading === "attendance-req"}
                  className="w-full clay-btn-primary py-3.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 hover:shadow-lg transition-all"
                >
                  {loading === "attendance-req" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Dispatching Request...</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-4 h-4" />
                      <span>Request Terminal Clearance</span>
                    </>
                  )}
                </button>
              )}

              {attendanceAccess === "PENDING" && (
                <div className="space-y-2">
                  <div className="w-full py-3 px-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-inner">
                    <Clock className="w-4 h-4 animate-pulse text-amber-600" />
                    <span>Awaiting Admin Approval</span>
                  </div>
                  <button
                    onClick={fetchClearance}
                    className="w-full py-2 text-[10px] font-black uppercase tracking-wider text-slate-500 hover:text-blue-600 flex items-center justify-center gap-1 transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" /> Check Clearance Now
                  </button>
                </div>
              )}

              {attendanceAccess === "GRANTED" && (
                <button
                  onClick={() => setIsAttendancePortalOpen(true)}
                  className="w-full py-3.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all active:scale-95 cursor-pointer"
                >
                  <ScanLine className="w-4 h-4" />
                  <span>Launch Attendance Gateway</span>
                </button>
              )}
            </div>

          </div>

        </div>

            </div>
          )}

          {/* ------------------------------------------------------ */}
          {/* TAB 1: PRESENTER WORKFLOW                              */}
          {/* ------------------------------------------------------ */}
          {activeTab === "WORKFLOW" && (
            <div className="space-y-6">

              {/* MEDIA BROADCASTING BANNER */}
              <div className="clay-card p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 border border-red-200">
                    <MonitorPlay className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-black uppercase tracking-widest text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100">
                        Global Broadcast Channel
                      </span>
                      <span className="text-[9px] font-bold text-slate-400">
                        Limit: {mediaLimit} featured
                      </span>
                    </div>
                    <h3 className="text-base font-black text-[#0F2547] mt-0.5">{mediaTitle}</h3>
                    <p className="text-xs font-semibold text-slate-500">
                      {mediaUrls.length} media item(s) configured for Program Home hero player.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 w-full md:w-auto">
                  <button
                    onClick={() => setIsPreviewOpen(true)}
                    className="clay-btn px-4 py-2.5 text-xs font-black flex items-center justify-center gap-2 text-slate-700 flex-1 md:flex-none"
                  >
                    <LayoutTemplate className="w-4 h-4 text-blue-600" />
                    <span>Preview Hero Player</span>
                  </button>
                  <button
                    onClick={() => notify("Global media configuration is governed under Supreme Admin clearance.", "error")}
                    className="px-4 py-2.5 rounded-2xl text-xs font-bold text-slate-400 bg-slate-100 border border-slate-200 flex items-center justify-center gap-1.5 cursor-not-allowed flex-1 md:flex-none"
                    title="Governed by Supreme Admin"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Admin Governed</span>
                  </button>
                </div>
              </div>

              {/* WEEKLY BROADCAST CONFIG (2 ALLOTMENT PODS) */}
              <div className="clay-card p-6 sm:p-7 space-y-6">
                
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-blue-200/50">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                        slot?.isPublished
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}>
                        {slot?.isPublished ? "🟢 Active on Public Program Home" : "🟡 Hidden from Public View"}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">
                        {slot?.theme || "Weekly Technical Bulletin"}
                      </span>
                    </div>
                    <h2 className="text-xl font-black text-[#0F2547]">Weekly Broadcast Roster</h2>
                    <p className="text-xs font-semibold text-slate-500 mt-0.5">
                      Each episode accommodates exactly 2 student presenters vetted through technical screening.
                    </p>
                  </div>

                  {/* Actions: Request Publish & Auto Queue */}
                  <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
                    <button
                      onClick={handleRequestPublish}
                      disabled={loading === "request-publish" || !slot?.id}
                      className="clay-btn px-4 py-2.5 text-xs font-black flex items-center justify-center gap-2 text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-200 flex-1 lg:flex-none"
                    >
                      {loading === "request-publish" ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4 text-amber-600" />}
                      <span>Request Publish</span>
                    </button>

                    <button
                      onClick={handleAutoQueue}
                      disabled={loading === "auto-queue" || selectedStudents.length >= 2}
                      className={`clay-btn-primary px-5 py-2.5 text-xs font-black flex items-center justify-center gap-2 flex-1 lg:flex-none ${
                        selectedStudents.length >= 2 ? "opacity-50 cursor-not-allowed" : ""
                      }`}
                    >
                      {loading === "auto-queue" ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Zap className="w-4 h-4 text-amber-300" />}
                      <span>Execute Auto-Queue</span>
                    </button>
                  </div>
                </div>

                {/* 2 Roster Speaker Pods */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {[0, 1].map((index) => {
                    const trainee = selectedStudents[index];
                    return trainee ? (
                      <div 
                        key={trainee.id}
                        className="clay-card p-5 sm:p-6 rounded-3xl border-2 border-white/95 shadow-sm flex flex-col justify-between gap-4 group hover:border-blue-300 transition-all"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white font-black flex items-center justify-center text-sm shadow-md shadow-blue-500/20">
                                {trainee.user?.name?.slice(0, 2).toUpperCase() || "PR"}
                              </div>
                              <div>
                                <span className="text-[9px] font-black uppercase tracking-widest text-blue-600">
                                  Presenter Allotment #{index + 1}
                                </span>
                                <h4 className="text-base font-black text-[#0F2547] leading-tight">
                                  {trainee.user?.name || "Student Presenter"}
                                </h4>
                                <p className="text-[11px] font-semibold text-slate-500">
                                  {trainee.user?.email || "No email on record"}
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={() => handleToggleSelect(trainee.id)}
                              disabled={loading === trainee.id}
                              className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 flex items-center gap-1.5 transition-colors"
                            >
                              {loading === trainee.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserMinus className="w-3 h-3" />}
                              <span>Revoke</span>
                            </button>
                          </div>

                          <div className="mt-4 p-3 rounded-xl clay-inset text-xs font-bold text-slate-700">
                            <span className="text-[9px] font-black uppercase tracking-wider text-blue-600 block mb-0.5">Presentation Subject</span>
                            <span className="text-[#0F2547]">{trainee.topicInterested}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 pt-2 border-t border-slate-100">
                          <span>Status: Confirmed Speaker</span>
                          <span className="text-emerald-600 flex items-center gap-1 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Recording Stage Ready
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div 
                        key={index}
                        className="clay-card p-6 rounded-3xl border-2 border-dashed border-blue-200/80 flex flex-col items-center justify-center text-center space-y-2.5 min-h-[170px]"
                      >
                        <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-500 flex items-center justify-center shadow-inner">
                          <UserPlus className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-xs font-black uppercase tracking-wider text-slate-500 block">
                            Presenter Allotment #{index + 1} (Unassigned)
                          </span>
                          <p className="text-[11px] font-semibold text-slate-400 mt-0.5 max-w-xs">
                            Select a shortlisted candidate from the pipeline below or click Auto-Queue.
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

              </div>

              {/* CANDIDATE PIPELINE & ENROLLMENT REGISTRY */}
              <div className="clay-card p-6 sm:p-7 space-y-6">
                
                {/* Pipeline Header & Controls */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-blue-200/50">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-black uppercase tracking-widest text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                        Talent Queue
                      </span>
                      <span className="text-xs font-extrabold text-[#0F2547]">
                        {processedApps.length} Candidates Displayed
                      </span>
                    </div>
                    <h3 className="text-xl font-black text-[#0F2547]">Candidate Intake Pipeline</h3>
                  </div>

                  {/* Search and Group By Tools */}
                  <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                    <div className="relative flex-1 sm:w-64 min-w-[200px]">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search student or topic..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="clay-input w-full pl-9 pr-4 py-2.5 text-xs font-bold"
                      />
                    </div>

                    {availableGroupFields.length > 0 && (
                      <div className="relative min-w-[140px]">
                        <select
                          value={groupField || ""}
                          onChange={(e) => setGroupField(e.target.value || null)}
                          className="clay-input w-full px-3 py-2.5 text-xs font-black appearance-none cursor-pointer pr-8"
                        >
                          <option value="">Group By: None</option>
                          {availableGroupFields.map(f => (
                            <option key={f} value={f}>Group By: {f}</option>
                          ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Status Filter Badges with DYNAMIC COUNTS */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth pb-2 pt-1">
                  {[
                    { id: "ALL", label: "All Candidates" },
                    { id: "WAITING", label: "Waiting Review" },
                    { id: "SHORTLISTED", label: "Shortlisted" },
                    { id: "SCREENING_DONE", label: "Screening Done" },
                    { id: "COMPLETED", label: "Completed" },
                    { id: "REJECTED", label: "Archived/Rejected" }
                  ].map((tab) => {
                    const isActive = filter === tab.id;
                    const count = statusCounts[tab.id] || 0;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setFilter(tab.id)}
                        className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
                          isActive
                            ? "bg-[#0F2547] text-white shadow-md shadow-navy-deep/20"
                            : "clay-btn text-slate-600 hover:text-[#0F2547]"
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black ${
                          isActive ? "bg-white/20 text-white" : "bg-blue-100 text-blue-700"
                        }`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Candidate Rows Container */}
                <div className="space-y-6">
                  {Object.entries(groupedApps).map(([groupName, apps]) => {
                    if (apps.length === 0) return null;
                    return (
                      <div key={groupName} className="space-y-3">
                        {groupField && (
                          <div className="flex items-center gap-2 pt-2">
                            <span className="text-xs font-black uppercase tracking-widest text-[#0F2547] clay-card px-3 py-1 rounded-xl border border-white shadow-sm">
                              📁 {groupName}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">({apps.length} records)</span>
                          </div>
                        )}

                        <div className="space-y-3">
                          {apps.map((app: any, index: number) => {
                            const isSelectedInSlot = app.weeklySlotId === slot?.id;
                            
                            return (
                              <div
                                key={app.id}
                                className={`clay-card p-4 sm:p-5 rounded-3xl border-2 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                                  isSelectedInSlot
                                    ? "border-blue-500 shadow-md shadow-blue-500/10 bg-blue-50/50"
                                    : "border-white/95 hover:border-blue-200 hover:shadow-md"
                                } ${app.status === "COMPLETED" ? "opacity-75" : ""}`}
                              >
                                
                                {/* Left Info Deck */}
                                <div className="space-y-2.5 flex-1 min-w-0">
                                  
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 font-black text-[10px] flex items-center justify-center border border-blue-100">
                                      {index + 1}
                                    </span>
                                    
                                    <h4 className="text-sm font-black text-[#0F2547] truncate max-w-sm">
                                      {app.user?.name || app.name}
                                    </h4>

                                    <span className="text-xs font-semibold text-slate-400 truncate max-w-[200px]">
                                      {app.user?.email || app.email}
                                    </span>

                                    {/* Status Badge */}
                                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                      app.status === "WAITING"
                                        ? "bg-amber-50 text-amber-700 border-amber-200"
                                        : app.status === "SHORTLISTED"
                                        ? "bg-blue-50 text-blue-700 border-blue-200"
                                        : app.status === "SCREENING_DONE"
                                        ? "bg-purple-50 text-purple-700 border-purple-200"
                                        : app.status === "COMPLETED"
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : "bg-red-50 text-red-700 border-red-200"
                                    }`}>
                                      {app.status}
                                    </span>

                                    {isSelectedInSlot && (
                                      <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-blue-600 text-white">
                                        Allotted in Active Slot
                                      </span>
                                    )}
                                  </div>

                                  {/* Dynamic Attributes & Subject */}
                                  <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-8">
                                    <div className="clay-inset px-2.5 py-1 rounded-xl text-[11px] font-semibold text-slate-700">
                                      <strong className="text-blue-600 font-extrabold uppercase mr-1">Subject:</strong>
                                      <span>{app.topicInterested}</span>
                                    </div>

                                    {(() => {
                                      let highlights: Record<string, any> = {};
                                      try { if (app.highlightedData) highlights = JSON.parse(app.highlightedData); } catch (e) {}
                                      return Object.entries(highlights).slice(0, 3).map(([k, v]) => (
                                        <div key={k} className="clay-inset px-2.5 py-1 rounded-xl text-[11px] font-semibold text-slate-700">
                                          <strong className="text-slate-500 font-extrabold uppercase mr-1">{k}:</strong>
                                          <span>{String(v)}</span>
                                        </div>
                                      ));
                                    })()}
                                  </div>

                                </div>

                                {/* Right Action Pipeline */}
                                <div className="flex flex-wrap items-center gap-2 self-start lg:self-center shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 w-full lg:w-auto">
                                  
                                  {/* Status Advancer Dropdown */}
                                  <div className="relative">
                                    <select
                                      value={app.status}
                                      onChange={(e) => handleStatusChange(app.id, e.target.value)}
                                      disabled={loading === app.id}
                                      className="clay-input px-3 py-1.5 text-xs font-black pr-7 cursor-pointer"
                                    >
                                      <option value="WAITING">Status: Waiting</option>
                                      <option value="SHORTLISTED">Status: Shortlisted</option>
                                      <option value="SCREENING_DONE">Status: Screening Done</option>
                                      <option value="COMPLETED">Status: Completed</option>
                                      <option value="REJECTED">Status: Rejected</option>
                                    </select>
                                    <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  </div>

                                  {/* Assign/Revoke Slot Button */}
                                  {app.status !== "COMPLETED" && (
                                    <button
                                      onClick={() => handleToggleSelect(app.id)}
                                      disabled={loading === app.id}
                                      className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-sm border ${
                                        isSelectedInSlot
                                          ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"
                                          : "bg-blue-600 text-white border-blue-500 hover:bg-blue-700"
                                      }`}
                                    >
                                      {loading === app.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : isSelectedInSlot ? (
                                        <UserMinus className="w-3.5 h-3.5" />
                                      ) : (
                                        <UserPlus className="w-3.5 h-3.5" />
                                      )}
                                      <span>{isSelectedInSlot ? "Revoke Slot" : "Assign Slot"}</span>
                                    </button>
                                  )}

                                </div>

                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {processedApps.length === 0 && (
                    <div className="p-12 text-center rounded-2xl bg-white/70 border border-white">
                      <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <h4 className="text-sm font-black text-[#0F2547]">No candidates found</h4>
                      <p className="text-xs font-semibold text-slate-400 mt-1">
                        Try modifying your search query or filter selection.
                      </p>
                    </div>
                  )}
                </div>

              </div>

            </div>
          )}

          {/* ------------------------------------------------------ */}
          {/* TAB 2: COMMUNICATION STUDIO (SCREENING, MASS & DIRECT) */}
          {/* ------------------------------------------------------ */}
          {activeTab === "COMMUNICATION" && (
            <div className="space-y-6">

              {/* Studio Header Card with Sub-Tab Selector */}
              <div className="clay-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200">
                    <Mail className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase tracking-widest text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                      Editorial & Dispatch
                    </span>
                    <h3 className="text-xl font-black text-[#0F2547] mt-0.5">Communication Studio</h3>
                    <p className="text-xs font-semibold text-slate-500">
                      Author screening invitations, dispatch batch announcements, or send direct inquiries through official relay.
                    </p>
                  </div>
                </div>

                {/* Sub-Tab Switcher: Screening vs Mass vs Direct */}
                <div className="flex bg-white/70 p-1.5 rounded-2xl border border-white shadow-inner overflow-x-auto no-scrollbar gap-1 shrink-0 w-full md:w-auto">
                  <button
                    onClick={() => setCommSubTab("SCREENING")}
                    className={`flex-1 md:flex-none px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
                      commSubTab === "SCREENING" ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25" : "text-slate-600 hover:text-blue-600 hover:bg-white"
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Screening Invites</span>
                  </button>
                  <button
                    onClick={() => setCommSubTab("MASS")}
                    className={`flex-1 md:flex-none px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
                      commSubTab === "MASS" ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25" : "text-slate-600 hover:text-blue-600 hover:bg-white"
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Mass Broadcast</span>
                  </button>
                  <button
                    onClick={() => setCommSubTab("DIRECT")}
                    className={`flex-1 md:flex-none px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
                      commSubTab === "DIRECT" ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25" : "text-slate-600 hover:text-blue-600 hover:bg-white"
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Direct Message</span>
                  </button>
                </div>
              </div>

              {/* ---------------------------------------------------- */}
              {/* SUB-TAB 1: SHORTLIST SCREENING INVITES               */}
              {/* ---------------------------------------------------- */}
              {commSubTab === "SCREENING" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  
                  {/* Left: Template Editor (7 Cols) */}
                  <div className="lg:col-span-7 clay-card p-6 space-y-5">
                    
                    <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
                      <h4 className="text-sm font-black text-[#0F2547] uppercase tracking-wider flex items-center gap-2">
                        <Send className="w-4 h-4 text-blue-600" /> Screening Invite Template
                      </h4>
                      <span className="text-[10px] font-bold text-slate-400">Slot Presenters Targeted: {selectedStudents.length}</span>
                    </div>

                    {/* Subject Line */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Email Subject
                      </label>
                      <input
                        type="text"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        placeholder="Enter dispatch subject..."
                        className="clay-input w-full px-4 py-2.5 text-xs font-bold"
                      />
                    </div>

                    {/* Variable Tag Inserters */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Available Merge Tags (Click to inject):
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {["{{name}}", "{{topic}}", "{{date}}", "{{portal_url}}"].map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => insertMergeTag(tag, "screening")}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-mono font-bold border border-blue-200 hover:bg-blue-100 transition-colors flex items-center gap-1"
                          >
                            <span>{tag}</span>
                            {copiedTag === tag ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 opacity-50" />}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Template Textarea */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Message Body (Plaintext with Automatic HTML Formatting)
                      </label>
                      <textarea
                        rows={9}
                        value={screeningTemplate}
                        onChange={(e) => setScreeningTemplate(e.target.value)}
                        className="clay-input w-full p-4 text-xs font-mono leading-relaxed"
                        placeholder="Type your screening invite..."
                      />
                    </div>

                    {/* Footer Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-blue-200/50">
                      <button
                        onClick={handleSaveLocalDraft}
                        className="clay-btn px-4 py-2.5 text-xs font-black flex items-center gap-1.5 text-slate-700"
                      >
                        {templateSaved ? <Check className="w-4 h-4 text-emerald-600" /> : <FileText className="w-4 h-4" />}
                        <span>{templateSaved ? "Saved to Browser" : "Save Draft"}</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={handleRequestTemplateChange}
                          disabled={loading === "request-template"}
                          className="clay-btn px-4 py-2.5 text-xs font-black flex items-center gap-2 text-purple-700 border-purple-200 hover:bg-purple-50"
                        >
                          {loading === "request-template" ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
                          <span>Submit for Admin Review</span>
                        </button>

                        <button
                          onClick={handleSendScreeningInvites}
                          disabled={loading === "screening-email" || selectedStudents.length === 0}
                          className={`clay-btn-primary px-5 py-2.5 text-xs font-black flex items-center gap-2 ${
                            selectedStudents.length === 0 ? "opacity-50 cursor-not-allowed" : ""
                          }`}
                        >
                          {loading === "screening-email" ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Send className="w-4 h-4" />}
                          <span>Dispatch to {selectedStudents.length} Presenter(s)</span>
                        </button>
                      </div>
                    </div>

                  </div>

                  {/* Right: Live Simulated Student Email Preview (5 Cols) */}
                  <div className="lg:col-span-5 clay-card p-6 space-y-4">
                    
                    <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
                      <h4 className="text-sm font-black text-[#0F2547] uppercase tracking-wider flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-500" /> Live Student Preview
                      </h4>
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                        Simulated View
                      </span>
                    </div>

                    {/* Mock Email Frame */}
                    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden text-xs">
                      
                      {/* Mock Email Headers */}
                      <div className="bg-slate-50 p-4 border-b border-slate-100 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 font-bold">From:</span>
                          <span className="font-extrabold text-[#0F2547]">Cyber Bulletin Team &lt;editorial@csjmu.ac.in&gt;</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 font-bold">To:</span>
                          <span className="font-semibold text-slate-700">Deepak Yadav &lt;student@csjmu.ac.in&gt;</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 font-bold">Subject:</span>
                          <span className="font-black text-[#0F2547] truncate">{emailSubject || "Presentation Update"}</span>
                        </div>
                      </div>

                      {/* Mock Email Content Interpolated */}
                      <div className="p-5 space-y-4 text-slate-700 leading-relaxed font-sans min-h-[220px]">
                        <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100/70 mb-3 flex items-center gap-2 text-blue-900 font-bold text-[11px]">
                          <Shield className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>Official Communication • UIET Cybersecurity Club</span>
                        </div>

                        <div className="whitespace-pre-line text-xs font-medium text-slate-800">
                          {screeningTemplate
                            .replace(/{{name}}/g, "Deepak Yadav")
                            .replace(/{{topic}}/g, "Zero-Trust Architecture in Cloud Infrastructures")
                            .replace(/{{date}}/g, new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }))
                            .replace(/{{portal_url}}/g, "https://cyber-bulletin.csjmu.ac.in/dashboard")}
                        </div>

                        <div className="pt-4 border-t border-slate-100 text-[10px] text-slate-400">
                          This is an automated dispatch issued under Executive Editorial Clearance.
                        </div>
                      </div>

                    </div>

                  </div>

                </div>
              )}

              {/* ---------------------------------------------------- */}
              {/* SUB-TAB 2: MASS BROADCAST                            */}
              {/* ---------------------------------------------------- */}
              {commSubTab === "MASS" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  
                  {/* Left: Mass Broadcast Editor (7 Cols) */}
                  <form onSubmit={handleSendMassEmail} className="lg:col-span-7 clay-card p-6 space-y-5">
                    <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
                      <div>
                        <h4 className="text-sm font-black text-[#0F2547] uppercase tracking-wider flex items-center gap-2">
                          <Users className="w-4 h-4 text-blue-600" /> Mass Broadcast Dispatcher
                        </h4>
                        <p className="text-[10px] font-semibold text-slate-500 mt-0.5">Send custom broadcasts to multiple candidates simultaneously.</p>
                      </div>
                      
                      <button
                        type="button"
                        onClick={importAllCandidatesToMass}
                        className="px-3 py-1.5 rounded-xl text-xs font-black text-blue-600 bg-blue-50 border border-blue-200 hover:bg-blue-100 transition-colors flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Import All ({applications.length})</span>
                      </button>
                    </div>

                    {/* Recipients Rows */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                          Recipients ({massRecipients.length})
                        </label>
                        <button
                          type="button"
                          onClick={addMassRecipientRow}
                          className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                        >
                          <PlusCircle className="w-3.5 h-3.5" /> Add Recipient
                        </button>
                      </div>

                      <div className="max-h-48 overflow-y-auto no-scrollbar space-y-2 pr-1">
                        {massRecipients.map((rec, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="Student Name"
                              value={rec.name}
                              onChange={(e) => updateMassRecipient(idx, "name", e.target.value)}
                              className="clay-input flex-1 px-3 py-2 text-xs font-bold"
                              required
                            />
                            <input
                              type="email"
                              placeholder="student@csjmu.ac.in"
                              value={rec.email}
                              onChange={(e) => updateMassRecipient(idx, "email", e.target.value)}
                              className="clay-input flex-1 px-3 py-2 text-xs font-bold"
                              required
                            />
                            {massRecipients.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeMassRecipientRow(idx)}
                                className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Broadcast Subject */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Broadcast Subject
                      </label>
                      <input
                        type="text"
                        value={massSubject}
                        onChange={(e) => setMassSubject(e.target.value)}
                        placeholder="Subject..."
                        className="clay-input w-full px-4 py-2.5 text-xs font-bold"
                        required
                      />
                    </div>

                    {/* Variable tags for mass */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Merge Variables:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {["{{name}}", "{{portal_url}}"].map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => insertMergeTag(tag, "mass")}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-mono font-bold border border-blue-200 hover:bg-blue-100 transition-colors"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Broadcast Body */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Broadcast Message Body
                      </label>
                      <textarea
                        rows={7}
                        value={massTemplate}
                        onChange={(e) => setMassTemplate(e.target.value)}
                        className="clay-input w-full p-4 text-xs font-mono leading-relaxed"
                        placeholder="Enter message body..."
                        required
                      />
                    </div>

                    {/* Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-blue-200/50">
                      <button
                        type="button"
                        onClick={handleRequestMassBroadcast}
                        disabled={loading === "mass-req"}
                        className="clay-btn px-4 py-2.5 text-xs font-black flex items-center gap-2 text-purple-700 border-purple-200 hover:bg-purple-50"
                      >
                        {loading === "mass-req" ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
                        <span>Submit for Admin Approval</span>
                      </button>

                      <button
                        type="submit"
                        disabled={loading === "mass-email"}
                        className="clay-btn-primary px-6 py-2.5 text-xs font-black flex items-center gap-2"
                      >
                        {loading === "mass-email" ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Send className="w-4 h-4" />}
                        <span>Dispatch to {massRecipients.filter(r => r.email).length} Recipient(s)</span>
                      </button>
                    </div>
                  </form>

                  {/* Right: Mass Broadcast Preview (5 Cols) */}
                  <div className="lg:col-span-5 clay-card p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
                      <h4 className="text-sm font-black text-[#0F2547] uppercase tracking-wider flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-500" /> Broadcast Simulator
                      </h4>
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        Live Preview
                      </span>
                    </div>

                    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden text-xs">
                      <div className="bg-slate-50 p-4 border-b border-slate-100 space-y-1 text-[11px]">
                        <div><strong className="text-slate-400">Target Queue:</strong> {massRecipients.filter(r => r.email).length} email addresses</div>
                        <div><strong className="text-slate-400">Subject:</strong> {massSubject}</div>
                      </div>

                      <div className="p-5 space-y-4 text-slate-700 leading-relaxed font-sans min-h-[220px]">
                        <div className="whitespace-pre-line text-xs font-medium text-slate-800">
                          {massTemplate.replace(/{{name}}/g, massRecipients[0]?.name || "Student Presenter")}
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              )}

              {/* ---------------------------------------------------- */}
              {/* SUB-TAB 3: DIRECT MESSAGE                            */}
              {/* ---------------------------------------------------- */}
              {commSubTab === "DIRECT" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  
                  {/* Left: Direct Mail Form (7 Cols) */}
                  <form onSubmit={handleSendDirectEmail} className="lg:col-span-7 clay-card p-6 space-y-5">
                    <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
                      <div>
                        <h4 className="text-sm font-black text-[#0F2547] uppercase tracking-wider flex items-center gap-2">
                          <Mail className="w-4 h-4 text-blue-600" /> Direct Candidate Message
                        </h4>
                        <p className="text-[10px] font-semibold text-slate-500 mt-0.5">Send a personalized inquiry to a specific enrolled candidate.</p>
                      </div>
                    </div>

                    {/* Quick Pick From Candidates Dropdown */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Quick-Select From Candidates Pipeline:
                      </label>
                      <select
                        onChange={(e) => {
                          const app = applications.find(a => a.id === e.target.value);
                          if (app) {
                            setDirectEmail(app.user?.email || app.email || "");
                            setDirectName(app.user?.name || app.name || "");
                          }
                        }}
                        defaultValue=""
                        className="clay-input w-full px-3 py-2.5 text-xs font-bold cursor-pointer"
                      >
                        <option value="">-- Choose Candidate to Auto-fill --</option>
                        {applications.map(app => (
                          <option key={app.id} value={app.id}>
                            {app.user?.name || app.name} ({app.user?.email || app.email})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Direct Recipient Email */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Recipient Email Address
                      </label>
                      <input
                        type="email"
                        value={directEmail}
                        onChange={(e) => setDirectEmail(e.target.value)}
                        placeholder="student@csjmu.ac.in"
                        className="clay-input w-full px-4 py-2.5 text-xs font-bold"
                        required
                      />
                    </div>

                    {/* Direct Subject */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Email Subject
                      </label>
                      <input
                        type="text"
                        value={directSubject}
                        onChange={(e) => setDirectSubject(e.target.value)}
                        placeholder="Subject..."
                        className="clay-input w-full px-4 py-2.5 text-xs font-bold"
                        required
                      />
                    </div>

                    {/* Direct Message Body */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                        Message Content
                      </label>
                      <textarea
                        rows={8}
                        value={directBody}
                        onChange={(e) => setDirectBody(e.target.value)}
                        className="clay-input w-full p-4 text-xs font-sans leading-relaxed"
                        placeholder="Write your direct message to this student..."
                        required
                      />
                    </div>

                    {/* Action */}
                    <div className="flex justify-end pt-4 border-t border-blue-200/50">
                      <button
                        type="submit"
                        disabled={loading === "direct-email"}
                        className="clay-btn-primary px-6 py-2.5 text-xs font-black flex items-center gap-2"
                      >
                        {loading === "direct-email" ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Send className="w-4 h-4" />}
                        <span>Send Direct Communication</span>
                      </button>
                    </div>
                  </form>

                  {/* Right: Direct Preview (5 Cols) */}
                  <div className="lg:col-span-5 clay-card p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-blue-200/50">
                      <h4 className="text-sm font-black text-[#0F2547] uppercase tracking-wider flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-500" /> Direct Mail Preview
                      </h4>
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                        Target Preview
                      </span>
                    </div>

                    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden text-xs">
                      <div className="bg-slate-50 p-4 border-b border-slate-100 space-y-1 text-[11px]">
                        <div><strong className="text-slate-400">To:</strong> {directEmail || "recipient@csjmu.ac.in"}</div>
                        <div><strong className="text-slate-400">Subject:</strong> {directSubject || "Direct Communication"}</div>
                      </div>

                      <div className="p-5 space-y-4 text-slate-700 leading-relaxed font-sans min-h-[220px]">
                        <div className="whitespace-pre-line text-xs font-medium text-slate-800">
                          {directBody || "Type in the message content to preview the student view..."}
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              )}

            </div>
          )}

          {/* ------------------------------------------------------ */}
          {/* TAB 3: FORM SETTINGS & VAULT (FULL NATURAL WIDTH)      */}
          {/* ------------------------------------------------------ */}
          {activeTab === "SETTINGS" && (
            <div className="w-full animate-in fade-in duration-300 pb-12">
              <SettingsTab isAdmin={false} />
            </div>
          )}

        </div>

      </div>

      {/* ======================================================== */}
      {/* 5. MODAL OVERLAYS: ATTENDANCE SCANNER & MEDIA PREVIEW    */}
      {/* ======================================================== */}

      {/* FULLSCREEN ATTENDANCE SCANNER PORTAL */}
      <AnimatePresence>
        {isAttendancePortalOpen && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className="fixed inset-0 z-[200] bg-[#EAF2FC]/95 backdrop-blur-md overflow-y-auto text-[#0F2547] selection:bg-blue-200"
          >
            <div className="min-h-screen w-full mx-auto max-w-[1600px] px-3 sm:px-6 lg:px-10 py-4 sm:py-6 flex flex-col space-y-5">
              <div className="clay-card p-4 sm:p-5 rounded-3xl border-2 border-white/95 shadow-md flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-xs sm:text-sm font-black uppercase tracking-widest text-[#0F2547]">
                    Live Verification Session
                  </span>
                </div>
                <button
                  onClick={() => setIsAttendancePortalOpen(false)}
                  className="clay-btn px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-700 hover:text-red-600 transition-colors shadow-sm"
                >
                  Exit Terminal
                </button>
              </div>

              <AttendancePortal onClose={() => setIsAttendancePortalOpen(false)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MEDIA PREVIEW MODAL */}
      <AnimatePresence>
        {isPreviewOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="clay-card max-w-2xl w-full p-6 sm:p-7 space-y-5 rounded-3xl border-2 border-white/95 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-4 border-b border-blue-200/50">
                <div className="flex items-center gap-2.5">
                  <MonitorPlay className="w-5 h-5 text-red-500" />
                  <div>
                    <h3 className="text-base font-black text-[#0F2547]">{mediaTitle}</h3>
                    <p className="text-[10px] font-bold text-slate-400">Hero Player Simulator</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsPreviewOpen(false)} 
                  className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                {mediaUrls.length > 0 ? (
                  mediaUrls.slice(0, mediaLimit).map((item, idx) => (
                    <div key={idx} className="clay-card p-4 rounded-2xl border-2 border-white/95 space-y-2">
                      <span className="text-[9px] font-black uppercase text-blue-600 block">Featured Stream #{idx + 1}</span>
                      <p className="text-xs font-black text-[#0F2547] truncate">{item.title || "Video Stream"}</p>
                      <a 
                        href={item.url} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="truncate">{item.url}</span>
                      </a>
                    </div>
                  ))
                ) : (
                  <div className="clay-card p-8 text-center rounded-2xl border-2 border-white/95 text-slate-400 text-xs font-bold">
                    No active media streams found.
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button 
                  onClick={() => setIsPreviewOpen(false)}
                  className="clay-btn px-5 py-2.5 text-xs font-black text-slate-700 shadow-sm"
                >
                  Close Preview
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
