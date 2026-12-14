"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import {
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
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { getPendingRequests } from "@/actions/requests";
import AdminCommandPalette from "./AdminCommandPalette";

interface PendingPreview {
  id: string;
  actionType: string;
  createdAt: Date | string;
  executive?: { name?: string | null; email?: string | null } | null;
}

interface NavSectionLink {
  id: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPath: string;
  matchTab?: string;
}

const PRIMARY_NAV: NavSectionLink[] = [
  { id: "overview", href: "/admin/dashboard?tab=OVERVIEW", label: "Command Center", icon: LayoutDashboard, matchPath: "/admin/dashboard", matchTab: "OVERVIEW" },
  { id: "team", href: "/admin/dashboard?tab=TEAM", label: "Team Access", icon: Users, matchPath: "/admin/dashboard", matchTab: "TEAM" },
  { id: "inbox", href: "/admin/dashboard?tab=INBOX", label: "Approvals Inbox", icon: Bell, matchPath: "/admin/dashboard", matchTab: "INBOX" },
];

const OPS_NAV: NavSectionLink[] = [
  { id: "workflow", href: "/admin/operations?tab=WORKFLOW", label: "Presenter Queue", icon: Video, matchPath: "/admin/operations", matchTab: "WORKFLOW" },
  { id: "communication", href: "/admin/operations?tab=COMMUNICATION", label: "Communications", icon: Send, matchPath: "/admin/operations", matchTab: "COMMUNICATION" },
  { id: "attendance", href: "/admin/operations?tab=ATTENDANCE", label: "Attendance Gate", icon: ScanLine, matchPath: "/admin/operations", matchTab: "ATTENDANCE" },
];

const ENGINE_NAV: NavSectionLink[] = [
  { id: "builder", href: "/admin/settings?tab=BUILDER", label: "Form Builder", icon: PenTool, matchPath: "/admin/settings", matchTab: "BUILDER" },
  { id: "portals", href: "/admin/settings?tab=PUBLISHED", label: "Live Portals", icon: FolderKanban, matchPath: "/admin/settings", matchTab: "PUBLISHED" },
  { id: "vault", href: "/admin/settings?tab=RESPONSES", label: "Submissions Vault", icon: Database, matchPath: "/admin/settings", matchTab: "RESPONSES" },
  { id: "config", href: "/admin/settings?tab=CONFIG", label: "System Config", icon: SlidersHorizontal, matchPath: "/admin/settings", matchTab: "CONFIG" },
];

