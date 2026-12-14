"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { 
  Users, 
  Shield, 
  UserCheck, 
  Clock, 
  UserMinus, 
  Database, 
  CheckCircle, 
  XCircle, 
  Trash2,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { fetchTeamDirectoryPage, changeUserAccess } from "@/actions/team";
import { toggleUserBlacklist, deleteUser } from "@/actions/admin";
import { useAdminUI } from "@/components/admin/AdminUIProvider";
import { AdminSkeletonGrid, SubTabPillBar, type SubTabOption } from "@/components/admin/MotionPrimitives";

type UserData = {
  isBlacklisted?: boolean;
  id: string;
  name: string;
  email: string;
  role: string;
  isApproved: boolean;
  createdAt: Date;
  accountStatus?: string;
  rollNumber?: string | null;
  department?: string | null;
};

const PAGE_SIZE = 20;

export default function TeamTab({ onUpdatePendingCount }: { onUpdatePendingCount?: (count: number) => void }) {
  const { notify, confirmDialog } = useAdminUI();
  const [subTab, setSubTab] = useState<"ACTIVE" | "PENDING" | "ALL">("ACTIVE");
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [loadingIds, setLoadingIds] = useState<Set<string>>(() => new Set());
  const [users, setUsers] = useState<UserData[]>([]);
  const [counts, setCounts] = useState({ activeCount: 0, pendingCount: 0, totalCount: 0 });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filteredCount, setFilteredCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const addLoadingId = (id: string) =>
    setLoadingIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });

  const removeLoadingId = (id: string) =>
    setLoadingIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const loadUsers = useCallback(async (background = false) => {
    if (background) setIsRefreshing(true);
    else setInitialLoading(true);
    try {
      const res = await fetchTeamDirectoryPage({
        page,
        pageSize: PAGE_SIZE,
        search: subTab === "ALL" ? debouncedSearch : "",
        tab: subTab,
      });
      if (res?.success && res.data) {
        setUsers(res.data);
        if (res.meta) {
          setTotalPages(res.meta.totalPages);
          setFilteredCount(res.meta.filteredCount);
          setCounts(res.meta.counts);
          onUpdatePendingCount?.(res.meta.counts.pendingCount);
        }
      } else if (res?.error) {
        notify(res.error, "error");
      }
    } catch {
      notify("Failed to fetch user database.", "error");
    } finally {
      setInitialLoading(false);
      setIsRefreshing(false);
    }
  }, [debouncedSearch, notify, onUpdatePendingCount, page, subTab]);

  // --- FETCH PAGINATED DIRECTORY ---
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) loadUsers(false);
    });
    return () => {
      active = false;
    };
  }, [loadUsers]);

  // --- ACTIONS ---
  async function handleAccessChange(userId: string, role: "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN", isApproved: boolean) {
    addLoadingId(userId);
    try {
      const res = await changeUserAccess(userId, role, isApproved);
      if (res?.success) {
        notify(res.message || "User authorization updated successfully!");
        await loadUsers(true);
      } else {
        notify(res?.error || "Action failed.", "error");
      }
    } catch {
      notify("Network error while updating access", "error");
    } finally {
      removeLoadingId(userId);
    }
  }

  async function handleBlacklist(userId: string, currentStatus: boolean) {
    if (!currentStatus) {
      const ok = await confirmDialog({
        title: "Suspend & Blacklist User?",
        description: "They will lose access to the portal immediately until reinstated.",
        confirmLabel: "Suspend User",
        tone: "danger",
      });
      if (!ok) return;
    }
    addLoadingId(userId);
    try {
      const res = await toggleUserBlacklist(userId, !currentStatus);
      if (res?.success) {
        setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, isBlacklisted: !currentStatus } : u)));
        notify(res.message || "User account access status updated!");
      } else {
        notify(res?.error || "Action failed", "error");
      }
    } catch {
      notify("Network error while updating blacklist status", "error");
    } finally {
      removeLoadingId(userId);
    }
  }

  async function handleDelete(userId: string) {
    const ok = await confirmDialog({
      title: "Permanently Delete User?",
      description: "All their submissions and system records will be permanently removed.",
      confirmLabel: "Delete Permanently",
      tone: "danger",
    });
    if (!ok) return;
    addLoadingId(userId);
    try {
      const res = await deleteUser(userId);
      if (res?.success) {
        notify("User permanently deleted from system registry.");
        await loadUsers(true);
      } else {
        notify(res?.error || "Failed to delete user.", "error");
      }
    } catch {
      notify("Network error while deleting user", "error");
    } finally {
      removeLoadingId(userId);
    }
  }

  const activeTeam = users;
  const pendingApprovals = users;
  const filteredAllUsers = users;

  if (initialLoading) {
    return <AdminSkeletonGrid cards={3} />;
  }

  const teamTabs: SubTabOption<"ACTIVE" | "PENDING" | "ALL">[] = [
    { key: "ACTIVE", label: `Active Team (${counts.activeCount})`, icon: Users },
    {
      key: "PENDING",
      label: "Approvals",
      icon: Clock,
      badgeCount: counts.pendingCount,
      badgeTone: "amber",
    },
    { key: "ALL", label: `Directory (${counts.totalCount})`, icon: Database },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="saas-card p-5 sm:p-7 space-y-6"
    >
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col gap-4 border-b border-slate-200/70 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <span className="clay-badge-blue px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-1.5 inline-block">
              Identity &amp; Governance
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-[#0F2547]">Team &amp; Access Control</h2>
            <p className="text-xs text-slate-500 font-medium mt-0.5">Manage executive permissions, review pending core-team promotions, and inspect the registry.</p>
          </div>
        </div>

        <SubTabPillBar
          layoutGroupId="team-tabs"
          options={teamTabs}
          activeKey={subTab}
          onChange={(tab) => {
            setSubTab(tab);
            setPage(1);
          }}
          rightSlot={
            <button
              type="button"
              onClick={() => loadUsers(true)}
              disabled={isRefreshing}
              title="Refresh team directory"
              aria-label="Refresh team directory"
              className="px-3 py-2 text-xs font-bold text-slate-600 hover:text-blue-600 hover:bg-white rounded-xl transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-blue-600" : ""}`} />
              <span className="hidden sm:inline text-[11px] font-extrabold">Refresh</span>
            </button>
          }
        />
      </div>

      {/* ======================================================== */}
      {/* SUB-TAB 1: ACTIVE CORE TEAM                              */}
      {/* ======================================================== */}
      {subTab === "ACTIVE" && (
        <div className="space-y-3.5">
          {activeTeam.map(user => {
            const isBusy = loadingIds.has(user.id);
            return (
            <div 
              key={user.id} 
              className="clay-pill p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border border-white hover:-translate-y-0.5 transition-all shadow-sm"
            >
              <div className="flex items-center gap-3.5">
                <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shadow-inner shrink-0 ${
                  user.role === 'CLUB_ADMIN' 
                    ? 'clay-navy text-amber-400' 
                    : 'bg-purple-100 text-purple-700'
                }`}>
                  {user.role === 'CLUB_ADMIN' ? <Shield className="w-6 h-6" /> : <Users className="w-6 h-6" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-black text-sm sm:text-base text-[#0F2547]">{user.name || "Unnamed Member"}</h4>
                    {user.role === 'CLUB_ADMIN' ? (
                      <span className="clay-badge-amber text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                        Supreme Admin
                      </span>
                    ) : (
                      <span className="bg-purple-100 text-purple-700 border border-purple-200 text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                        Executive Member
                      </span>
                    )}
                    {user.isBlacklisted && (
                      <span className="bg-red-100 text-red-700 border border-red-300 text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                        BLOCKED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-medium break-all sm:break-normal">{user.email}</p>
                </div>
              </div>
              
              {/* Cannot demote the Supreme Admin (You) */}
              {user.role !== 'CLUB_ADMIN' && (
                <button 
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: "Revoke Executive Clearance?",
                      description: `Demote ${user.name || user.email} back to Student clearance?`,
                      confirmLabel: "Revoke Clearance",
                      tone: "warning",
                    });
                    if (ok) {
                      handleAccessChange(user.id, "STUDENT", true);
                    }
                  }} 
                  disabled={isBusy}
                  className="clay-btn w-full sm:w-auto px-4 py-2 text-xs font-black text-red-600 hover:bg-red-50 flex items-center justify-center gap-1.5 border-red-100 disabled:opacity-50"
                >
                  <UserMinus className="w-4 h-4" /> 
                  <span>{isBusy ? "Updating..." : "Revoke to Student"}</span>
                </button>
              )}
            </div>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* SUB-TAB 2: PENDING EXECUTIVE APPROVALS                   */}
      {/* ======================================================== */}
      {subTab === "PENDING" && (
        <div className="space-y-4">
          {pendingApprovals.length > 0 ? (
            pendingApprovals.map(user => {
              const isBusy = loadingIds.has(user.id);
              return (
              <div 
                key={user.id} 
                className="clay-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border border-amber-200 bg-amber-50/20 shadow-md"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shadow-inner shrink-0">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-black text-sm sm:text-base text-[#0F2547]">{user.name || "Unnamed Applicant"}</h4>
                    <p className="text-xs text-slate-500 font-medium break-all sm:break-normal">{user.email}</p>
                    <span className="inline-block text-[10px] font-black text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md mt-1 uppercase tracking-wider">
                      Executive Promotion Requested
                    </span>
                  </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button 
                    onClick={() => handleAccessChange(user.id, "EXECUTIVE", true)} 
                    disabled={isBusy}
                    className="clay-btn-primary flex-1 sm:flex-none px-4 py-2.5 text-xs font-black flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>{isBusy ? "Processing..." : "Approve Executive"}</span>
                  </button>
                  <button 
                    onClick={async () => {
                      const ok = await confirmDialog({
                        title: "Reject Executive Promotion?",
                        description: "The user will remain a verified Student without executive permissions.",
                        confirmLabel: "Reject Request",
                        tone: "warning",
                      });
                      if (ok) {
                        handleAccessChange(user.id, "STUDENT", true);
                      }
                    }} 
                    disabled={isBusy}
                    className="clay-btn flex-1 sm:flex-none px-4 py-2.5 text-xs font-black text-red-600 hover:bg-red-50 flex items-center justify-center gap-1.5 border-red-100 disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" /> 
                    <span>Reject</span>
                  </button>
                </div>
              </div>
              );
            })
          ) : (
            <div className="clay-inset p-12 rounded-3xl text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-white shadow-inner flex items-center justify-center text-slate-300 mx-auto">
                <UserCheck className="w-7 h-7 text-emerald-500" />
              </div>
              <h4 className="text-base font-black text-[#0F2547]">No Pending Executive Requests</h4>
              <p className="text-xs text-slate-500 font-medium max-w-sm mx-auto">
                All executive registration requests have been cleared and assigned proper credentials.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* SUB-TAB 3: ALL USERS DIRECTORY                          */}
      {/* ======================================================== */}
      {subTab === "ALL" && (
        <div className="space-y-4">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-4 h-4 text-blue-500" /> System Registry ({filteredCount} of {counts.totalCount} Users)
            </h3>
            
            {/* Search Input */}
            <div className="relative w-full sm:w-64 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                placeholder="Search name, email, roll, dept..." 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="clay-input w-full pl-9 pr-4 py-2 text-xs font-bold"
              />
            </div>
          </div>
          
          <div className="max-h-[550px] overflow-y-auto space-y-2.5 pr-1 no-scrollbar">
            {filteredAllUsers.map(user => {
              const isBusy = loadingIds.has(user.id);
              return (
              <div 
                key={user.id} 
                className="clay-pill p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:-translate-y-0.5 transition-all shadow-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-black text-sm text-[#0F2547] truncate">{user.name || "Unnamed User"}</h4>
                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                      user.isBlacklisted 
                        ? 'bg-red-100 text-red-700 border border-red-300 animate-pulse' 
                        : user.role === 'CLUB_ADMIN' ? 'clay-badge-amber' 
                        : user.role === 'EXECUTIVE' ? 'bg-purple-100 text-purple-700 border border-purple-200' 
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}>
                      {user.isBlacklisted ? 'BLOCKED' : user.role}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium truncate">{user.email}</p>
                  <p className="text-[10px] text-slate-400 font-bold">
                    Joined: {new Date(user.createdAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
                  </p>
                </div>

                {/* Admin Danger Controls */}
                <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 border-t md:border-none border-blue-100 justify-start md:justify-end shrink-0">
                  {user.role !== 'CLUB_ADMIN' && (
                    <>
                      <button 
                        onClick={() => handleBlacklist(user.id, user.isBlacklisted || false)} 
                        disabled={isBusy} 
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border disabled:opacity-50 ${
                          user.isBlacklisted 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' 
                            : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        }`}
                      >
                        {user.isBlacklisted ? 'Restore Access' : 'Suspend / Blacklist'}
                      </button>

                      <button 
                        onClick={() => handleDelete(user.id)} 
                        disabled={isBusy}
                        aria-label="Delete user permanently"
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-100 transition-colors disabled:opacity-50" 
                        title="Delete User Completely"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              );
            })}

            {filteredAllUsers.length === 0 && (
              <div className="clay-soft-blue p-8 text-center rounded-2xl text-xs font-bold text-slate-500">
                No user records match your search filter.
              </div>
            )}
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-500">
            Page <strong className="text-[#0F2547]">{page}</strong> of <strong className="text-[#0F2547]">{totalPages}</strong> ({filteredCount} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isRefreshing}
              className="clay-btn px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || isRefreshing}
              className="clay-btn px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

    </motion.section>
  );
}
