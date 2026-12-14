"use client";

import { useState, useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  LayoutDashboard,
  Users,
  Bell,
  Video,
  Send,
  ScanLine,
  PenTool,
  FolderKanban,
  Database,
  SlidersHorizontal,
  ArrowRight,
  Command,
  X,
} from "lucide-react";

interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_COMMANDS: PaletteItem[] = [
  {
    id: "overview",
    title: "Command Center Overview",
    subtitle: "Metrics, calendar schedule, live DB/Drive telemetry & audit log",
    href: "/admin/dashboard?tab=OVERVIEW",
    keywords: "overview telemetry metrics calendar funnel audit log home",
    icon: LayoutDashboard,
  },
  {
    id: "team",
    title: "Team Access & Executive Registry",
    subtitle: "Approve executive promotions, revoke access, suspend users",
    href: "/admin/dashboard?tab=TEAM",
    keywords: "team users executive approve revoke blacklist directory",
    icon: Users,
  },
  {
    id: "inbox",
    title: "Governance Approvals Inbox",
    subtitle: "Review form diffs, attendance clearance, and broadcast requests",
    href: "/admin/dashboard?tab=INBOX",
    keywords: "inbox approvals pending diff review requests",
    icon: Bell,
  },
  {
    id: "workflow",
    title: "Presenter Workflow Pipeline",
    subtitle: "Auto-queue candidates, weekly slot themes, media broadcast reels",
    href: "/admin/operations?tab=WORKFLOW",
    keywords: "workflow presenters queue auto slots media reels youtube instagram",
    icon: Video,
  },
  {
    id: "comm",
    title: "Communications & Invite Mailer",
    subtitle: "Screening invites, mass broadcasts, direct emails & quota",
    href: "/admin/operations?tab=COMMUNICATION",
    keywords: "email communication screening invites mass broadcast smtp",
    icon: Send,
  },
  {
    id: "attendance",
    title: "Attendance Terminal Gateway",
    subtitle: "Launch QR / PIN attendance sessions and export CSV logs",
    href: "/admin/operations?tab=ATTENDANCE",
    keywords: "attendance qr code pin session export csv live",
    icon: ScanLine,
  },
  {
    id: "builder",
    title: "Form Builder Studio",
    subtitle: "Drag-and-drop question builder, instructions, theme & mobile preview",
    href: "/admin/settings?tab=BUILDER",
    keywords: "form builder studio questions editor instructions theme preview",
    icon: PenTool,
  },
  {
    id: "portals",
    title: "Live Intake Portals",
    subtitle: "Toggle public forms on/off, plug into workflow & exec vault lock",
    href: "/admin/settings?tab=PUBLISHED",
    keywords: "live intake portals toggle public executive vault access",
    icon: FolderKanban,
  },
  {
    id: "vault",
    title: "Submissions Vault & CSV Studio",
    subtitle: "Tri-color tags, candidate inspector drawer, nudge & custom CSV export",
    href: "/admin/settings?tab=RESPONSES",
    keywords: "submissions vault export csv tags candidates nudge reattempt analytics",
    icon: Database,
  },
  {
    id: "config",
    title: "System Config & Club CMS",
    subtitle: "Branding, slot presenter limits, cooldowns, advisors & mail templates",
    href: "/admin/settings?tab=CONFIG",
    keywords: "config cms settings branding advisors slots credits cooldown template",
    icon: SlidersHorizontal,
  },
];

export default function AdminCommandPalette() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery("");
        setActiveIdx(0);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ADMIN_COMMANDS;
    return ADMIN_COMMANDS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [query]);

  const navigateTo = (href: string) => {
    setOpen(false);
    setQuery("");
    const [targetPath, queryStr] = href.split("?");
    const params = new URLSearchParams(queryStr || "");
    const targetTab = (params.get("tab") || "").toUpperCase();
    const isSamePage =
      pathname === targetPath ||
      (pathname === "/admin" && targetPath === "/admin/dashboard");

    if (isSamePage && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (targetTab) url.searchParams.set("tab", targetTab);
      window.history.replaceState(null, "", url.toString());
      window.dispatchEvent(
        new CustomEvent("cb:admin-navigate", { detail: { path: targetPath, tab: targetTab } })
      );
      window.dispatchEvent(new CustomEvent("cb:admin-tab-changed", { detail: targetTab }));
      return;
    }
    router.push(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setQuery("");
          setActiveIdx(0);
        }}
        className="clay-btn px-3 py-1.5 text-[11px] font-black text-slate-600 hover:text-blue-700 flex items-center gap-2 cursor-pointer"
        title="Open Quick Command Palette (Ctrl+K)"
      >
        <Command className="w-3.5 h-3.5 text-blue-600" />
        <span className="hidden sm:inline">Quick Jump</span>
        <kbd className="px-1.5 py-0.5 text-[9px] bg-slate-100 border border-slate-200 rounded font-mono text-slate-500">
          Ctrl+K
        </kbd>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Admin Command Palette"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[130] bg-slate-900/45 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -6 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden"
            >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <Search className="w-4 h-4 text-blue-600 shrink-0" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveIdx((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIdx((prev) =>
                      filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
                    );
                  } else if (e.key === "Enter" && filtered[activeIdx]) {
                    e.preventDefault();
                    navigateTo(filtered[activeIdx].href);
                  }
                }}
                placeholder="Jump to module, vault, attendance, audit log..."
                className="flex-1 bg-transparent text-sm font-bold text-[#0F2547] placeholder:text-slate-400 outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close palette"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs font-bold text-slate-400">
                  No matching admin commands found.
                </p>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => navigateTo(item.href)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center gap-3 transition-colors cursor-pointer ${
                        isActive ? "bg-blue-50 border border-blue-200" : "hover:bg-slate-50 border border-transparent"
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isActive ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-black text-[#0F2547] truncate">{item.title}</p>
                        <p className="text-[10px] font-medium text-slate-500 truncate">{item.subtitle}</p>
                      </div>
                      <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${isActive ? "text-blue-600" : "text-slate-300"}`} />
                    </button>
                  );
                })
              )}
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