export default function AdminShell({
  adminEmail,
  adminName,
  onSignOutAction,
  children,
}: {
  adminEmail: string;
  adminName: string;
  onSignOutAction: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [atmosphere, setAtmosphere] = useState<"daylight" | "pearl">("daylight");
  const [pendingCount, setPendingCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pendingPreviews, setPendingPreviews] = useState<PendingPreview[]>([]);
  const [activeTabHint, setActiveTabHint] = useState<string>("");
  const notifRef = useRef<HTMLDivElement | null>(null);

  // Sync URL query tab hint & localStorage sidebar preference cleanly
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const savedCollapsed = localStorage.getItem("cb_admin_sidebar_collapsed");
        if (savedCollapsed === "true") setCollapsed(true);
        const savedAtmos = localStorage.getItem("cb_admin_atmosphere");
        if (savedAtmos === "pearl") setAtmosphere("pearl");
      } catch {}
    });
  }, []);

  useEffect(() => {
    const updateHint = () => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        setActiveTabHint((params.get("tab") || "").toUpperCase());
      }
    };
    updateHint();

    const handlePendingSync = (event: Event) => {
      const custom = event as CustomEvent<number>;
      if (typeof custom.detail === "number") {
        setPendingCount(custom.detail);
      }
    };
    const handleTabSync = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (typeof custom.detail === "string") {
        setActiveTabHint(custom.detail.toUpperCase());
      }
    };

    window.addEventListener("cb:pending-requests-updated", handlePendingSync);
    window.addEventListener("cb:admin-tab-changed", handleTabSync);
    return () => {
      window.removeEventListener("cb:pending-requests-updated", handlePendingSync);
      window.removeEventListener("cb:admin-tab-changed", handleTabSync);
    };
  }, [pathname]);

  const navigateWorkspace = (href: string, matchPath?: string, matchTab?: string) => {
    setMobileOpen(false);
    setNotifOpen(false);
    const resolvedPath = matchPath || href.split("?")[0];
    const resolvedTab = (matchTab || new URLSearchParams(href.split("?")[1] || "").get("tab") || "").toUpperCase();
    const onSamePath =
      pathname === resolvedPath ||
      (pathname === "/admin" && resolvedPath === "/admin/dashboard");

    if (onSamePath && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (resolvedTab) url.searchParams.set("tab", resolvedTab);
      window.history.replaceState(null, "", url.toString());
      setActiveTabHint(resolvedTab);
      window.dispatchEvent(
        new CustomEvent("cb:admin-navigate", { detail: { path: resolvedPath, tab: resolvedTab } })
      );
      return;
    }
    router.push(href);
  };

  useEffect(() => {
    let mounted = true;
    getPendingRequests()
      .then((res) => {
        if (!mounted || !res?.success || !res.data) return;
        setPendingCount(res.data.length);
        setPendingPreviews((res.data as PendingPreview[]).slice(0, 5));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [pathname]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("cb_admin_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  const toggleAtmosphere = () => {
    setAtmosphere((prev) => {
      const next = prev === "daylight" ? "pearl" : "daylight";
      try {
        localStorage.setItem("cb_admin_atmosphere", next);
      } catch {}
      return next;
    });
  };

  const activeNavId = useMemo(() => {
    if (pathname?.startsWith("/admin/settings")) {
      if (activeTabHint === "PUBLISHED") return "portals";
      if (activeTabHint === "RESPONSES") return "vault";
      if (activeTabHint === "CONFIG") return "config";
      return "builder";
    }
    if (pathname?.startsWith("/admin/operations")) {
      if (activeTabHint === "COMMUNICATION") return "communication";
      if (activeTabHint === "ATTENDANCE") return "attendance";
      return "workflow";
    }
    if (activeTabHint === "TEAM") return "team";
    if (activeTabHint === "INBOX") return "inbox";
    return "overview";
  }, [pathname, activeTabHint]);

  const breadcrumbTitle = useMemo(() => {
    const all = [...PRIMARY_NAV, ...OPS_NAV, ...ENGINE_NAV];
    return all.find((x) => x.id === activeNavId)?.label || "Command Center";
  }, [activeNavId]);

  const renderNavGroup = (title: string, items: NavSectionLink[], isCollapsed: boolean) => (
    <div className="space-y-1">
      {!isCollapsed && (
        <p className="px-3 pb-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
          {title}
        </p>
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeNavId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigateWorkspace(item.href, item.matchPath, item.matchTab)}
            title={isCollapsed ? item.label : undefined}
            className={`w-full text-left relative flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
              isCollapsed ? "justify-center" : ""
            } ${isActive ? "text-blue-700 font-black" : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"}`}
          >
            {isActive && (
              <motion.span
                layoutId="admin-sidebar-active-pill"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-2xl bg-blue-50/95 border border-blue-200/80 shadow-2xs"
              />
            )}
            <Icon className={`relative z-10 w-4 h-4 shrink-0 ${isActive ? "text-blue-600" : "text-slate-500"}`} />
            {!isCollapsed && (
              <span className="relative z-10 truncate flex-1">{item.label}</span>
            )}
            {item.id === "inbox" && pendingCount > 0 && (
              <span
                className={`relative z-10 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-400 text-slate-900 ${
                  isCollapsed ? "absolute -top-0.5 -right-0.5 scale-90" : ""
                }`}
              >
                {pendingCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={`min-h-screen lg:h-screen lg:overflow-hidden w-full text-slate-900 transition-colors duration-300 ${atmosphere === "daylight" ? "admin-canvas-daylight" : "admin-canvas-pearl"}`}>
      <div className="flex min-h-screen lg:h-full w-full max-w-[1800px] mx-auto">
        {/* DESKTOP COLLAPSIBLE SIDEBAR (INDEPENDENT SCROLL) */}
        <motion.aside
          animate={{ width: collapsed ? 80 : 256 }}
          transition={{ type: "spring", stiffness: 340, damping: 34 }}
          className="hidden lg:flex flex-col shrink-0 border-r border-slate-200/80 bg-white/85 backdrop-blur-md h-full overflow-hidden z-40"
        >
          {/* Brand Header */}
          <div className={`h-16 px-4 flex items-center border-b border-slate-200/70 ${collapsed ? "justify-center" : "justify-between"}`}>
            {!collapsed && (
              <Link href="/admin/dashboard" className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 p-1 shadow-2xs shrink-0 flex items-center justify-center">
                  <Image src="/cyberpng.webp" alt="CyberKrisp" width={32} height={32} className="w-full h-full object-contain rounded-lg" />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-black tracking-tight text-[#0F2547] block truncate">CyberKrisp</span>
                  <span className="text-[9px] font-extrabold uppercase tracking-widest text-blue-600 block">Admin Workspace</span>
                </div>
              </Link>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          {/* Navigation Links */}
          <LayoutGroup id="desktop-admin-rail">
            <nav aria-label="Admin Navigation" className="flex-1 overflow-y-auto no-scrollbar px-3 py-5 space-y-6">
              {renderNavGroup("Governance", PRIMARY_NAV, collapsed)}
              {renderNavGroup("Operations", OPS_NAV, collapsed)}
              {renderNavGroup("Forms & Data", ENGINE_NAV, collapsed)}
            </nav>
          </LayoutGroup>

          {/* Footer Profile & Quick Sign Out */}
          <div className="p-3 border-t border-slate-200/70 space-y-2 bg-slate-50/50">
            {!collapsed && (
              <div className="px-3 py-2 rounded-2xl bg-white border border-slate-200/80 flex items-center gap-2.5 shadow-2xs">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-black text-[#0F2547] truncate">{adminName || "Supreme Admin"}</p>
                  <p className="text-[10px] font-medium text-slate-400 truncate">{adminEmail}</p>
                </div>
              </div>
            )}

            <div className={`flex gap-1.5 ${collapsed ? "flex-col items-center" : ""}`}>
              <Link
                href="/"
                title="Public Home"
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 bg-white hover:text-blue-600 border border-slate-200/80 transition-colors ${collapsed ? "w-11" : "flex-1"}`}
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                {!collapsed && <span>Home</span>}
              </Link>
              <form action={onSignOutAction} className={collapsed ? "" : "flex-1"}>
                <button
                  type="submit"
                  title="Log Out"
                  className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 bg-white hover:bg-red-50 border border-red-200/70 transition-colors cursor-pointer ${collapsed ? "w-11" : ""}`}
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  {!collapsed && <span>Sign Out</span>}
                </button>
              </form>
            </div>
          </div>
        </motion.aside>

        {/* MOBILE DRAWER */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-[120] bg-slate-900/40 backdrop-blur-xs lg:hidden flex"
            >
              <motion.aside
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ type: "spring", stiffness: 360, damping: 34 }}
                onClick={(e) => e.stopPropagation()}
                className="w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200 shadow-2xl"
              >
                <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <Image src="/cyberpng.webp" alt="CyberKrisp" width={28} height={28} className="rounded-lg" />
                    <span className="text-sm font-black text-[#0F2547]">CyberKrisp Admin</span>
                  </div>
                  <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close drawer" className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-xl">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <LayoutGroup id="mobile-admin-drawer">
                  <nav className="flex-1 overflow-y-auto p-3 space-y-5">
                    {renderNavGroup("Governance", PRIMARY_NAV, false)}
                    {renderNavGroup("Operations", OPS_NAV, false)}
                    {renderNavGroup("Forms & Data", ENGINE_NAV, false)}
                  </nav>
                </LayoutGroup>

                <div className="p-3 border-t border-slate-200 space-y-2 bg-slate-50">
                  <div className="text-[11px] font-bold text-slate-500 px-2 truncate">{adminEmail}</div>
                  <div className="flex gap-2">
                    <Link href="/" className="flex-1 py-2 text-center rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700">Public Home</Link>
                    <form action={onSignOutAction} className="flex-1">
                      <button type="submit" className="w-full py-2 rounded-xl text-xs font-bold bg-red-50 border border-red-200 text-red-600">Sign Out</button>
                    </form>
                  </div>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MAIN VIEWPORT (RIGHT PANE INDEPENDENT SCROLL) */}
        <div className="flex-1 min-w-0 flex flex-col lg:h-full lg:overflow-hidden">
          {/* SLIM 56px CONTEXT TOPBAR */}
          <header className="shrink-0 sticky top-0 lg:static z-30 h-14 px-3.5 sm:px-6 lg:px-8 border-b border-slate-200/80 bg-white/85 backdrop-blur-md flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <span className="hidden sm:inline text-xs font-bold text-slate-400">Console</span>
                <span className="hidden sm:inline text-slate-300">/</span>
                <h1 className="text-xs sm:text-sm font-black text-[#0F2547] truncate">{breadcrumbTitle}</h1>
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <AdminCommandPalette />

              {/* Bright Atmosphere Switcher (Zero heavy dark tone) */}
              <button
                type="button"
                onClick={toggleAtmosphere}
                title={`Switch bright workspace tint (${atmosphere === "daylight" ? "Porcelain Daylight" : "Soft Cool Pearl"})`}
                aria-label="Toggle workspace light atmosphere"
                className="p-2 rounded-xl bg-white border border-slate-200/90 text-slate-600 hover:text-blue-600 hover:border-blue-200 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>

              {/* Topbar Notification Bell Popover */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Notifications"
                  className="relative p-2 rounded-xl bg-white border border-slate-200/90 text-slate-600 hover:text-blue-600 hover:border-blue-200 transition-colors cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  {pendingCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-black flex items-center justify-center shadow-xs">
                      {pendingCount > 9 ? "9+" : pendingCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.16 }}
                      className="absolute right-0 top-full mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-2xl p-3 space-y-2 z-50"
                    >
                      <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-100">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                          Governance Inbox ({pendingCount})
                        </span>
                        <button
                          type="button"
                          onClick={() => navigateWorkspace("/admin/dashboard?tab=INBOX", "/admin/dashboard", "INBOX")}
                          className="text-[10px] font-black text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          Open Inbox <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>

                      {pendingPreviews.length === 0 ? (
                        <div className="py-5 text-center space-y-1 text-slate-400">
                          <CheckCircle2 className="w-5 h-5 mx-auto text-emerald-500" />
                          <p className="text-[11px] font-bold">All executive requests cleared</p>
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-64 overflow-y-auto">
                          {pendingPreviews.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => navigateWorkspace("/admin/dashboard?tab=INBOX", "/admin/dashboard", "INBOX")}
                              className="w-full text-left p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-100 transition-colors cursor-pointer"
                            >
                              <p className="text-[11px] font-black text-[#0F2547] truncate">
                                {p.actionType.replace(/_/g, " ")}
                              </p>
                              <p className="text-[10px] font-medium text-slate-500 truncate">
                                By {p.executive?.name || p.executive?.email || "Executive"}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>

          {/* WORKSPACE CANVAS (INDEPENDENTLY SCROLLABLE ON DESKTOP) */}
          <main className="flex-1 lg:overflow-y-auto overflow-x-hidden w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-5 pb-24 lg:pb-10 scroll-smooth">
            {children}
          </main>

          {/* NATIVE MOBILE APP BOTTOM NAVIGATION */}
          <nav
            aria-label="Mobile app navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200/90 px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-[0_-6px_24px_rgba(15,37,71,0.08)]"
          >
            {[
              { id: "overview", href: "/admin/dashboard?tab=OVERVIEW", path: "/admin/dashboard", tab: "OVERVIEW", label: "Overview", icon: LayoutDashboard, active: activeNavId === "overview" },
              { id: "workflow", href: "/admin/operations?tab=WORKFLOW", path: "/admin/operations", tab: "WORKFLOW", label: "Queue", icon: Video, active: activeNavId === "workflow" || activeNavId === "communication" || activeNavId === "attendance" },
              { id: "builder", href: "/admin/settings?tab=BUILDER", path: "/admin/settings", tab: "BUILDER", label: "Forms", icon: PenTool, active: activeNavId === "builder" || activeNavId === "portals" },
              { id: "vault", href: "/admin/settings?tab=RESPONSES", path: "/admin/settings", tab: "RESPONSES", label: "Vault", icon: Database, active: activeNavId === "vault" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWorkspace(item.href, item.path, item.tab)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-w-[60px] py-1.5 px-2.5 rounded-2xl text-[10px] font-bold transition-colors cursor-pointer ${
                    item.active ? "text-blue-700 font-black" : "text-slate-500 active:scale-95"
                  }`}
                >
                  {item.active && (
                    <motion.span
                      layoutId="mobile-bottom-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-2xl bg-blue-50 border border-blue-200/70"
                    />
                  )}
                  <Icon className="relative z-10 w-4 h-4" />
                  <span className="relative z-10 leading-none">{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="relative flex flex-col items-center justify-center gap-0.5 min-w-[60px] py-1.5 px-2.5 rounded-2xl text-[10px] font-bold text-slate-600 active:scale-95 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span className="leading-none">More</span>
              {pendingCount > 0 && (
                <span className="absolute top-1 right-2.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
              )}
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
}
