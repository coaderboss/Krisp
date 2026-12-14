"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Radio, SlidersHorizontal } from "lucide-react";
import { getPendingRequests } from "@/actions/requests";
import AdminCommandPalette from "@/components/admin/AdminCommandPalette";

export default function AdminNav() {
  const pathname = usePathname();
  const [pendingCount, setPendingCount] = useState<number>(0);

  useEffect(() => {
    const handleSync = (event: Event) => {
      const customEvent = event as CustomEvent<number>;
      if (typeof customEvent.detail === "number") {
        setPendingCount(customEvent.detail);
      }
    };
    window.addEventListener("cb:pending-requests-updated", handleSync);
    return () => window.removeEventListener("cb:pending-requests-updated", handleSync);
  }, []);

  useEffect(() => {
    // AdminDashboardPage loads pending requests on mount and broadcasts updates via cb:pending-requests-updated
    if (pathname === "/admin/dashboard") return;
    let isMounted = true;
    getPendingRequests()
      .then((res) => {
        if (isMounted && res?.success && res.data) {
          setPendingCount(res.data.length);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [pathname]);

  const navItems = [
    {
      href: "/admin/dashboard",
      label: "Command & Governance",
      tagline: "Overview • Team • Inbox",
      icon: LayoutDashboard,
      isActive: pathname === "/admin/dashboard" || pathname === "/admin",
      gradient: "from-purple-600 to-indigo-600",
      activeShadow: "shadow-purple-500/25",
    },
    {
      href: "/admin/operations",
      label: "Event Operations",
      tagline: "Workflow • Broadcast • Attendance",
      icon: Radio,
      isActive: pathname?.startsWith("/admin/operations"),
      gradient: "from-blue-600 to-cyan-600",
      activeShadow: "shadow-blue-500/25",
    },
    {
      href: "/admin/settings",
      label: "System & Data Vault",
      tagline: "Form Builder • Submissions • Vault",
      icon: SlidersHorizontal,
      isActive: pathname?.startsWith("/admin/settings"),
      gradient: "from-slate-800 to-slate-900",
      activeShadow: "shadow-slate-800/30",
    },
  ];

  return (
    <div className="w-full clay-card p-2 sm:p-2.5 rounded-[28px] border-2 border-white/95 shadow-md">
      <nav className="flex items-center gap-2 flex-wrap md:flex-nowrap overflow-x-auto no-scrollbar w-full" aria-label="Admin Sections">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex-1 min-w-[180px] px-4 py-3 rounded-2xl transition-all duration-200 flex items-center gap-3.5 ${
                item.isActive
                  ? `bg-gradient-to-r ${item.gradient} text-white shadow-lg ${item.activeShadow} scale-[1.01]`
                  : "text-slate-600 hover:text-[#0F2547] hover:bg-white/80"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  item.isActive ? "bg-white/20 text-white" : "clay-inset text-slate-500"
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-black tracking-tight truncate block">
                    {item.label}
                  </span>
                  {item.href === "/admin/dashboard" && pendingCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-400 text-slate-900 shadow-sm">
                      {pendingCount}
                    </span>
                  )}
                  {item.isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 animate-pulse"></span>
                  )}
                </div>
                <span
                  className={`text-[10px] font-bold block truncate mt-0.5 ${
                    item.isActive ? "text-white/80" : "text-slate-400"
                  }`}
                >
                  {item.tagline}
                </span>
              </div>
            </Link>
          );
        })}
      </nav>
      <div className="flex justify-end px-2 pt-2">
        <AdminCommandPalette />
      </div>
    </div>
  );
}

