"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { motion } from "framer-motion";
import { sendInvitesToShortlisted, sendMassEmails, sendDirectEmail } from "@/actions/admin";
import { getScreeningMailDefault, saveScreeningMailDefault } from "@/actions/config";
import {
  Send,
  PlusCircle,
  Trash2,
  Mail,
  Users,
  AtSign,
  Server,
  Copy,
  Check,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Monitor,
  Smartphone,
  Palette,
  CheckCircle2,
  Eye,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import {
  analyzeSpamRisk,
  buildBrandedEmailHtml,
  DEFAULT_SCREENING_BODY,
  DEFAULT_SCREENING_SUBJECT,
  EMAIL_PRESET_OPTIONS,
  formatBodyInputToFragment,
  type EmailDispatchStyleOptions,
  type EmailTemplatePreset,
} from "@/lib/emailTemplates";
import { useAdminUI } from "@/components/admin/AdminUIProvider";
import { SubTabPillBar, type SubTabOption } from "@/components/admin/MotionPrimitives";

interface MassRecipientRow {
  id: string;
  name: string;
  email: string;
}

const makeRecipientRow = (): MassRecipientRow => ({
  id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  name: "",
  email: "",
});

interface CommSlotProp {
  id: string;
  selectedTrainees?: { id: string; user?: { name?: string | null; email?: string | null } | null }[];
}

export default function CommunicationTab({ slot }: { slot: CommSlotProp | null }) {
  const { notify } = useAdminUI();
  const [commSubTab, setCommSubTab] = useState<"SCREENING" | "MASS" | "DIRECT" | "SMTP">("SCREENING");
  const [loading, setLoading] = useState<string>("");
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  // Visual Styling & Inbox-Safety Controls shared across compose tabs
  const [selectedPreset, setSelectedPreset] = useState<EmailTemplatePreset>("OFFICIAL_INVITE");
  const [customBadgeText, setCustomBadgeText] = useState("");
  const [ctaLabel, setCtaLabel] = useState("Open Club Portal");
  const [ctaUrl, setCtaUrl] = useState("");
  const [previewDevice, setPreviewDevice] = useState<"DESKTOP" | "MOBILE">("DESKTOP");
  const [showPreviewPane, setShowPreviewPane] = useState(true);

  const selectedStudents = slot?.selectedTrainees || [];

  const [screeningSubject, setScreeningSubject] = useState(DEFAULT_SCREENING_SUBJECT);
  const [screeningTemplate, setScreeningTemplate] = useState(DEFAULT_SCREENING_BODY);
  const [serverDefaultMail, setServerDefaultMail] = useState({
    subject: DEFAULT_SCREENING_SUBJECT,
    template: DEFAULT_SCREENING_BODY,
  });
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await getScreeningMailDefault();
        if (!active) return;
        if (res?.success && res.data) {
          setScreeningSubject(res.data.subject);
          setScreeningTemplate(res.data.template);
          setServerDefaultMail(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch server mail default:", err);
      }
    })();
    return () => {
      active = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const [massRecipients, setMassRecipients] = useState<MassRecipientRow[]>(() => [makeRecipientRow()]);
  const [massSubject, setMassSubject] = useState("");
  const [massTemplate, setMassTemplate] = useState(
    "Hello {{name}},\n\nHere is an important club update from the CyberKrisp team at UIET CSJM University.\n\nPlease check your student portal for full schedule details."
  );

  const [directEmail, setDirectEmail] = useState("");
  const [directSubject, setDirectSubject] = useState("");
  const [directBody, setDirectBody] = useState("");

  function handleTabSwitch(nextTab: "SCREENING" | "MASS" | "DIRECT" | "SMTP") {
    setCommSubTab(nextTab);
    if (nextTab === "SCREENING") {
      setSelectedPreset("OFFICIAL_INVITE");
      setCtaLabel("Open Club Portal");
    } else if (nextTab === "MASS") {
      setSelectedPreset("ANNOUNCEMENT");
      setCtaLabel("");
      setCtaUrl("");
    } else if (nextTab === "DIRECT") {
      setSelectedPreset("EXECUTIVE_NOTE");
      setCtaLabel("");
      setCtaUrl("");
    }
  }

  function currentStyleOpts(): EmailDispatchStyleOptions {
    return {
      preset: selectedPreset,
      badgeText: customBadgeText.trim() || undefined,
      ctaLabel: ctaLabel.trim() || undefined,
      ctaUrl: ctaUrl.trim() || undefined,
    };
  }

  async function copyTag(tag: string) {
    try {
      await navigator.clipboard.writeText(tag);
      setCopiedTag(tag);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedTag(null);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      notify("Clipboard copy unavailable in this browser context.", "error");
    }
  }

  async function handleSendScreeningInvites() {
    if (!slot?.id) {
      notify("Active weekly slot not loaded yet.", "error");
      return;
    }
    setLoading("screening-email");
    try {
      const res = await sendInvitesToShortlisted(slot.id, screeningTemplate, screeningSubject, currentStyleOpts());
      if (res?.success) {
        notify(res.message || "Screening invitations dispatched successfully!", "success");
      } else {
        notify(res?.error || "Failed to send invitations.", "error");
      }
    } catch {
      notify("Network error during email transmission.", "error");
    } finally {
      setLoading("");
    }
  }

  async function handlePermanentSave() {
    setLoading("saving-default");
    try {
      const res = await saveScreeningMailDefault(screeningSubject, screeningTemplate);
      if (res?.success && res.data) {
        setServerDefaultMail(res.data);
        setScreeningSubject(res.data.subject);
        setScreeningTemplate(res.data.template);
        notify(res.message || "Default screening mail saved on server!", "success");
      } else {
        notify(res?.error || "Only Supreme Admin can update server defaults.", "error");
      }
    } catch {
      notify("Network error saving server default template.", "error");
    } finally {
      setLoading("");
    }
  }

  function handleResetToServerDefault() {
    setScreeningSubject(serverDefaultMail.subject);
    setScreeningTemplate(serverDefaultMail.template);
    notify("Restored saved server default subject & message.", "success");
  }

  function addMassRecipientRow() {
    setMassRecipients((prev) => [...prev, makeRecipientRow()]);
  }

  function removeMassRecipientRow(id: string) {
    setMassRecipients((prev) => prev.filter((r) => r.id !== id));
  }

  function updateMassRecipient(id: string, field: "name" | "email", value: string) {
    setMassRecipients((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  }

  async function handleSendMassEmail(e: React.FormEvent) {
    e.preventDefault();
    setLoading("mass-email");
    try {
      const payload = massRecipients.filter((r) => r.name.trim() && r.email.trim());
      const res = await sendMassEmails(payload, massSubject, massTemplate, currentStyleOpts());
      if (res?.success) {
        notify(res.message || "Mass email broadcast completed!", "success");
        setMassSubject("");
      } else {
        notify(res?.error || "Failed to dispatch mass broadcast.", "error");
      }
    } catch {
      notify("Error connecting to SMTP server.", "error");
    } finally {
      setLoading("");
    }
  }

  async function handleSendDirectEmail(e: React.FormEvent) {
    e.preventDefault();
    setLoading("direct-email");
    try {
      const res = await sendDirectEmail(directEmail, directSubject, directBody, currentStyleOpts());
      if (res?.success) {
        notify(res.message || "Direct communication sent!", "success");
        setDirectEmail("");
        setDirectSubject("");
        setDirectBody("");
      } else {
        notify(res?.error || "Failed to dispatch direct mail.", "error");
      }
    } catch {
      notify("Network failure transmitting direct message.", "error");
    } finally {
      setLoading("");
    }
  }

  const activeSubject =
    commSubTab === "SCREENING" ? screeningSubject : commSubTab === "MASS" ? massSubject : directSubject;
  const activeBody =
    commSubTab === "SCREENING" ? screeningTemplate : commSubTab === "MASS" ? massTemplate : directBody;

  const spamCheck = useMemo(() => analyzeSpamRisk(activeSubject, activeBody), [activeSubject, activeBody]);

  const livePreviewHtml = useMemo(() => {
    const sampleDate = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    const rawSample = (activeBody || "Start typing your message on the left to preview the branded email layout.")
      .replace(/{{name}}/g, "Aarav Sharma")
      .replace(/{{topic}}/g, "Zero-Trust Network Architecture")
      .replace(/{{date}}/g, sampleDate)
      .replace(/{{portal_url}}/g, "/dashboard");

    return buildBrandedEmailHtml({
      preset: selectedPreset,
      badgeText: customBadgeText.trim() || undefined,
      title: activeSubject.trim() || "CyberKrisp Club Official Communication",
      preheader: activeSubject.trim() || "CyberKrisp Club Update",
      bodyHtml: formatBodyInputToFragment(rawSample),
      highlightRows:
        commSubTab === "SCREENING"
          ? [
              { label: "Presenter", value: "Aarav Sharma" },
              { label: "Topic", value: "Zero-Trust Network Architecture" },
              { label: "Issued On", value: sampleDate },
            ]
          : undefined,
      ctaLabel: ctaLabel.trim() || undefined,
      ctaUrl: ctaLabel.trim() ? ctaUrl.trim() || "https://cyberkrisp.vercel.app/dashboard" : undefined,
    });
  }, [activeBody, activeSubject, commSubTab, ctaLabel, ctaUrl, customBadgeText, selectedPreset]);

  const commTabs: SubTabOption<"SCREENING" | "MASS" | "DIRECT" | "SMTP">[] = [
    { key: "SCREENING", label: `Screening (${selectedStudents.length})`, icon: Mail },
    { key: "MASS", label: "Mass Broadcast", icon: Users },
    { key: "DIRECT", label: "Direct Mail", icon: AtSign },
    { key: "SMTP", label: "Inbox & SMTP", icon: Server },
  ];

  const isComposeTab = commSubTab !== "SMTP";

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      className="bg-white/95 backdrop-blur-sm border border-slate-200/80 rounded-3xl p-4 sm:p-6 md:p-7 shadow-[0_8px_30px_rgba(15,37,71,0.05)] space-y-6"
    >
      {/* Top Header & Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <span className="clay-badge-blue px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-1.5 inline-block">
            Primary-Inbox Mail Studio
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-[#0F2547]">Communication Suite</h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Design branded HTML + Plain-Text emails with live spam checking and instant desktop/mobile preview.
          </p>
        </div>

        <SubTabPillBar
          layoutGroupId="comm-tabs"
          options={commTabs}
          activeKey={commSubTab}
          onChange={handleTabSwitch}
        />
      </div>

      {/* Shared Visual Theme Picker + Spam-Safety Meter */}
      {isComposeTab && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* Style Preset Selector */}
          <div className="xl:col-span-7 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-blue-600" /> Email Visual Theme &amp; CTA
              </span>
              <button
                type="button"
                onClick={() => setShowPreviewPane((p) => !p)}
                className="text-[11px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
              >
                {showPreviewPane ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPreviewPane ? "Hide Preview" : "Show Live Preview"}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {EMAIL_PRESET_OPTIONS.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedPreset(preset.id)}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? "bg-white border-blue-500 ring-2 ring-blue-500/15 shadow-xs"
                        : "bg-white/70 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: preset.accentHex }}
                      />
                      <span className="text-[11px] font-black text-[#0F2547] truncate">{preset.label}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 font-medium leading-tight line-clamp-1">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <input
                type="text"
                value={customBadgeText}
                onChange={(e) => setCustomBadgeText(e.target.value)}
                placeholder="Custom Header Badge (optional)"
                className="clay-input px-3 py-1.5 text-xs font-semibold bg-white"
              />
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Button Label (e.g. Open Club Portal)"
                className="clay-input px-3 py-1.5 text-xs font-semibold bg-white"
              />
              <input
                type="url"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="Custom Button URL (default: Portal)"
                className="clay-input px-3 py-1.5 text-xs font-semibold bg-white"
              />
            </div>
          </div>

          {/* Live Spam-Safety Score Meter */}
          <div
            className={`xl:col-span-5 rounded-2xl p-4 border flex flex-col justify-between gap-2 ${
              spamCheck.level === "GREAT"
                ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                : spamCheck.level === "FAIR"
                ? "bg-amber-50/70 border-amber-200 text-amber-900"
                : "bg-rose-50/70 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {spamCheck.level === "GREAT" ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span className="text-xs font-black uppercase tracking-wider">
                  Inbox Deliverability Check
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-white/90 border border-current/20">
                {spamCheck.score}/100 &bull; {spamCheck.level}
              </span>
            </div>

            {spamCheck.tips.length === 0 ? (
              <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Clean subject, balanced links, and paired multipart plain-text mirror active. Primary-Inbox friendly.
              </p>
            ) : (
              <ul className="space-y-1 text-[11px] font-semibold">
                {spamCheck.tips.slice(0, 3).map((tip) => (
                  <li key={tip} className="flex items-start gap-1.5">
                    <span className="mt-1 w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Split Workspace: Editor (Left) + Live Visual Preview (Right) */}
      {isComposeTab && (
        <div className={`grid grid-cols-1 ${showPreviewPane ? "lg:grid-cols-12" : ""} gap-6 items-start`}>
          {/* LEFT: FORM COMPOSER */}
          <div className={showPreviewPane ? "lg:col-span-6 space-y-5" : "space-y-5"}>
            {commSubTab === "SCREENING" && (
              <div className="space-y-4">
                <div className="bg-blue-50/50 border border-blue-200/70 p-3.5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Personalization Tokens
                    </span>
                    <span className="text-[10px] text-slate-500 font-semibold">Click to copy</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["{{name}}", "{{topic}}", "{{date}}", "{{portal_url}}"].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => copyTag(tag)}
                        className="clay-btn px-2.5 py-1 text-[11px] font-mono font-bold flex items-center gap-1 bg-white text-blue-800 hover:text-blue-600"
                      >
                        {copiedTag === tag ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{tag}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Email Subject Line
                  </label>
                  <input
                    type="text"
                    value={screeningSubject}
                    onChange={(e) => setScreeningSubject(e.target.value)}
                    className="clay-input w-full px-4 py-2.5 text-xs sm:text-sm font-bold"
                    placeholder="e.g. Cyber Bulletin Screening Invitation — Shortlisted Presenter"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Message Body (Plain text or simple HTML)
                  </label>
                  <textarea
                    rows={9}
                    value={screeningTemplate}
                    onChange={(e) => setScreeningTemplate(e.target.value)}
                    className="clay-input w-full p-4 text-xs sm:text-sm font-sans leading-relaxed font-medium"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-1">
                  {(screeningSubject !== serverDefaultMail.subject ||
                    screeningTemplate !== serverDefaultMail.template) && (
                    <button
                      type="button"
                      onClick={handleResetToServerDefault}
                      className="clay-btn w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset to Default</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePermanentSave}
                    disabled={loading === "saving-default"}
                    className="clay-btn w-full sm:w-auto px-5 py-2.5 text-xs font-black text-slate-700 hover:text-blue-700 text-center disabled:opacity-50"
                  >
                    {loading === "saving-default" ? "Saving..." : "Save Server Default"}
                  </button>
                  <button
                    type="button"
                    onClick={handleSendScreeningInvites}
                    disabled={loading === "screening-email" || !slot?.id || selectedStudents.length === 0}
                    className="clay-btn-primary w-full sm:w-auto px-6 py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {loading === "screening-email"
                        ? "Transmitting..."
                        : `Dispatch to ${selectedStudents.length} Shortlisted`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {commSubTab === "MASS" && (
              <form onSubmit={handleSendMassEmail} className="space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                      Recipients ({massRecipients.length})
                    </label>
                    <button
                      type="button"
                      onClick={addMassRecipientRow}
                      className="clay-btn px-3 py-1.5 text-xs font-bold text-blue-600 flex items-center gap-1 hover:text-blue-800"
                    >
                      <PlusCircle className="w-3.5 h-3.5" /> Add Row
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[240px] overflow-y-auto no-scrollbar pr-1">
                    {massRecipients.map((recipient) => (
                      <div
                        key={recipient.id}
                        className="bg-slate-50 border border-slate-200/80 rounded-2xl p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                      >
                        <input
                          type="text"
                          required
                          placeholder="Name (e.g. Rahul Verma)"
                          value={recipient.name}
                          onChange={(e) => updateMassRecipient(recipient.id, "name", e.target.value)}
                          className="clay-input flex-1 px-3 py-1.5 text-xs font-bold bg-white"
                        />
                        <input
                          type="email"
                          required
                          placeholder="Email Address"
                          value={recipient.email}
                          onChange={(e) => updateMassRecipient(recipient.id, "email", e.target.value)}
                          className="clay-input flex-1 px-3 py-1.5 text-xs font-bold bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => removeMassRecipientRow(recipient.id)}
                          disabled={massRecipients.length === 1}
                          aria-label="Remove recipient row"
                          className="self-end sm:self-center p-1.5 text-red-500 hover:bg-red-50 rounded-xl disabled:opacity-30 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Broadcast Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={massSubject}
                    onChange={(e) => setMassSubject(e.target.value)}
                    className="clay-input w-full px-4 py-2.5 text-xs sm:text-sm font-bold"
                    placeholder="e.g. Cybersecurity Club Orientation Schedule — Friday"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Broadcast Body (Supports <code>{`{{name}}`}</code> &amp; <code>{`{{date}}`}</code>)
                  </label>
                  <textarea
                    required
                    rows={7}
                    value={massTemplate}
                    onChange={(e) => setMassTemplate(e.target.value)}
                    className="clay-input w-full p-4 text-xs font-sans font-medium leading-relaxed"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={loading === "mass-email"}
                    className="clay-btn-primary w-full sm:w-auto px-7 py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg"
                  >
                    <Send className="w-4 h-4" />
                    <span>{loading === "mass-email" ? "Transmitting..." : "Execute Mass Broadcast"}</span>
                  </button>
                </div>
              </form>
            )}

            {commSubTab === "DIRECT" && (
              <form onSubmit={handleSendDirectEmail} className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Recipient Student Email
                  </label>
                  <input
                    type="email"
                    required
                    value={directEmail}
                    onChange={(e) => setDirectEmail(e.target.value)}
                    className="clay-input w-full px-4 py-2.5 text-xs sm:text-sm font-bold"
                    placeholder="e.g. trainee@csjmu.ac.in"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Email Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={directSubject}
                    onChange={(e) => setDirectSubject(e.target.value)}
                    className="clay-input w-full px-4 py-2.5 text-xs sm:text-sm font-bold"
                    placeholder="e.g. Recording Slot Schedule Update"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Direct Message Content
                  </label>
                  <textarea
                    required
                    rows={8}
                    value={directBody}
                    onChange={(e) => setDirectBody(e.target.value)}
                    className="clay-input w-full p-4 text-xs font-sans font-medium leading-relaxed"
                    placeholder="Write a clear, personalized message..."
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={loading === "direct-email"}
                    className="clay-btn-primary w-full sm:w-auto px-7 py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg"
                  >
                    <Send className="w-4 h-4" />
                    <span>{loading === "direct-email" ? "Dispatching..." : "Dispatch Direct Mail"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* RIGHT: LIVE BRANDED HTML PREVIEW */}
          {showPreviewPane && (
            <div className="lg:col-span-6 bg-slate-100/90 border border-slate-200/90 rounded-3xl p-3 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                    Live Inbox Preview
                  </span>
                  <span className="text-xs font-bold text-[#0F2547] truncate block max-w-[260px]">
                    Subject: {activeSubject.trim() || "(Untitled Email)"}
                  </span>
                </div>
                <div className="inline-flex bg-white border border-slate-200 rounded-xl p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("DESKTOP")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      previewDevice === "DESKTOP" ? "bg-[#0F2547] text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("MOBILE")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      previewDevice === "MOBILE" ? "bg-[#0F2547] text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" /> Mobile
                  </button>
                </div>
              </div>

              <div className="flex justify-center bg-slate-200/70 rounded-2xl p-2 sm:p-3 overflow-hidden">
                <iframe
                  title="Live Branded Email Preview"
                  sandbox=""
                  srcDoc={livePreviewHtml}
                  className={`bg-white rounded-xl border border-slate-200 shadow-xs transition-all duration-200 ${
                    previewDevice === "MOBILE" ? "w-[360px] max-w-full h-[520px]" : "w-full h-[520px]"
                  }`}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: INBOX DELIVERABILITY & SMTP ARCHITECTURE */}
      {commSubTab === "SMTP" && (
        <div className="space-y-5">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-2">
            <h3 className="text-sm font-black text-emerald-950 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Active Anti-Spam Protections in Codebase
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1 text-xs">
              <div className="bg-white/85 border border-emerald-200/80 rounded-xl p-3">
                <span className="font-black text-[#0F2547] block mb-0.5">1. Multipart Alternative MIME</span>
                <p className="text-slate-600 font-medium">
                  Every email now automatically ships with a clean <code>text/plain</code> mirror beside responsive HTML5 tables, eliminating <code>MIME_HTML_ONLY</code> spam penalties.
                </p>
              </div>
              <div className="bg-white/85 border border-emerald-200/80 rounded-xl p-3">
                <span className="font-black text-[#0F2547] block mb-0.5">2. Pooled Rate-Limited Dispatch</span>
                <p className="text-slate-600 font-medium">
                  SMTP transport runs with connection pooling (<code>maxConnections: 3</code>, <code>rateLimit: 2/sec</code>) so bursts never look like bot blasts.
                </p>
              </div>
              <div className="bg-white/85 border border-emerald-200/80 rounded-xl p-3">
                <span className="font-black text-[#0F2547] block mb-0.5">3. Unified Sender &amp; Clean Subjects</span>
                <p className="text-slate-600 font-medium">
                  All 11 mail paths share a unified <code>From</code> header + <code>Reply-To</code> and remove emoji/spam-bait phrases from default subjects.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-5 space-y-3 text-xs text-amber-950">
            <strong className="block text-sm font-black">
              Why Free <code>@gmail.com</code> SMTP Can Still Trigger Spam &amp; Permanent Production Upgrade Path
            </strong>
            <p className="font-medium leading-relaxed text-amber-900">
              Free <code>@gmail.com</code> accounts do not let you publish custom DKIM/DMARC records on your own domain and share consumer IP/spam thresholds when emailing 30+ students with similar messages. The transport layer already supports plugging in a dedicated transactional relay via environment variables without changing any code:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="bg-white/90 border border-amber-200/80 rounded-xl p-3.5 space-y-1">
                <span className="font-black text-[#0F2547] block">Step A — Add Transactional SMTP (Brevo / Resend Free Tier)</span>
                <p className="text-slate-600 font-medium">
                  Set <code>SMTP_HOST</code>, <code>SMTP_PORT=465</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>, and <code>SMTP_FROM_EMAIL</code> in Vercel / <code>.env</code>. Leave unset to keep using <code>GMAIL_EMAIL</code> + <code>GMAIL_APP_PASSWORD</code>.
                </p>
              </div>
              <div className="bg-white/90 border border-amber-200/80 rounded-xl p-3.5 space-y-1">
                <span className="font-black text-[#0F2547] block">Step B — Verify SPF, DKIM &amp; DMARC DNS Records</span>
                <p className="text-slate-600 font-medium">
                  In your domain DNS (e.g. Cloudflare), publish the provider&apos;s <strong>SPF TXT</strong>, <strong>DKIM CNAME/TXT</strong>, and <code>_dmarc</code> TXT (<code>v=DMARC1; p=quarantine;</code>). Have club members mark the first email &ldquo;Not Spam&rdquo; to train Gmail&apos;s engagement filter.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.section>
  );
}
