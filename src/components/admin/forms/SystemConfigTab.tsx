"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  SlidersHorizontal,
  Save,
  Plus,
  Trash2,
  ShieldAlert,
  Globe,
  Mail,
  Users,
  Sparkles,
  Award,
  Clock,
  Layers,
  RefreshCw,
} from "lucide-react";
import {
  getClubConfigAdmin,
  updateClubConfigAdmin,
  type ClubSystemConfigPayload,
} from "@/actions/config";
import { AdminSkeletonGrid } from "@/components/admin/MotionPrimitives";

interface SystemConfigTabProps {
  isAdmin: boolean;
  notify: (text: string, type?: "success" | "error") => void;
}

export default function SystemConfigTab({ isAdmin, notify }: SystemConfigTabProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<ClubSystemConfigPayload>({
    clubName: "Cybersecurity Club",
    shortName: "CyberKrisp",
    tagline: "UIET • CSJM University Kanpur",
    defaultMailSubject: "Cyber Bulletin Screening Invitation — Shortlisted Presenter",
    mailTemplate: "Hello {{name}},\n\nYour presentation is scheduled.",
    nudgeCooldownDays: 3.5,
    creditsPerApproval: 15,
    isMaintenanceMode: false,
    announcementText: "",
    slotMaxPresenters: 2,
    facultyMentors: [],
    socialLinks: {},
  });

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getClubConfigAdmin();
      if (res?.success && res.data) {
        setConfig(res.data);
      } else {
        notify(res?.error || "Failed to load system configuration.", "error");
      }
    } catch {
      notify("Network error loading system configuration.", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) loadConfig();
    });
    return () => {
      active = false;
    };
  }, [loadConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return notify("Only Supreme Admin can modify global configuration.", "error");
    setSaving(true);
    try {
      const res = await updateClubConfigAdmin(config);
      if (res?.success) {
        notify(res.message || "System configuration updated!", "success");
      } else {
        notify(res?.error || "Failed to save system configuration.", "error");
      }
    } catch {
      notify("Network error while saving system configuration.", "error");
    } finally {
      setSaving(false);
    }
  };

  const addMentor = () => {
    setConfig((prev) => ({
      ...prev,
      facultyMentors: [
        ...prev.facultyMentors,
        { id: `m_${Date.now()}`, name: "", role: "Faculty Advisor", department: "CSE / IT" },
      ],
    }));
  };

  const removeMentor = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      facultyMentors: prev.facultyMentors.filter((m) => m.id !== id),
    }));
  };

  if (loading) {
    return <AdminSkeletonGrid cards={4} />;
  }

  return (
    <motion.form
      onSubmit={handleSave}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-5 pb-12"
    >
      {/* Top Action Header */}
      <div className="saas-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
              Self-Service CMS
            </span>
            <h2 className="text-base sm:text-lg font-black text-[#0F2547]">
              System Config &amp; Operational Rules
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Update branding, presenter slot limits, gamification rules, advisors &amp; mail templates live — zero code edits required.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadConfig}
            disabled={loading}
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-blue-600 cursor-pointer"
            title="Reload saved settings"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="submit"
            disabled={saving || !isAdmin}
            className="clay-btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Applying..." : "Save Configuration"}</span>
          </button>
        </div>
      </div>

      {/* SECTION GRID: BRANDING + WORKFLOW RULES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Club Identity & Maintenance */}
        <div className="saas-card p-5 space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-black uppercase tracking-widest text-[#0F2547]">Club Branding &amp; Portal State</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Full Club Name</label>
              <input
                type="text"
                required
                value={config.clubName}
                onChange={(e) => setConfig({ ...config, clubName: e.target.value })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-[#0F2547] outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Short Handle</label>
              <input
                type="text"
                required
                value={config.shortName}
                onChange={(e) => setConfig({ ...config, shortName: e.target.value })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-[#0F2547] outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Institutional Tagline</label>
            <input
              type="text"
              value={config.tagline}
              onChange={(e) => setConfig({ ...config, tagline: e.target.value })}
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-[#0F2547] outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
              Student Dashboard Announcement Banner (Optional)
            </label>
            <textarea
              rows={2}
              value={config.announcementText}
              onChange={(e) => setConfig({ ...config, announcementText: e.target.value })}
              placeholder="e.g. Cybersecurity Hackathon registrations close Friday 6:00 PM IST!"
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#0F2547] outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-black text-amber-950 block">Maintenance Lock Flag</span>
                <span className="text-[10px] font-medium text-amber-800">Marks portal maintenance state in global settings</span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.isMaintenanceMode}
              onClick={() => setConfig({ ...config, isMaintenanceMode: !config.isMaintenanceMode })}
              className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                config.isMaintenanceMode ? "bg-amber-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  config.isMaintenanceMode ? "translate-x-5" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        {/* 2. Operational & Gamification Rules */}
        <div className="saas-card p-5 space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-black uppercase tracking-widest text-[#0F2547]">Pipeline &amp; Gamification Rules</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-blue-600" /> Weekly Slots
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={config.slotMaxPresenters}
                onChange={(e) => setConfig({ ...config, slotMaxPresenters: Number(e.target.value) })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-black text-[#0F2547]"
              />
              <span className="text-[10px] text-slate-500 font-medium block">Max presenters/slot</span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" /> Nudge Days
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={30}
                value={config.nudgeCooldownDays}
                onChange={(e) => setConfig({ ...config, nudgeCooldownDays: Number(e.target.value) })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-black text-[#0F2547]"
              />
              <span className="text-[10px] text-slate-500 font-medium block">Student cooldown</span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-emerald-600" /> Exec Credits
              </label>
              <input
                type="number"
                min={0}
                max={200}
                value={config.creditsPerApproval}
                onChange={(e) => setConfig({ ...config, creditsPerApproval: Number(e.target.value) })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-black text-[#0F2547]"
              />
              <span className="text-[10px] text-slate-500 font-medium block">Per approved req</span>
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-blue-600" /> Official Social Directory (HTTPS Only)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(["instagram", "youtube", "linkedin", "github", "website"] as const).map((platform) => (
                <input
                  key={platform}
                  type="url"
                  value={config.socialLinks?.[platform] || ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      socialLinks: { ...config.socialLinks, [platform]: e.target.value },
                    })
                  }
                  placeholder={`https://... (${platform})`}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3 & 4: FACULTY ADVISORS + MAIL TEMPLATE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Faculty Advisors */}
        <div className="saas-card p-5 space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <h3 className="text-xs font-black uppercase tracking-widest text-[#0F2547]">
                Faculty Advisors Directory ({config.facultyMentors.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={addMentor}
              className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-black flex items-center gap-1 hover:bg-blue-100 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Mentor
            </button>
          </div>

          {config.facultyMentors.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border-2 border-dashed border-slate-200 text-xs font-bold text-slate-400">
              No faculty advisors configured yet. Click &ldquo;Add Mentor&rdquo; to populate.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {config.facultyMentors.map((mentor) => (
                <div key={mentor.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <input
                    type="text"
                    value={mentor.name}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        facultyMentors: config.facultyMentors.map((m) =>
                          m.id === mentor.id ? { ...m, name: e.target.value } : m
                        ),
                      })
                    }
                    placeholder="Advisor Name"
                    className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold outline-none"
                  />
                  <input
                    type="text"
                    value={mentor.role}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        facultyMentors: config.facultyMentors.map((m) =>
                          m.id === mentor.id ? { ...m, role: e.target.value } : m
                        ),
                      })
                    }
                    placeholder="Role / Title"
                    className="sm:w-36 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeMentor(mentor.id)}
                    aria-label="Remove mentor"
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-xl self-end sm:self-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reusable Default Mailer Template */}
        <div className="saas-card p-5 space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center gap-2">
            <Mail className="w-4 h-4 text-purple-600" />
            <h3 className="text-xs font-black uppercase tracking-widest text-[#0F2547]">
              Global Default Screening Mailer
            </h3>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Default Email Subject</label>
            <input
              type="text"
              value={config.defaultMailSubject}
              onChange={(e) => setConfig({ ...config, defaultMailSubject: e.target.value })}
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-[#0F2547] outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
              Default Template Body (Supports <code>{`{{name}}`}</code>, <code>{`{{topic}}`}</code>)
            </label>
            <textarea
              rows={5}
              value={config.mailTemplate}
              onChange={(e) => setConfig({ ...config, mailTemplate: e.target.value })}
              className="w-full bg-white border border-slate-200 rounded-2xl p-3.5 text-xs font-mono leading-relaxed outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>
    </motion.form>
  );
}
