"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import {
  ShieldAlert, PlusCircle, Trash2, GripVertical, Type, List, Upload, CheckCircle, XCircle, CheckSquare, 
  Download, Database, Settings, Send, Eye, EyeOff, FolderKanban, ChevronLeft, ChevronDown, ChevronRight, Globe, Lock, 
  Hash, LayoutTemplate, FileText, PenTool, LayoutPanelLeft, MousePointerSquareDashed, Play, Bold, Italic, 
  ListOrdered, Heading, AlertTriangle, ArrowUp, ArrowDown, MonitorPlay, Camera, Link as LinkIcon,
  PlugZap, Plug, Palette, RotateCcw, Bell
} from "lucide-react";
import { getAllFormsAdmin, saveCompleteForm, toggleFormStatus, deleteForm, plugFormToWorkflow, unplugFormFromWorkflow } from "@/actions/settings";
import { fetchAllApplications, allowReattempt, deleteVaultEntry, sendDirectEmail } from "@/actions/admin";
import { submitReviewRequest } from "@/actions/requests";

// 🟢 SECURITY FIX: Robust Zero-Dependency XSS Sanitizer for Admin Previews (CWE-79)
const DOMPurify = {
  sanitize: (html: string) => {
    if (!html) return "";
    if (typeof window === 'undefined') return html; // SSR fallback
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const elements = doc.querySelectorAll('*');
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'META', 'STYLE', 'LINK', 'BASE'].includes(el.tagName)) {
        el.remove(); continue;
      }
      const attrs = el.attributes;
      for (let j = attrs.length - 1; j >= 0; j--) {
        if (attrs[j].name.toLowerCase().startsWith('on') || attrs[j].value.toLowerCase().includes('javascript:')) {
          el.removeAttribute(attrs[j].name);
        }
      }
    }
    return doc.body.innerHTML;
  }
};

interface SettingsTabProps {
  isAdmin?: boolean;
}

export default function SettingsTab({ isAdmin: propIsAdmin }: SettingsTabProps = {}) {
  const { data: session } = useSession();

  // 🟢 BULLETPROOF ADMIN CLEARANCE: Prop > Route Guard > Session Authority
  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    if (propIsAdmin !== undefined) return propIsAdmin;
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) return true;
    return session?.user?.role === "CLUB_ADMIN" || session?.user?.email === "admin@csjmu.ac.in";
  });

  useEffect(() => {
    if (propIsAdmin !== undefined) {
      setIsAdmin(propIsAdmin);
    } else if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) {
      setIsAdmin(true);
    } else if (session?.user?.role === "CLUB_ADMIN" || session?.user?.email === "admin@csjmu.ac.in") {
      setIsAdmin(true);
    }
  }, [propIsAdmin, session]);

  const [loading, setLoading] = useState<string>("init");
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [settingsSubTab, setSettingsSubTab] = useState<"BUILDER" | "PUBLISHED" | "RESPONSES">("BUILDER");
  
  const [forms, setForms] = useState<any[]>([]);
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [studentResponses, setStudentResponses] = useState<any[]>([]);
  const [vaultFormId, setVaultFormId] = useState("");
  const [selectedResponseIndex, setSelectedResponseIndex] = useState<number | null>(null);

  const [builderView, setBuilderView] = useState<"INSTRUCTIONS" | "FIELDS" | "DECLARATION" | "PREVIEW">("INSTRUCTIONS");
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);

  function notify(text: string, type: "success" | "error" = "success") {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 5000);
  }

  useEffect(() => {
    async function loadData() {
      const formsRes = await getAllFormsAdmin();
      let masterDbId = "master"; 
      
      if (formsRes.success && formsRes.data && formsRes.data.length > 0) {
        setForms(formsRes.data);
        setEditingFormId(formsRes.data[0].id);
        setVaultFormId(formsRes.data[0].id);
        const mForm = formsRes.data.find((f:any) => f.isMaster);
        if (mForm) masterDbId = mForm.id;
      } else {
        const defaultMaster = {
          id: "master", serial: 1, title: "Master Form: Weekly Bulletin", description: "Main application form for club presenters.",
          isMaster: true, isActive: true, execVaultAccess: true, formMode: "QUEUE", hasDeclaration: true,
          // 🟢 FIX: Modernized Instruction Default with Theme Payload
          instructionText: JSON.stringify({ theme: "classic", blocks: [{ id: '1', type: 'h3', content: 'Official Program Guidelines' }] }),
          declarationText: "I agree to the terms.",
          questions: []
        };
        setForms([defaultMaster]);
        setEditingFormId("master");
        setVaultFormId("master");
      }

      const appsRes = await fetchAllApplications();
      if (appsRes.success && appsRes.data) {
        const realData = appsRes.data.map((app: any) => ({
          ...app,
          formId: app.formId, 
          name: app.user?.name || app.name || "Unknown User", 
          email: app.user?.email || app.email || "No Email",
          appliedAt: app.appliedAt || app.createdAt,
          date: new Date(app.appliedAt || app.createdAt || Date.now()).toLocaleDateString(),
        }));
        setStudentResponses(realData);
      }
      setLoading("");
    }
    loadData();
  }, []);

  const activeForm = forms.find(f => f.id === editingFormId);

  const updateActiveForm = (updates: any) => {
    setForms(forms.map(f => f.id === editingFormId ? { ...f, ...updates } : f));
  };

  const addField = (type: string) => {
    const newField = {
      id: `f_${Date.now()}`, fieldName: `field_${Date.now()}`, fieldLabel: type === 'FILE_UPLOAD' ? "Upload Document" : "New Question",
      fieldType: type, options: type === 'FILE_UPLOAD' ? ['.pdf', '.jpg', '.png'] : ["Option 1"], 
      isRequired: true, isHighlighted: false, maxLength: type === 'FILE_UPLOAD' ? 5 : null, 
      isMultiSelect: false, placeholder: ""
    };
    updateActiveForm({ questions: [...(activeForm?.questions || []), newField] });
    setActiveFieldId(newField.id);
    setBuilderView("FIELDS");
  };

  const moveField = (index: number, direction: "up" | "down") => {
    const newQuestions = [...(activeForm?.questions || [])];
    if (direction === "up" && index > 0) [newQuestions[index - 1], newQuestions[index]] = [newQuestions[index], newQuestions[index - 1]];
    else if (direction === "down" && index < newQuestions.length - 1) [newQuestions[index + 1], newQuestions[index]] = [newQuestions[index], newQuestions[index + 1]];
    updateActiveForm({ questions: newQuestions });
  };

  const updateField = (id: string, key: string, value: any) => {
    if (key === "isHighlighted" && value === true && (activeForm?.questions || []).filter((f:any) => f.isHighlighted).length >= 4) {
      return notify("Maximum 4 pinned fields allowed!", "error");
    }
    updateActiveForm({ questions: activeForm?.questions.map((f:any) => f.id === id ? { ...f, [key]: value } : f) });
  };

  const removeField = (id: string) => {
    updateActiveForm({ questions: activeForm?.questions.filter((f:any) => f.id !== id) });
    if (activeFieldId === id) setActiveFieldId(null);
  };

  const handleCreateNewForm = () => {
    const defaultPayload = {
      theme: "classic",
      blocks: [
        { id: '1', type: 'h3', content: 'Official Program Guidelines' },
        { id: '2', type: 'p', content: 'Please read the following instructions carefully before proceeding.' }
      ]
    };
    const newForm = {
      id: `new_${Date.now()}`, title: "Untitled Event", description: "", 
      instructionText: JSON.stringify(defaultPayload),
      isMaster: false, isActive: false, execVaultAccess: true, formMode: "EVENT",
      hasDeclaration: true, declarationText: "I agree to the terms.", questions: []
    };
    setForms([...forms, newForm]);
    setEditingFormId(newForm.id);
    setActiveFieldId(null);
    setBuilderView("FIELDS");
  };

  const handlePublishForm = async () => {
    if (!activeForm) return;
    setLoading("publish");
    const publishData = { ...activeForm, isActive: true };
    const res = await saveCompleteForm(activeForm.id, publishData, activeForm.questions || []);
    if (res.success) { 
      notify(res.message || "Form published successfully!", "success");
      const formsRes = await getAllFormsAdmin();
      if (formsRes.success && formsRes.data) {
        setForms(formsRes.data);
        if (res.formId) {
          setEditingFormId(res.formId);
        }
      }
    } else {
      notify(res.error || "Failed to publish form", "error");
    }
    setLoading("");
  };

  const handleUnplugForm = async (formId: string) => {
    setLoading("plug_" + formId);
    const res = await unplugFormFromWorkflow(formId);
    if (res.success) {
      notify(res.message, "success");
      setForms(forms.map(f => ({ ...f, isMaster: false, formMode: "EVENT" })));
    } else {
      notify(res.error || "Failed to disconnect form.", "error");
    }
    setLoading("");
  };

  const handleSubmitForReview = async () => {
    if (!activeForm) return;

    if (!activeForm.questions || activeForm.questions.length === 0) {
      notify("Cannot submit an empty form. Please add at least one question.", "error");
      return;
    }

    const highlightedCount = (activeForm.questions || []).filter((f: any) => f.isHighlighted).length;
    if (highlightedCount > 4) {
      notify("Validation Error: You can pin a maximum of 4 fields to the Submissions Vault.", "error");
      return;
    }

    setLoading("publish");

    const payload = {
      formId: activeForm.id,
      title: activeForm.title || "Untitled Form",
      description: activeForm.description || "",
      instructionText: activeForm.instructionText || "",
      formMode: activeForm.formMode || "NORMAL",
      isMaster: activeForm.isMaster || false,
      hasDeclaration: activeForm.hasDeclaration ?? false,
      declarationText: activeForm.declarationText || "",
      fields: (activeForm.questions || []).map((q: any, idx: number) => ({
        fieldName: q.fieldName || `field_${Date.now()}_${idx}`,
        fieldLabel: q.fieldLabel || `Field ${idx + 1}`,
        fieldType: q.fieldType || "TEXT",
        options: q.options || [],
        isRequired: q.isRequired ?? true,
        isHighlighted: q.isHighlighted ?? false,
        placeholder: q.placeholder || "",
        maxLength: q.maxLength ? Number(q.maxLength) : null,
        isMultiSelect: q.isMultiSelect ?? false,
        orderIndex: idx
      }))
    };

    const res = await submitReviewRequest("UPDATE_FORM", payload);
    if (res.success) { 
      notify("Form changes submitted to Supreme Admin for review! Check your Activity Pathway.", "success");
    } else {
      notify(res.error || "Failed to submit form for review.", "error");
    }
    setLoading("");
  };

  // 🟢 SAFE LOGIC: Dedicated Portal Visibility Toggle (Never touches or deletes questions)
  const toggleFormActiveStatus = async (formId: string, currentStatus: boolean) => {
    setLoading(`toggle_active_${formId}`);
    try {
      const res = await toggleFormStatus(formId, { isActive: !currentStatus });
      if (res.success) {
        setForms(forms.map(f => f.id === formId ? { ...f, isActive: !currentStatus } : f));
        notify(res.message || (!currentStatus ? "Portal intake enabled (LIVE)" : "Portal intake disabled (HIDDEN)"), "success");
      } else {
        notify(res.error || "Failed to change visibility", "error");
      }
    } catch (error) {
      notify("Network error", "error");
    }
    setLoading("");
  };

  // 🟢 SAFE LOGIC: Dedicated Exec Vault Access Toggle (Never touches or deletes questions)
  const toggleExecVaultAccess = async (formId: string, currentAccess: boolean) => {
    setLoading(`toggle_vault_${formId}`);
    try {
      const res = await toggleFormStatus(formId, { execVaultAccess: !currentAccess });
      if (res.success) {
        setForms(forms.map(f => f.id === formId ? { ...f, execVaultAccess: !currentAccess } : f));
        notify(res.message || (!currentAccess ? "Exec access granted" : "Exec access revoked"), "success");
      } else {
        notify(res.error || "Failed to change vault access", "error");
      }
    } catch (error) {
      notify("Network error", "error");
    }
    setLoading("");
  };

  // 🟢 NEW: Delete Form Handler
  const handleDeleteForm = async (formId: string, formTitle: string) => {
    if (!confirm(`Are you sure you want to permanently delete "${formTitle}"? This cannot be undone.`)) {
      return;
    }
    setLoading(`delete_${formId}`);
    try {
      const res = await deleteForm(formId);
      if (res.success) {
        notify(res.message || "Form deleted successfully!", "success");
        const remaining = forms.filter(f => f.id !== formId);
        setForms(remaining);
        if (editingFormId === formId) {
          setEditingFormId(remaining[0]?.id || null);
          setActiveFieldId(null);
        }
      } else {
        notify(res.error || "Failed to delete form", "error");
      }
    } catch (error) {
      notify("Network error while deleting form", "error");
    }
    setLoading("");
  };

  // 🟢 NEW: Jump Shortcuts
  const handleJumpToBuilder = (formId: string) => {
    setEditingFormId(formId);
    setActiveFieldId(null);
    setSettingsSubTab("BUILDER");
    setBuilderView("FIELDS");
  };

  const handleQuickPreview = (formId: string) => {
    setEditingFormId(formId);
    setActiveFieldId(null);
    setSettingsSubTab("BUILDER");
    setBuilderView("PREVIEW");
  };

  const handlePlugForm = async (formId: string) => {
    setLoading("plug_" + formId);
    const res = await plugFormToWorkflow(formId);
    if (res.success) {
      notify(res.message, "success");
      setForms(forms.map(f => ({ ...f, isMaster: f.id === formId, formMode: f.id === formId ? "QUEUE" : "EVENT" })));
    } else {
      notify(res.error || "Failed to connect form.", "error");
    }
    setLoading("");
  };

  // 🟢 NEW: Enhanced Instruction Block Parsing (Handles Old Arrays and New Objects)
  const getInstructionData = () => {
    // 🟢 LOGIC FIX: Injecting isEnabled property to strictly toggle instruction view
    if (!activeForm?.instructionText) return { isEnabled: true, theme: "classic", blocks: [] };
    try {
      const parsed = JSON.parse(activeForm.instructionText);
      if (Array.isArray(parsed)) return { isEnabled: true, theme: "classic", blocks: parsed }; 
      return { isEnabled: parsed.isEnabled ?? true, theme: parsed.theme || "classic", blocks: parsed.blocks || [] };
    } catch {
      return { isEnabled: true, theme: "classic", blocks: [{ id: 'old', type: 'p', content: activeForm.instructionText }] };
    }
  };

  const updateInstructionData = (newTheme?: string, newBlocks?: any[], newIsEnabled?: boolean) => {
    const current = getInstructionData();
    const finalPayload = {
      isEnabled: newIsEnabled !== undefined ? newIsEnabled : current.isEnabled,
      theme: newTheme !== undefined ? newTheme : current.theme,
      blocks: newBlocks !== undefined ? newBlocks : current.blocks
    };
    updateActiveForm({ instructionText: JSON.stringify(finalPayload) });
  };

  const updateInstructionBlock = (id: string, newContent: string) => {
    const updatedBlocks = getInstructionData().blocks.map((b: any) => b.id === id ? { ...b, content: newContent } : b);
    updateInstructionData(undefined, updatedBlocks);
  };

  const removeInstructionBlock = (id: string) => {
    const updatedBlocks = getInstructionData().blocks.filter((b: any) => b.id !== id);
    updateInstructionData(undefined, updatedBlocks);
  };

  const addInstructionBlock = (type: 'h3' | 'p' | 'bullet' | 'number' | 'alert') => {
    const newBlock = { id: `block_${Date.now()}`, type, content: '' };
    updateInstructionData(undefined, [...getInstructionData().blocks, newBlock]);
  };

  // 🟢 NEW: High-Performance CSV Export Logic
  const handleExportCSV = () => {
    const dataToExport = studentResponses.filter(r => r.formId === vaultFormId);
    if (dataToExport.length === 0) return notify("No data to export.", "error");

    const headers = ["Applicant Name", "Email", "Applied On", ...pinnedFields.map((f:any) => f.fieldLabel)];
    const csvRows = [headers.join(",")];

    dataToExport.forEach(res => {
      let parsed: any = {}; try { parsed = JSON.parse(res.dynamicData || "{}"); } catch(e){}
      const row = [
        `"${res.name}"`, `"${res.email}"`, `"${res.date}"`,
        ...pinnedFields.map((f:any) => `"${parsed[f.fieldLabel] ? String(parsed[f.fieldLabel]).replace(/"/g, '""') : '-'}"`)
      ];
      csvRows.push(row.join(","));
    });

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `DataVault_Export_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  const activeField = activeForm?.questions?.find((f:any) => f.id === activeFieldId);
  const allowedVaultForms = forms.filter(f => isAdmin || f.execVaultAccess);
  const vaultFormConfig = allowedVaultForms.find(f => f.id === vaultFormId) || allowedVaultForms[0];
  const pinnedFields = vaultFormConfig?.questions?.filter((f: any) => f.isHighlighted) || [];
  
  // 🟢 SMART FILTER: Current Vault Submissions & Length for Smooth Pagination
  const effectiveVaultId = vaultFormConfig?.id || vaultFormId;
  const currentFilteredResponses = studentResponses.filter(r => r.formId === effectiveVaultId);
  const totalFilteredCount = currentFilteredResponses.length;

  // 🟢 KEYBOARD SHORTCUTS FOR SUBMISSION MODAL (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    if (selectedResponseIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        setSelectedResponseIndex(prev => (prev !== null && prev > 0 ? prev - 1 : prev));
      } else if (e.key === "ArrowRight") {
        setSelectedResponseIndex(prev => (prev !== null && prev < totalFilteredCount - 1 ? prev + 1 : prev));
      } else if (e.key === "Escape") {
        setSelectedResponseIndex(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedResponseIndex, totalFilteredCount]);

  if (loading === "init") return <div className="p-10 text-center font-bold text-slate-500">Initializing Engine...</div>;

  const currentTheme = getInstructionData().theme;
  const currentBlocks = getInstructionData().blocks;

  return (
    <section className="space-y-6 animate-in fade-in">
      {message && (
        <div className={`p-4 rounded-xl text-xs font-bold text-center border shadow-sm ${message.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-800 border-red-200"}`}>
          {message.text}
        </div>
      )}

      {/* TOP NAVIGATION MODULE */}
      <div className="clay-card p-2 sm:p-2.5 rounded-[28px] flex items-center overflow-x-auto no-scrollbar shadow-sm gap-2 border-2 border-white/95">
        <button 
          onClick={() => setSettingsSubTab("BUILDER")} 
          className={`flex-1 px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 ${
            settingsSubTab === "BUILDER" 
              ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25" 
              : "text-slate-600 hover:text-blue-700 hover:bg-white"
          }`}
        >
          <PenTool className="w-3.5 h-3.5" /> <span>Form Engine Editor</span>
        </button>
        <button 
          onClick={() => setSettingsSubTab("PUBLISHED")} 
          className={`flex-1 px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 ${
            settingsSubTab === "PUBLISHED" 
              ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/25" 
              : "text-slate-600 hover:text-emerald-700 hover:bg-white"
          }`}
        >
          <FolderKanban className="w-3.5 h-3.5" /> <span>Live Intake Control</span>
        </button>
        {allowedVaultForms.length > 0 && (
          <button 
            onClick={() => setSettingsSubTab("RESPONSES")} 
            className={`flex-1 px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 ${
              settingsSubTab === "RESPONSES" 
                ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-500/25" 
                : "text-slate-600 hover:text-purple-700 hover:bg-white"
            }`}
          >
            <Database className="w-3.5 h-3.5" /> <span>Submissions Vault</span>
          </button>
        )}
      </div>

      {/* ========================================================= */}
      {/* 🛠️ PREMIUM SPA EDITOR (NOTION/WEBFLOW STYLE)            */}
      {/* ========================================================= */}
      {settingsSubTab === "BUILDER" && activeForm && (
        <div className="w-full space-y-6 animate-in fade-in">
          {/* EDITOR TOPBAR */}
          <div className="clay-card p-4 sm:p-5 rounded-3xl border-2 border-white/95 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">Target Form</span>
                <select 
                  value={editingFormId || ""} 
                  onChange={(e) => {
                    setEditingFormId(e.target.value);
                    setActiveFieldId(null);
                  }} 
                  className="clay-inset text-[#0F2547] text-xs sm:text-sm font-black px-4 py-2.5 rounded-2xl outline-none cursor-pointer border border-slate-200/80 shadow-inner min-w-[220px]"
                >
                  <optgroup label="👑 CORE PROGRAM PIPELINE (Presenter Workflow)">
                    {forms.filter(f => f.isMaster).map(form => (
                      <option key={form.id} value={form.id}>
                        ⭐ {form.title} (Core Pipeline)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="📅 CAMPUS EVENTS &amp; CUSTOM INTAKES">
                    {forms.filter(f => !f.isMaster).map(form => (
                      <option key={form.id} value={form.id}>
                        📄 {form.title} ({form.formMode === "EVENT" ? "Event Form" : "Custom Intake"})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Scope & Distinction Banner */}
              {activeForm.isMaster ? (
                <div className="hidden sm:flex items-center gap-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 px-3.5 py-2 rounded-2xl shadow-xs">
                  <PlugZap className="w-4 h-4 text-amber-600 animate-pulse shrink-0" />
                  <div>
                    <span className="text-[10px] font-black uppercase text-amber-900 block leading-tight">Core Program Pipeline</span>
                    <span className="text-[9px] font-bold text-amber-700/80">Applicants route to Candidate Workflow &amp; Weekly Slots</span>
                  </div>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 px-3.5 py-2 rounded-2xl shadow-xs">
                  <FolderKanban className="w-4 h-4 text-blue-600 shrink-0" />
                  <div>
                    <span className="text-[10px] font-black uppercase text-blue-900 block leading-tight">
                      {activeForm.formMode === "EVENT" ? "Campus Event Registration" : "Custom Standalone Intake"}
                    </span>
                    <span className="text-[9px] font-bold text-blue-700/80">Submissions stored in separate Form Vault</span>
                  </div>
                </div>
              )}

              <button 
                onClick={handleCreateNewForm} 
                className="text-xs font-black text-blue-700 bg-blue-50/90 hover:bg-blue-100/90 px-4 py-2.5 rounded-2xl border border-blue-200 shadow-xs transition-all cursor-pointer self-end mb-0.5"
              >
                + New Form
              </button>
            </div>

            <div className="flex items-center gap-1 bg-white/80 p-1.5 rounded-2xl border border-slate-200/80 shadow-inner overflow-x-auto">
               <button 
                 onClick={() => setBuilderView("INSTRUCTIONS")} 
                 className={`px-3.5 py-2 text-[11px] font-black uppercase rounded-xl transition-all cursor-pointer ${
                   builderView === "INSTRUCTIONS" ? "bg-[#0F2547] text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                 }`}
               >
                 Instructions
               </button>
               <button 
                 onClick={() => setBuilderView("FIELDS")} 
                 className={`px-3.5 py-2 text-[11px] font-black uppercase rounded-xl transition-all cursor-pointer ${
                   builderView === "FIELDS" ? "bg-[#0F2547] text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                 }`}
               >
                 Form Fields
               </button>
               <button 
                 onClick={() => setBuilderView("DECLARATION")} 
                 className={`px-3.5 py-2 text-[11px] font-black uppercase rounded-xl transition-all cursor-pointer ${
                   builderView === "DECLARATION" ? "bg-[#0F2547] text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                 }`}
               >
                 Declaration
               </button>
               <button 
                 onClick={() => setBuilderView("PREVIEW")} 
                 className={`px-3.5 py-2 text-[11px] font-black uppercase rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                   builderView === "PREVIEW" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                 }`}
               >
                 <Play className="w-3.5 h-3.5"/> Preview
               </button>
            </div>

            {isAdmin ? (
              <button 
                onClick={handlePublishForm} 
                disabled={loading === "publish"} 
                className="clay-btn-primary px-6 py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Send className="w-4 h-4"/> {loading === "publish" ? "Saving..." : "Publish Form"}
              </button>
            ) : (
              <button 
                onClick={handleSubmitForReview} 
                disabled={loading === "publish"} 
                className="bg-purple-600 hover:bg-purple-700 text-white px-6 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Send className="w-4 h-4"/> {loading === "publish" ? "Submitting..." : "Submit for Review"}
              </button>
            )}
          </div>

          {/* ========================================================= */}
          {/* VIEW A: FORM FIELDS (RESPONSIVE 3-COLUMN WORKSPACE)       */}
          {/* ========================================================= */}
          {builderView === "FIELDS" && (
            <div className="flex flex-col lg:flex-row items-start gap-6 w-full">
              {/* LEFT TOOLBAR */}
              <div className="w-full lg:w-72 xl:w-80 shrink-0 clay-card p-5 sm:p-6 rounded-3xl border-2 border-white/95 shadow-sm space-y-6 lg:sticky lg:top-24">
                <div>
                  <h4 className="text-[10px] font-black uppercase text-slate-400 mb-3 tracking-widest flex items-center gap-1.5">
                    <LayoutPanelLeft className="w-4 h-4 text-blue-600"/> Form Settings
                  </h4>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Form Title</label>
                      <input 
                        type="text" 
                        value={activeForm.title} 
                        onChange={e => updateActiveForm({title: e.target.value})} 
                        className="clay-input w-full text-xs font-bold px-3.5 py-2.5 rounded-xl" 
                        placeholder="Form Title" 
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Processing Mode</label>
                      {activeForm.isMaster ? (
                        <div className="clay-inset p-2.5 rounded-xl border border-amber-200/80 bg-amber-50/50 space-y-1">
                          <span className="text-xs font-black text-amber-800 flex items-center gap-1">
                            <PlugZap className="w-3.5 h-3.5 text-amber-600" /> Core Queue Pipeline
                          </span>
                          <p className="text-[9px] text-amber-700/80 font-medium">
                            Locked to Weekly Bulletin Candidate Workflow. Unplug in Live Intake Control to reassign.
                          </p>
                        </div>
                      ) : (
                        <select 
                          value={activeForm.formMode} 
                          onChange={e => updateActiveForm({formMode: e.target.value})} 
                          className="clay-input w-full text-xs font-bold px-3.5 py-2.5 rounded-xl cursor-pointer"
                        >
                          <option value="EVENT">Event Mode (Workshop / Session Registration)</option>
                          <option value="NORMAL">Normal Mode (General Form Submission)</option>
                        </select>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-[10px] font-black uppercase text-slate-400 mb-3 tracking-widest flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-emerald-600"/> Add Elements
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    <button 
                      onClick={() => addField("TEXT")} 
                      className="flex flex-col items-center justify-center p-3 bg-white hover:bg-blue-50 border border-slate-200/80 rounded-2xl text-slate-700 hover:text-blue-700 hover:border-blue-200 transition-all shadow-xs gap-1.5 cursor-pointer"
                    >
                      <Type className="w-5 h-5 text-blue-600"/> 
                      <span className="text-[10px] font-extrabold">Text</span>
                    </button>
                    <button 
                      onClick={() => addField("NUMBER")} 
                      className="flex flex-col items-center justify-center p-3 bg-white hover:bg-orange-50 border border-slate-200/80 rounded-2xl text-slate-700 hover:text-orange-700 hover:border-orange-200 transition-all shadow-xs gap-1.5 cursor-pointer"
                    >
                      <Hash className="w-5 h-5 text-orange-600"/> 
                      <span className="text-[10px] font-extrabold">Number</span>
                    </button>
                    <button 
                      onClick={() => addField("DROPDOWN")} 
                      className="flex flex-col items-center justify-center p-3 bg-white hover:bg-purple-50 border border-slate-200/80 rounded-2xl text-slate-700 hover:text-purple-700 hover:border-purple-200 transition-all shadow-xs gap-1.5 cursor-pointer"
                    >
                      <List className="w-5 h-5 text-purple-600"/> 
                      <span className="text-[10px] font-extrabold">Select</span>
                    </button>
                    <button 
                      onClick={() => addField("CHECKBOX")} 
                      className="flex flex-col items-center justify-center p-3 bg-white hover:bg-amber-50 border border-slate-200/80 rounded-2xl text-slate-700 hover:text-amber-700 hover:border-amber-200 transition-all shadow-xs gap-1.5 cursor-pointer"
                    >
                      <CheckSquare className="w-5 h-5 text-amber-600"/> 
                      <span className="text-[10px] font-extrabold">Choice</span>
                    </button>
                    <button 
                      onClick={() => addField("FILE_UPLOAD")} 
                      className="col-span-2 flex flex-row items-center justify-center p-3 bg-white hover:bg-emerald-50 border border-slate-200/80 rounded-2xl text-slate-700 hover:text-emerald-700 hover:border-emerald-200 transition-all shadow-xs gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-emerald-600"/> 
                      <span className="text-[11px] font-extrabold">File Upload</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* CENTER CANVAS */}
              <div className="flex-1 min-w-0 space-y-4 w-full">
                <div className="clay-card p-5 sm:p-6 rounded-3xl border-2 border-white/95 shadow-sm text-center">
                  <span className="text-[10px] font-black uppercase text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-200 tracking-wider">
                    Form Canvas
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black text-[#0F2547] mt-2">{activeForm.title}</h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">{activeForm.description || "Click any question below to edit its properties on the right."}</p>
                </div>

                {activeForm.questions?.map((field: any) => (
                  <div 
                    key={field.id} 
                    onClick={() => setActiveFieldId(field.id)} 
                    className={`clay-card p-5 sm:p-6 rounded-3xl border-2 transition-all cursor-pointer group shadow-sm ${
                      activeFieldId === field.id 
                        ? 'border-blue-500 shadow-lg ring-4 ring-blue-500/10 scale-[1.01]' 
                        : 'border-white/95 hover:border-blue-200 hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <GripVertical className="w-5 h-5 text-slate-300 opacity-60 group-hover:opacity-100 transition-opacity shrink-0" />
                      <div className="flex-1 min-w-0">
                        <label className="block text-xs sm:text-sm font-extrabold text-[#0F2547] mb-1.5">
                          {field.fieldLabel || "Untitled Question"} {field.isRequired && <span className="text-red-500">*</span>}
                        </label>
                        {field.fieldType === "TEXT" && (
                          <div className="w-full clay-inset rounded-xl p-3 text-xs text-slate-400 font-medium">
                            {field.placeholder || "Short text response"}
                          </div>
                        )}
                        {field.fieldType === "NUMBER" && (
                          <div className="w-full clay-inset rounded-xl p-3 text-xs text-slate-400 font-medium">
                            {field.placeholder || "Numeric value"}
                          </div>
                        )}
                        {field.fieldType === "DROPDOWN" && (
                          <div className="w-full clay-inset rounded-xl p-3 text-xs text-slate-400 font-medium flex justify-between items-center">
                            <span>Select an option...</span> 
                            <ChevronDown className="w-4 h-4"/>
                          </div>
                        )}
                        {field.fieldType === "CHECKBOX" && (
                          <div className="space-y-2 mt-2">
                            {field.options.map((opt: string, i: number) => (
                              <div key={i} className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-600">
                                <div className={`w-4 h-4 rounded border-2 border-slate-300 ${field.isMultiSelect ? 'rounded-md' : 'rounded-full'}`}></div> 
                                <span>{opt}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {field.fieldType === "FILE_UPLOAD" && (
                          <div className="w-full clay-inset rounded-xl p-3.5 flex flex-col gap-1.5">
                            <span className="text-xs font-bold text-slate-500">📎 Upload file attachment</span>
                            <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">
                              {(field.options || []).join(', ')} • MAX {field.maxLength || 5}MB
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {(!activeForm.questions || activeForm.questions.length === 0) && (
                  <div className="text-center py-16 clay-card rounded-3xl border-2 border-dashed border-slate-300 text-slate-400 space-y-2">
                    <MousePointerSquareDashed className="w-10 h-10 mx-auto opacity-50"/>
                    <p className="font-extrabold text-sm text-[#0F2547]">Form is currently empty</p>
                    <p className="text-xs text-slate-500">Click elements in the left toolbox to add questions to this form.</p>
                  </div>
                )}
              </div>

              {/* RIGHT SIDEBAR */}
              <div className="w-full lg:w-80 xl:w-96 shrink-0 clay-card p-5 sm:p-6 rounded-3xl border-2 border-white/95 shadow-sm space-y-5 lg:sticky lg:top-24">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                    <Settings className="w-4 h-4 text-blue-600"/> Properties Panel
                  </h3>
                  {activeField && (
                    <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                      Active
                    </span>
                  )}
                </div>
                
                {activeField ? (() => {
                  const fieldIndex = activeForm.questions.findIndex((f:any) => f.id === activeFieldId);
                  return (
                    <div className="space-y-5 animate-in slide-in-from-right-4">
                      {/* FIELD ACTIONS */}
                      <div className="flex items-center gap-2 clay-inset p-2 rounded-2xl border border-slate-200/80">
                        <select 
                          value={activeField.fieldType} 
                          onChange={(e) => {
                            const newType = e.target.value;
                            let options = activeField.options;
                            let maxLength = activeField.maxLength;
                            if (newType === 'FILE_UPLOAD') { options = ['.pdf', '.jpg', '.png']; maxLength = 5; }
                            updateActiveForm({ questions: activeForm.questions.map((f:any) => f.id === activeFieldId ? { ...f, fieldType: newType, options, maxLength } : f) });
                          }} 
                          className="flex-1 bg-white border border-slate-200 text-xs font-extrabold text-slate-700 py-2 px-2.5 rounded-xl cursor-pointer outline-none shadow-xs"
                        >
                          <option value="TEXT">Text Field</option>
                          <option value="NUMBER">Number Field</option>
                          <option value="DROPDOWN">Dropdown Select</option>
                          <option value="CHECKBOX">Choice Checkbox</option>
                          <option value="FILE_UPLOAD">File Upload Config</option>
                        </select>
                        <div className="flex items-center gap-1">
                          <button onClick={() => moveField(fieldIndex, "up")} disabled={fieldIndex === 0} className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-30 disabled:hover:text-slate-600 shadow-xs transition-colors cursor-pointer" title="Move Up"><ArrowUp className="w-3.5 h-3.5"/></button>
                          <button onClick={() => moveField(fieldIndex, "down")} disabled={fieldIndex === activeForm.questions.length - 1} className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-30 disabled:hover:text-slate-600 shadow-xs transition-colors cursor-pointer" title="Move Down"><ArrowDown className="w-3.5 h-3.5"/></button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Question Label</label>
                        <input type="text" value={activeField.fieldLabel} onChange={e => updateField(activeField.id, "fieldLabel", e.target.value)} className="clay-input w-full p-2.5 text-xs sm:text-sm font-bold shadow-xs focus:border-blue-500 outline-none rounded-xl" />
                      </div>

                      {(activeField.fieldType === "TEXT" || activeField.fieldType === "NUMBER") && (
                        <>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">Placeholder Hint</label>
                            <input type="text" value={activeField.placeholder || ""} onChange={e => updateField(activeField.id, "placeholder", e.target.value)} className="clay-input w-full p-2.5 text-xs shadow-xs focus:border-blue-500 outline-none rounded-xl" placeholder="e.g. Enter value..." />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">{activeField.fieldType === "NUMBER" ? "Maximum Value Limit (Number)" : "Max Character Length"}</label>
                            <input type="number" value={activeField.maxLength || ""} onChange={e => updateField(activeField.id, "maxLength", e.target.value ? Number(e.target.value) : null)} className="clay-input w-full p-2.5 text-xs shadow-xs focus:border-blue-500 outline-none rounded-xl" placeholder="Leave empty for unlimited" />
                          </div>
                        </>
                      )}

                      {(activeField.fieldType === "DROPDOWN" || activeField.fieldType === "CHECKBOX") && (
                        <div className="space-y-3 p-4 bg-slate-50/80 border border-slate-200/80 rounded-2xl">
                          <div className="flex justify-between items-center mb-1">
                            <label className="text-xs font-bold text-slate-700">List Options</label>
                            <button onClick={() => updateField(activeField.id, "options", [...activeField.options, `Option ${activeField.options.length + 1}`])} className="text-[10px] font-black text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 hover:bg-blue-100 cursor-pointer">+ Add</button>
                          </div>
                          {activeField.options.map((opt:string, idx:number) => (
                            <div key={idx} className="flex items-center gap-2">
                              <input type="text" value={opt} onChange={e => {
                                const newOpts = [...activeField.options]; newOpts[idx] = e.target.value;
                                updateField(activeField.id, "options", newOpts);
                              }} className="flex-1 bg-white border border-slate-200 rounded-xl py-1.5 px-2.5 text-xs outline-none focus:border-blue-400 font-medium" />
                              <button onClick={() => updateField(activeField.id, "options", activeField.options.filter((_:any, i:number) => i !== idx))} disabled={activeField.options.length === 1} className="text-red-400 hover:text-red-600 disabled:opacity-30 p-1 cursor-pointer"><Trash2 className="w-4 h-4"/></button>
                            </div>
                          ))}
                          {activeField.fieldType === "CHECKBOX" && (
                            <label className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-200 cursor-pointer">
                              <input type="checkbox" checked={activeField.isMultiSelect} onChange={e => updateField(activeField.id, "isMultiSelect", e.target.checked)} className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4" />
                              <span className="text-xs font-bold text-slate-700">Allow Multiple Selection</span>
                            </label>
                          )}
                        </div>
                      )}

                      {activeField.fieldType === "FILE_UPLOAD" && (
                        <div className="space-y-4 p-4 bg-emerald-50/40 border border-emerald-200 rounded-2xl shadow-xs">
                           <div className="flex items-start gap-2 bg-white p-2.5 rounded-xl border border-emerald-200">
                             <ShieldAlert className="w-5 h-5 text-emerald-600 shrink-0" />
                             <p className="text-[9px] font-extrabold text-emerald-800 leading-tight">Files will be embedded securely as encrypted base64 binary chunks in DB payload to prevent CDN costs.</p>
                           </div>
                           <div>
                             <label className="block text-xs font-bold text-slate-700 mb-2">Allowed Formats</label>
                             <div className="flex flex-wrap gap-2">
                               {['.pdf', '.jpg', '.png', '.docx'].map(ext => (
                                 <label key={ext} className="flex items-center gap-1.5 cursor-pointer bg-white px-2 py-1.5 border border-slate-200 rounded-lg shadow-xs">
                                   <input type="checkbox" checked={activeField.options.includes(ext)} onChange={e => {
                                      const newOpts = e.target.checked ? [...activeField.options, ext] : activeField.options.filter((o:any) => o !== ext);
                                      updateField(activeField.id, "options", newOpts);
                                   }} className="rounded text-blue-600 focus:ring-blue-500 w-3 h-3" />
                                   <span className="text-[10px] font-black uppercase text-slate-600">{ext}</span>
                                 </label>
                               ))}
                             </div>
                           </div>
                           <div className="flex gap-3">
                             <div className="flex-1">
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">Max Size (MB)</label>
                                <input type="number" value={activeField.maxLength || 5} onChange={e => updateField(activeField.id, "maxLength", Number(e.target.value))} className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs shadow-xs outline-none font-bold" min="1" max="50" />
                             </div>
                             <div className="flex-1">
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">Upload Limit</label>
                                <input type="number" value={activeField.placeholder || 1} onChange={e => updateField(activeField.id, "placeholder", e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs shadow-xs outline-none font-bold text-slate-500" placeholder="1" min="1" max="5" />
                             </div>
                           </div>
                        </div>
                      )}

                      <div className="space-y-3 pt-4 border-t border-slate-200">
                        <label className="flex items-center gap-2 cursor-pointer bg-slate-50 p-3 rounded-xl border border-slate-200">
                          <input type="checkbox" checked={activeField.isRequired} onChange={e => updateField(activeField.id, "isRequired", e.target.checked)} className="rounded text-blue-600 w-4 h-4" />
                          <span className="text-xs font-bold text-slate-700">Required Field</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer bg-amber-50 p-3 rounded-xl border border-amber-200">
                          <input type="checkbox" checked={activeField.isHighlighted} onChange={e => updateField(activeField.id, "isHighlighted", e.target.checked)} className="rounded text-amber-600 w-4 h-4" />
                          <span className="text-xs font-bold text-amber-800">Pin to Vault Data Table (Max 4)</span>
                        </label>
                      </div>

                      <button onClick={() => removeField(activeField.id)} className="w-full flex items-center justify-center gap-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 py-3 rounded-2xl transition-colors mt-6 shadow-xs cursor-pointer">
                        <Trash2 className="w-4 h-4" /> Delete Field
                      </button>
                    </div>
                  );
                })() : (
                  <div className="text-center py-12 text-slate-400">
                    <Settings className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="text-xs font-extrabold text-[#0F2547]">No field selected</p>
                    <p className="text-[11px] text-slate-400 mt-1">Select a field on the canvas to edit its properties.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW B: INSTRUCTIONS (THEME & VISUAL BLOCK EDITOR)        */}
          {/* ========================================================= */}
          {builderView === "INSTRUCTIONS" && (
            <div className="space-y-6 w-full">
              {/* Theme Selector Bar */}
              <div className="clay-card p-4 sm:p-5 rounded-3xl border-2 border-white/95 shadow-sm flex flex-wrap gap-4 items-center justify-between">
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer bg-white px-3.5 py-2 rounded-2xl border border-slate-200/80 shadow-xs hover:bg-slate-50 transition-colors">
                    <input 
                      type="checkbox" 
                      checked={getInstructionData().isEnabled} 
                      onChange={(e) => updateInstructionData(undefined, undefined, e.target.checked)} 
                      className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer" 
                    />
                    <span className="text-xs font-black uppercase tracking-widest text-[#0F2547]">Enable Instructions Step</span>
                  </label>
                  <div className="h-6 w-px bg-slate-200 hidden sm:block"></div>
                  <div className="flex items-center gap-2 hidden sm:flex">
                    <Palette className="w-4 h-4 text-blue-500" />
                    <span className="text-xs font-black uppercase tracking-widest text-slate-500">Template</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => updateInstructionData("classic")} className={`px-4 py-2 text-xs font-bold rounded-xl border-2 transition-all cursor-pointer ${currentTheme === "classic" ? "border-blue-500 bg-blue-50 text-blue-700 shadow-xs" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                    Classic Base
                  </button>
                  <button onClick={() => updateInstructionData("cyber")} className={`px-4 py-2 text-xs font-bold rounded-xl border-2 transition-all cursor-pointer ${currentTheme === "cyber" ? "border-emerald-500 bg-slate-900 text-emerald-400 shadow-xs" : "border-slate-200 bg-slate-800 text-slate-300 hover:bg-slate-700"}`}>
                    Cyber Noir
                  </button>
                  <button onClick={() => updateInstructionData("clay")} className={`px-4 py-2 text-xs font-bold rounded-xl border-2 transition-all cursor-pointer ${currentTheme === "clay" ? "border-blue-300 bg-[#eef2f6] shadow-inner text-blue-800" : "border-white bg-[#eef2f6] text-slate-600 shadow-sm"}`}>
                    Soft Clay ✨
                  </button>
                </div>
              </div>

              {/* Grid: Editor + Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full">
                {/* Left: Visual Block Editor */}
                <div className="clay-card p-6 sm:p-7 rounded-3xl border-2 border-white/95 shadow-sm space-y-5">
                   <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                     <div>
                       <h3 className="text-lg font-black text-[#0F2547]">Instruction Builder</h3>
                       <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Build your page block by block</p>
                     </div>
                   </div>
                   
                   <div className="space-y-4">
                     {currentBlocks.map((block: any) => (
                       <div key={block.id} className="relative group">
                         {block.type === 'h3' && (
                           <div className="flex items-center gap-2">
                             <Heading className="w-4 h-4 text-blue-500 shrink-0"/>
                             <input type="text" value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Section Heading..." className="w-full text-base sm:text-lg font-extrabold text-slate-800 bg-white border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"/>
                           </div>
                         )}
                         {block.type === 'p' && (
                           <div className="flex items-start gap-2">
                             <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-3"/>
                             <textarea value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Regular paragraph text... (Use <b>text</b> for bold)" rows={3} className="w-full text-xs sm:text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs custom-scrollbar"/>
                           </div>
                         )}
                         {block.type === 'bullet' && (
                           <div className="flex items-center gap-2">
                             <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0 ml-2"></span>
                             <input type="text" value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Bullet point item..." className="w-full text-xs sm:text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"/>
                           </div>
                         )}
                         {block.type === 'number' && (
                           <div className="flex items-center gap-2">
                             <span className="text-[10px] font-black text-blue-600 bg-blue-100 w-6 h-6 flex items-center justify-center rounded-md shrink-0">#</span>
                             <input type="text" value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Numbered list item..." className="w-full text-xs sm:text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"/>
                           </div>
                         )}
                         {block.type === 'alert' && (
                           <div className="flex items-start gap-2">
                             <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-3"/>
                             <textarea value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Highlight alert box text..." rows={2} className="w-full text-xs sm:text-sm font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-amber-500 custom-scrollbar"/>
                           </div>
                         )}
                         
                         <button onClick={() => removeInstructionBlock(block.id)} className="absolute top-2 -right-3 p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all cursor-pointer"><Trash2 className="w-4 h-4"/></button>
                       </div>
                     ))}
                     
                     <div className="pt-6 mt-4 border-t border-slate-200 border-dashed">
                       <p className="text-[10px] font-black uppercase text-slate-400 mb-3 text-center tracking-widest">Add New Block</p>
                       <div className="flex flex-wrap justify-center gap-2">
                         <button onClick={() => addInstructionBlock('h3')} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"><Heading className="w-3 h-3"/> Heading</button>
                         <button onClick={() => addInstructionBlock('p')} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"><Type className="w-3 h-3"/> Paragraph</button>
                         <button onClick={() => addInstructionBlock('bullet')} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"><List className="w-3 h-3"/> Bullet</button>
                         <button onClick={() => addInstructionBlock('number')} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"><ListOrdered className="w-3 h-3"/> Number</button>
                         <button onClick={() => addInstructionBlock('alert')} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-amber-700 text-[11px] font-bold rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"><AlertTriangle className="w-3 h-3"/> Alert Box</button>
                       </div>
                     </div>
                   </div>
                </div>
                
                {/* Right: Theme-Aware Live UI Preview */}
                <div className={`clay-card p-6 sm:p-7 rounded-3xl border-2 border-white/95 shadow-sm space-y-5 transition-colors duration-500
                  ${currentTheme === 'cyber' ? 'bg-slate-950 text-emerald-50' : currentTheme === 'clay' ? 'bg-[#eef2f6]' : 'bg-slate-50'}`}>
                   
                   <div className="flex justify-between items-center border-b border-slate-200/60 pb-3">
                     <h3 className={`text-xs font-black uppercase tracking-widest flex items-center gap-2 ${currentTheme === 'cyber' ? 'text-emerald-500' : 'text-slate-400'}`}><Eye className="w-4 h-4"/> Student View Preview</h3>
                     <span className={`px-2 py-0.5 text-[9px] font-black rounded-md border ${currentTheme === 'cyber' ? 'bg-slate-900 border-emerald-900 text-emerald-500' : 'bg-white border-slate-200 text-slate-400'}`}>LIVE SYNC</span>
                   </div>
                   
                   <div className={`p-6 sm:p-8 transition-all duration-500 space-y-6 relative overflow-hidden
                     ${currentTheme === 'classic' ? 'bg-white rounded-2xl border border-slate-200 shadow-xs' : ''}
                     ${currentTheme === 'cyber' ? 'bg-[#0a0f1a] rounded-none border border-emerald-900/50 shadow-[0_0_30px_rgba(16,185,129,0.05)] font-mono text-emerald-50' : ''}
                     ${currentTheme === 'clay' ? 'bg-[#eef2f6] rounded-3xl shadow-[8px_8px_16px_#d1d9e2,-8px_-8px_16px_#ffffff] border-[2px] border-white/80' : ''}
                   `}>
                      {currentBlocks.length === 0 ? (
                         <div className={`text-center py-10 text-sm font-bold ${currentTheme === 'cyber' ? 'text-emerald-800' : 'text-slate-400'}`}>Start adding blocks on the left.</div>
                      ) : (
                         <div className="relative z-10 space-y-6">
                           {currentBlocks.map((block: any, idx: number) => {
                             if (block.type === 'h3') return <h3 key={idx} className={`text-lg sm:text-xl font-extrabold pb-3 ${currentTheme === 'cyber' ? 'text-emerald-400 border-b border-emerald-900/50' : currentTheme === 'clay' ? 'text-blue-900 border-b-2 border-white' : 'text-[#0F2547] border-b border-slate-100'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "Heading...")}} />;
                             if (block.type === 'p') return <p key={idx} className={`text-xs sm:text-sm leading-relaxed ${currentTheme === 'cyber' ? 'text-emerald-200/80 font-medium' : currentTheme === 'clay' ? 'text-slate-500 font-bold' : 'text-slate-600 font-medium'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "Paragraph text...")}} />;
                             if (block.type === 'bullet') return (
                               <div key={idx} className="flex gap-2.5 items-start pl-1 mt-1">
                                 <div className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${currentTheme === 'cyber' ? 'bg-emerald-500' : currentTheme === 'clay' ? 'bg-blue-500' : 'bg-blue-500'}`}></div>
                                 <p className={`text-xs sm:text-sm leading-relaxed ${currentTheme === 'cyber' ? 'text-emerald-200/80 font-medium' : currentTheme === 'clay' ? 'text-slate-500 font-bold' : 'text-slate-700 font-medium'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "Bullet item...")}} />
                               </div>
                             );
                             if (block.type === 'number') {
                               const numIndex = currentBlocks.slice(0, idx).filter((b: any) => b.type === 'number').length + 1;
                               return (
                                 <div key={idx} className="flex gap-2.5 items-start mt-1">
                                   <div className={`w-6 h-6 flex items-center justify-center shrink-0 font-black text-xs
                                     ${currentTheme === 'classic' ? 'rounded-lg bg-blue-50 text-blue-700 border border-blue-100 shadow-xs' : ''}
                                     ${currentTheme === 'cyber' ? 'rounded bg-emerald-950/50 text-emerald-400 border border-emerald-800' : ''}
                                     ${currentTheme === 'clay' ? 'rounded-xl bg-[#eef2f6] text-blue-600 shadow-xs border border-white/50' : ''}
                                   `}>{numIndex}</div>
                                   <p className={`text-xs sm:text-sm leading-relaxed mt-0.5 ${currentTheme === 'cyber' ? 'text-emerald-200/80 font-medium' : currentTheme === 'clay' ? 'text-slate-500 font-bold' : 'text-slate-700 font-medium'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "Numbered item...")}} />
                                 </div>
                               );
                             }
                             if (block.type === 'alert') return (
                               <div key={idx} className={`p-4 flex gap-3 mt-3 
                                 ${currentTheme === 'classic' ? 'bg-amber-50 rounded-xl border border-amber-100' : ''}
                                 ${currentTheme === 'cyber' ? 'bg-red-950/20 border-l-2 border-red-500/50' : ''}
                                 ${currentTheme === 'clay' ? 'bg-[#eef2f6] shadow-inner rounded-2xl border border-white/40' : ''}
                               `}>
                                 <AlertTriangle className={`w-4 h-4 shrink-0 ${currentTheme === 'cyber' ? 'text-red-500' : currentTheme === 'clay' ? 'text-amber-600' : 'text-amber-500'}`}/>
                                 <p className={`text-[11px] sm:text-xs font-bold leading-relaxed ${currentTheme === 'cyber' ? 'text-red-300/80' : currentTheme === 'clay' ? 'text-amber-900' : 'text-amber-800'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "Alert message...")}} />
                               </div>
                             );
                             return null;
                         })}
                         </div>
                      )}
                   </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW C: DECLARATION CHECKPOINT                            */}
          {/* ========================================================= */}
          {builderView === "DECLARATION" && (
            <div className="clay-card max-w-4xl mx-auto p-6 sm:p-8 rounded-3xl border-2 border-white/95 shadow-sm space-y-6">
              <label className="flex items-center gap-3 cursor-pointer bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <input type="checkbox" checked={activeForm.hasDeclaration} onChange={(e) => updateActiveForm({hasDeclaration: e.target.checked})} className="w-5 h-5 text-amber-600 rounded border-slate-300 cursor-pointer" />
                <span className="text-sm font-extrabold text-[#0F2547]">Enable Official Declaration Checkpoint</span>
              </label>
              {activeForm.hasDeclaration && (
                <div className="space-y-2 animate-in fade-in">
                  <label className="text-xs font-black text-slate-500 uppercase tracking-widest">Declaration Statement</label>
                  <textarea value={activeForm.declarationText || ""} onChange={e => updateActiveForm({declarationText: e.target.value})} rows={5} className="clay-input w-full rounded-2xl p-4 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="I agree that the information provided..." />
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW D: PREVIEW MODE                                      */}
          {/* ========================================================= */}
          {builderView === "PREVIEW" && (
            <div className="max-w-5xl w-full mx-auto space-y-6 pb-20 animate-in fade-in zoom-in-95 mt-4">
              <div className="bg-[#0F2547] text-white text-center py-2 px-5 rounded-full text-[10px] font-black tracking-widest shadow-md mx-auto w-max uppercase">
                 Student Portal Preview
              </div>

              {currentBlocks.length > 0 && (
                <div className={`p-8 sm:p-10 transition-all duration-500 space-y-6 relative overflow-hidden
                   ${currentTheme === 'classic' ? 'clay-card rounded-3xl border-2 border-white/95 shadow-md' : ''}
                   ${currentTheme === 'cyber' ? 'bg-slate-900 rounded-none border-l-4 border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.1)] font-mono text-emerald-50' : ''}
                   ${currentTheme === 'clay' ? 'bg-[#eef2f6] rounded-3xl shadow-[10px_10px_20px_#d1d9e2,-10px_-10px_20px_#ffffff] border-2 border-white' : ''}
                 `}>
                    <div className="relative z-10 space-y-6">
                      <div className={`text-center mb-8 pb-8 ${currentTheme === 'cyber' ? 'border-b border-emerald-900/50' : 'border-b border-slate-200/80'}`}>
                        <div className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4 ${currentTheme === 'cyber' ? 'bg-emerald-900/30 text-emerald-500 border border-emerald-500/30' : 'bg-blue-50 text-blue-600 border border-blue-200'}`}><FileText className="w-8 h-8" /></div>
                        <h2 className={`text-2xl font-black ${currentTheme === 'cyber' ? 'text-emerald-400' : 'text-[#0F2547]'}`}>Official Program Guidelines</h2>
                      </div>
                      
                      {currentBlocks.map((block: any, idx: number) => {
                           if (block.type === 'h3') return <h3 key={idx} className={`text-xl sm:text-2xl font-extrabold pb-3 ${currentTheme === 'cyber' ? 'text-emerald-400 border-b border-emerald-900/50' : 'text-[#0F2547] border-b border-slate-100'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "")}} />;
                           if (block.type === 'p') return <p key={idx} className={`text-sm leading-relaxed ${currentTheme === 'cyber' ? 'text-emerald-100/70 font-medium' : 'text-slate-600 font-medium'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "")}} />;
                           if (block.type === 'bullet') return (
                             <div key={idx} className="flex gap-3 items-start pl-1 mt-1">
                               <div className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${currentTheme === 'cyber' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-blue-500'}`}></div>
                               <p className={`text-sm leading-relaxed ${currentTheme === 'cyber' ? 'text-emerald-100/70 font-medium' : 'text-slate-700 font-medium'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "")}} />
                             </div>
                           );
                           if (block.type === 'number') {
                             const numIndex = currentBlocks.slice(0, idx).filter((b: any) => b.type === 'number').length + 1;
                             return (
                               <div key={idx} className="flex gap-3 items-start mt-1">
                                 <div className={`w-6 h-6 flex items-center justify-center shrink-0 font-black text-xs mt-0.5
                                   ${currentTheme === 'classic' ? 'rounded-md bg-blue-50 text-blue-700 border border-blue-100 shadow-sm' : ''}
                                   ${currentTheme === 'cyber' ? 'rounded bg-emerald-900/50 text-emerald-400 border border-emerald-500/30' : ''}
                                   ${currentTheme === 'clay' ? 'rounded-xl bg-[#eef2f6] text-blue-600 shadow-sm border border-white' : ''}
                                 `}>{numIndex}</div>
                                 <p className={`text-sm leading-relaxed mt-0.5 ${currentTheme === 'cyber' ? 'text-emerald-100/70 font-medium' : 'text-slate-700 font-medium'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "")}} />
                               </div>
                             );
                           }
                           if (block.type === 'alert') return (
                             <div key={idx} className={`p-4 flex gap-3 mt-2 
                               ${currentTheme === 'classic' ? 'bg-amber-50 rounded-xl border border-amber-100' : ''}
                               ${currentTheme === 'cyber' ? 'bg-red-950/30 rounded-none border-l-4 border-red-500' : ''}
                               ${currentTheme === 'clay' ? 'bg-[#eef2f6] shadow-inner rounded-2xl border border-white/40' : ''}
                             `}>
                               <AlertTriangle className={`w-5 h-5 shrink-0 ${currentTheme === 'cyber' ? 'text-red-500' : 'text-amber-500'}`}/>
                               <p className={`text-[11px] sm:text-xs font-bold leading-relaxed ${currentTheme === 'cyber' ? 'text-red-200' : 'text-amber-800'}`} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(block.content || "")}} />
                             </div>
                           );
                           return null;
                       })}
                       <div className="mt-8 pt-6 flex justify-end border-t border-slate-200/80">
                         <button className="clay-btn-primary px-8 py-3.5 text-xs font-black uppercase tracking-wider opacity-60 cursor-not-allowed">Acknowledge & Proceed</button>
                       </div>
                    </div>
                </div>
              )}

              <div className="clay-card p-6 sm:p-10 rounded-3xl border-2 border-white/95 shadow-sm space-y-6">
                <div className="border-b border-slate-200 pb-5 mb-6">
                  <h2 className="text-2xl font-black text-[#0F2547]">{activeForm.title}</h2>
                  <p className="text-xs text-slate-500 mt-1 font-medium">{activeForm.description}</p>
                </div>

                <div className="space-y-6">
                  {activeForm.questions?.map((field: any, idx: number) => (
                    <div key={idx} className="space-y-2">
                      <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                        {field.fieldLabel} {field.isRequired && <span className="text-red-500">*</span>}
                      </label>
                      {field.fieldType === "TEXT" && <input type="text" disabled className="w-full clay-inset rounded-xl px-4 py-3 text-xs sm:text-sm font-bold opacity-70" placeholder={field.placeholder || "Type your answer..."} />}
                      {field.fieldType === "NUMBER" && <input type="number" disabled className="w-full clay-inset rounded-xl px-4 py-3 text-xs sm:text-sm font-bold opacity-70" placeholder={field.placeholder || `Max Length: ${field.maxLength || 'Unlimited'}`} />}
                      {field.fieldType === "DROPDOWN" && <div className="w-full clay-inset rounded-xl px-4 py-3 text-xs sm:text-sm font-bold opacity-70 flex justify-between items-center"><span>Select an option...</span> <ChevronDown className="w-4 h-4"/></div>}
                      {field.fieldType === "CHECKBOX" && (
                        <div className="space-y-2.5 p-4 rounded-xl clay-inset">
                          {field.options?.map((opt: string, i: number) => (
                            <label key={i} className="flex items-center gap-2.5 opacity-70 cursor-not-allowed"><div className={`w-4 h-4 border border-slate-300 bg-white ${field.isMultiSelect ? 'rounded' : 'rounded-full'}`}></div><span className="text-xs font-bold text-slate-700">{opt}</span></label>
                          ))}
                        </div>
                      )}
                      {field.fieldType === "FILE_UPLOAD" && (
                        <div className="w-full clay-inset rounded-xl p-3 flex flex-col gap-1.5 opacity-80">
                          <span className="text-xs font-bold text-slate-500">📎 Upload file attachment</span>
                          <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">
                            {(field.options || []).join(', ')} • MAX {field.maxLength || 5}MB
                          </span>
                        </div>
                      )}
                    </div>
                  ))}

                  {activeForm.hasDeclaration && (
                    <div className="mt-8 p-5 rounded-2xl bg-amber-50/70 border border-amber-200">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        <label className="flex items-start gap-2.5 opacity-80">
                          <input type="checkbox" disabled className="mt-1 w-4 h-4 text-amber-600 rounded border-amber-300" />
                          <span className="text-xs font-medium text-slate-700 leading-relaxed"><strong className="text-amber-800 font-extrabold block mb-0.5">Official Declaration:</strong>{activeForm.declarationText}</span>
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-200">
                    <button disabled className="clay-btn-primary w-full py-4 text-xs font-black uppercase tracking-wider opacity-50 cursor-not-allowed">Submit Secure Application</button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= PUBLISHED MODULE (🟢 HIGH-DENSITY REDESIGN WITH ACTIONS) ================= */}
      {settingsSubTab === "PUBLISHED" && (
        <div className="space-y-5 animate-in fade-in">
          {/* Top Bar for Published Module */}
          <div className="clay-card p-4 sm:p-5 rounded-3xl border-2 border-white/95 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <h2 className="text-base sm:text-lg font-black text-[#0F2547]">Live Intake &amp; Workflow Directory</h2>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Toggle public student access, control executive vault clearance, and plug custom forms into the core candidate pipeline.
              </p>
            </div>
            <button
              onClick={handleCreateNewForm}
              className="clay-btn-primary px-4 py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md shrink-0 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create New Form</span>
            </button>
          </div>

          {/* High-Density Responsive Card Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
            {forms.map((form) => (
              <div 
                key={form.id} 
                className={`clay-card p-5 sm:p-6 rounded-[28px] border-2 border-white/95 shadow-sm hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden group ${
                  form.isMaster ? "ring-2 ring-amber-400/50 bg-gradient-to-br from-amber-50/25 via-white to-amber-50/10" : ""
                }`}
              >
                <div>
                  {/* Top Status Badges Row */}
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {form.isMaster ? (
                        <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1 shadow-xs">
                          <PlugZap className="w-3 h-3 text-amber-600 animate-pulse" /> Core Queue
                        </span>
                      ) : form.formMode === "EVENT" ? (
                        <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                          📅 Event Form
                        </span>
                      ) : (
                        <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                          📄 Standard
                        </span>
                      )}

                      {form.isActive ? (
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> LIVE
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                          HIDDEN
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] font-bold text-slate-500 bg-white/90 border border-slate-200 px-2.5 py-0.5 rounded-full shadow-xs">
                      📊 {form._count?.responses ?? 0} Submissions
                    </span>
                  </div>

                  {/* Form Title & Description */}
                  <h3 className="text-base font-black text-[#0F2547] leading-snug mt-2 truncate" title={form.title}>
                    {form.title}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium line-clamp-2 mt-1 min-h-[32px]">
                    {form.description || "No description provided for this intake."}
                  </p>

                  {/* Dual Tactile Control Switches */}
                  <div className="clay-inset p-3.5 rounded-2xl border border-slate-200/70 space-y-2.5 mt-3.5">
                    {/* Switch 1: Portal Visibility */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-blue-600" />
                        <span>Portal Intake</span>
                      </span>
                      {isAdmin ? (
                        <button
                          onClick={() => toggleFormActiveStatus(form.id, form.isActive)}
                          disabled={loading.startsWith("toggle")}
                          className={`text-[10px] font-black px-3 py-1 rounded-full transition-all cursor-pointer shadow-xs border ${
                            form.isActive 
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-red-50 hover:text-red-700 hover:border-red-300" 
                              : "bg-slate-200/90 text-slate-600 border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300"
                          }`}
                          title={form.isActive ? "Click to Disable Portal Intake" : "Click to Enable Portal Intake"}
                        >
                          {form.isActive ? "LIVE (CLICK TO OFF)" : "OFF (CLICK TO LIVE)"}
                        </button>
                      ) : (
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${form.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                          {form.isActive ? "LIVE" : "OFF"}
                        </span>
                      )}
                    </div>

                    {/* Switch 2: Exec Vault Access */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                        <span>Executive Vault</span>
                      </span>
                      {isAdmin ? (
                        <button
                          onClick={() => toggleExecVaultAccess(form.id, form.execVaultAccess)}
                          disabled={loading.startsWith("toggle")}
                          className={`text-[10px] font-black px-3 py-1 rounded-full transition-all cursor-pointer shadow-xs border ${
                            form.execVaultAccess 
                              ? "bg-purple-100 text-purple-800 border-purple-300 hover:bg-slate-200 hover:text-slate-600 hover:border-slate-300" 
                              : "bg-slate-200/90 text-slate-600 border-slate-300 hover:bg-purple-50 hover:text-purple-700 hover:border-purple-300"
                          }`}
                          title={form.execVaultAccess ? "Click to Revoke Exec Access" : "Click to Grant Exec Access"}
                        >
                          {form.execVaultAccess ? "UNLOCKED" : "LOCKED"}
                        </button>
                      ) : (
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${form.execVaultAccess ? "bg-purple-100 text-purple-800" : "bg-slate-200 text-slate-600"}`}>
                          {form.execVaultAccess ? "UNLOCKED" : "LOCKED"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Action Row */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  {/* Left Actions: Edit & Preview */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleJumpToBuilder(form.id)}
                      className="clay-btn px-3 py-1.5 text-xs font-bold text-slate-700 hover:text-blue-600 flex items-center gap-1 shadow-xs"
                      title="Edit form fields in Builder"
                    >
                      <PenTool className="w-3 h-3 text-blue-600" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleQuickPreview(form.id)}
                      className="clay-btn px-3 py-1.5 text-xs font-bold text-slate-700 hover:text-emerald-600 flex items-center gap-1 shadow-xs"
                      title="Preview student application view"
                    >
                      <Play className="w-3 h-3 text-emerald-600" />
                      <span>Preview</span>
                    </button>
                  </div>

                  {/* Right Actions: Plug & Delete */}
                  <div className="flex items-center gap-1.5">
                    {form.isMaster ? (
                      isAdmin && (
                        <button
                          onClick={() => handleUnplugForm(form.id)}
                          disabled={loading.startsWith("plug")}
                          className="clay-btn px-3 py-1.5 text-[10px] font-black uppercase text-amber-800 bg-amber-100/90 border border-amber-300 rounded-xl flex items-center gap-1 shadow-xs hover:bg-red-50 hover:text-red-700 hover:border-red-300 transition-colors"
                          title="Disconnect from Core Pipeline"
                        >
                          <PlugZap className="w-3.5 h-3.5 animate-pulse text-amber-700" />
                          <span>{loading === "plug_" + form.id ? "..." : "Unplug"}</span>
                        </button>
                      )
                    ) : (
                      isAdmin && (
                        <button
                          onClick={() => handlePlugForm(form.id)}
                          disabled={loading.startsWith("plug")}
                          className="clay-btn px-3 py-1.5 text-[10px] font-bold text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded-xl flex items-center gap-1 shadow-xs"
                          title="Plug this form as the Core Pipeline Form"
                        >
                          <Plug className="w-3.5 h-3.5 text-blue-600" />
                          <span>{loading === "plug_" + form.id ? "..." : "Plug"}</span>
                        </button>
                      )
                    )}

                    {/* Delete Button (Allowed only for non-master forms and admins) */}
                    {isAdmin && !form.isMaster && (
                      <button
                        onClick={() => handleDeleteForm(form.id, form.title)}
                        disabled={loading.startsWith("delete")}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors border border-transparent hover:border-red-200 cursor-pointer"
                        title={`Delete "${form.title}"`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {forms.length === 0 && (
            <div className="text-center py-16 clay-card rounded-3xl border-2 border-dashed border-slate-300 text-slate-400 space-y-3">
              <FolderKanban className="w-12 h-12 mx-auto opacity-40 text-blue-500" />
              <h3 className="font-extrabold text-base text-[#0F2547]">No published intake forms found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">Create and publish your first club registration or workshop application.</p>
              <button onClick={handleCreateNewForm} className="clay-btn-primary px-5 py-2 text-xs font-bold inline-flex items-center gap-2">
                <PlusCircle className="w-4 h-4" /> Create Form
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================= DATA VAULT ================= */}
      {settingsSubTab === "RESPONSES" && (
        <div className="clay-card p-5 sm:p-7 md:p-8 rounded-3xl border-2 border-white/95 shadow-sm animate-in fade-in space-y-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-200 pb-4 gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">Select Vault Dataset</span>
                <select 
                  value={vaultFormId} 
                  onChange={e => {
                    setVaultFormId(e.target.value);
                    setSelectedResponseIndex(null);
                  }} 
                  className="clay-inset text-[#0F2547] text-xs sm:text-sm font-black px-4 py-2.5 rounded-2xl outline-none cursor-pointer border border-slate-200/80 shadow-inner min-w-[240px]"
                >
                  <optgroup label="👑 CORE PROGRAM PIPELINE (Weekly Bulletin)">
                    {allowedVaultForms.filter(f => f.isMaster).map(form => (
                      <option key={form.id} value={form.id}>
                        ⭐ {form.title} ({studentResponses.filter(r => r.formId === form.id).length} Records)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="📅 CAMPUS EVENTS &amp; CUSTOM INTAKES">
                    {allowedVaultForms.filter(f => !f.isMaster).map(form => (
                      <option key={form.id} value={form.id}>
                        📄 {form.title} ({studentResponses.filter(r => r.formId === form.id).length} Records)
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Vault Scope Indicator */}
              {vaultFormConfig?.isMaster ? (
                <div className="hidden sm:flex items-center gap-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 px-3.5 py-2 rounded-2xl shadow-xs">
                  <PlugZap className="w-4 h-4 text-amber-600 animate-pulse shrink-0" />
                  <div>
                    <span className="text-[10px] font-black uppercase text-amber-900 block leading-tight">Presenter Candidate Workflow</span>
                    <span className="text-[9px] font-bold text-amber-700/80">Records synced with Candidate Pipeline &amp; Weekly Slots</span>
                  </div>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 px-3.5 py-2 rounded-2xl shadow-xs">
                  <FolderKanban className="w-4 h-4 text-blue-600 shrink-0" />
                  <div>
                    <span className="text-[10px] font-black uppercase text-blue-900 block leading-tight">Event Submissions Vault</span>
                    <span className="text-[9px] font-bold text-blue-700/80">Independent registrations for {vaultFormConfig?.title}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 self-end">
              <span className="text-[11px] font-bold text-slate-500 bg-white/80 border border-slate-200 px-3 py-2 rounded-2xl">
                Showing {totalFilteredCount} record(s)
              </span>
              <button onClick={handleExportCSV} className="clay-btn-primary px-4 py-2.5 text-xs font-bold flex items-center gap-2 transition-transform hover:scale-105 active:scale-95 shadow-md">
                <Download className="w-4 h-4" /> 
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/95 shadow-xs">
            <table className="w-full text-left border-collapse min-w-[650px]">
              <thead className="bg-slate-100 text-[10px] uppercase font-black text-slate-500">
                <tr>
                  <th className="p-3">Applicant Name</th>
                  {pinnedFields.map((pf: any) => <th key={pf.id} className="p-3 text-amber-700 whitespace-nowrap">📌 {pf.fieldLabel}</th>)}
                  <th className="p-3 whitespace-nowrap">Applied On</th>
                  {isAdmin && <th className="p-3 text-right whitespace-nowrap">Admin Actions</th>}
                </tr>
              </thead>
              <tbody className="text-xs text-slate-700 font-medium">
                {currentFilteredResponses.length > 0 ? currentFilteredResponses.map((res, index) => {
                  let parsedData: any = {}; try { parsedData = JSON.parse(res.dynamicData || "{}"); } catch (e) {}
                  return (
                    <tr key={res.id} onDoubleClick={() => setSelectedResponseIndex(index)} className="border-b border-slate-100 hover:bg-blue-50/50 cursor-pointer transition-colors group">
                      <td className="p-3" onClick={() => setSelectedResponseIndex(index)}>
                        <div className="flex items-center gap-2">
                          <Eye className="w-3.5 h-3.5 text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          <div>
                            <p className="font-extrabold text-[#0F2547] group-hover:text-blue-700 transition-colors">{res.name}</p>
                            <p className="text-[10px] text-slate-500">{res.email}</p>
                          </div>
                        </div>
                      </td>
                      {pinnedFields.map((pf: any) => (
                        <td key={pf.id} className="p-3 text-slate-600" onClick={() => setSelectedResponseIndex(index)}>
                          {parsedData[pf.fieldLabel] ? (
                             String(parsedData[pf.fieldLabel]).startsWith("http") ? (
                               <a href={String(parsedData[pf.fieldLabel])} target="_blank" rel="noopener noreferrer" className="text-blue-600 font-bold hover:underline flex items-center gap-1" onClick={e => e.stopPropagation()}><LinkIcon className="w-3 h-3"/> View File</a>
                             ) : String(parsedData[pf.fieldLabel]).startsWith("data:application/pdf") || String(parsedData[pf.fieldLabel]).startsWith("data:image/") ? (
                               <a href={String(parsedData[pf.fieldLabel])} download={`File_${res.name.replace(/\s+/g, '_')}`} className="text-blue-500 hover:underline flex items-center gap-1" onClick={e => e.stopPropagation()}><Download className="w-3 h-3"/> Download</a>
                             ) : Array.isArray(parsedData[pf.fieldLabel]) ? (
                               parsedData[pf.fieldLabel].join(", ")
                             ) : String(parsedData[pf.fieldLabel])
                          ) : "-"}
                        </td>
                      ))}
                      <td className="p-3 text-slate-400 whitespace-nowrap" onClick={() => setSelectedResponseIndex(index)}>{res.date}</td>
                      
                      {/* 🟢 STRICTLY ADMIN ONLY ACTIONS: Delete, Reattempt, Nudge */}
                      {isAdmin && (
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5 transition-opacity">
                            
                            {/* NUDGE BUTTON */}
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if(confirm("Send a gentle nudge/reminder email to this student?")) {
                                  setLoading(`nudge_${res.id}`);
                                  const htmlBody = `<div style="font-family: Arial; padding: 20px;"><h2 style="color: #0F2547;">Action Required</h2><p>Hello ${res.name},</p><p>This is an official nudge/reminder from the Executive Board of the UIET Cybersecurity Club regarding your recent application in the Data Vault. Please complete any pending steps or check your dashboard.</p></div>`;
                                  const response = await sendDirectEmail(res.email, "Official Action Required: Cybersecurity Club", htmlBody);
                                  if(response.success) notify("Nudge email sent successfully.", "success");
                                  else notify(response.error || "Failed to send nudge.", "error");
                                  setLoading("");
                                }
                              }}
                              disabled={loading.startsWith("nudge")}
                              className="p-1.5 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100 transition-colors shadow-sm cursor-pointer"
                              title="Send Nudge Email"
                            >
                              <Bell className="w-3.5 h-3.5" />
                            </button>

                            {/* REATTEMPT BUTTON */}
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if(confirm("Allow reattempt? This will clear their current submission and unlock the form.")) {
                                  setLoading(`reattempt_${res.id}`);
                                  const response = await allowReattempt(res.id, res.formId === "master");
                                  if(response.success) {
                                    notify(response.message || "Reattempt allowed.", "success");
                                    setStudentResponses(prev => prev.filter(r => r.id !== res.id));
                                  } else notify(response.error || "Action failed.", "error");
                                  setLoading("");
                                }
                              }}
                              disabled={loading.startsWith("reattempt")}
                              className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors shadow-sm cursor-pointer"
                              title="Allow Reattempt"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>

                            {/* DELETE BUTTON */}
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if(confirm("Permanently delete this vault entry?")) {
                                  setLoading(`delete_${res.id}`);
                                  const response = await deleteVaultEntry(res.id, res.formId === "master");
                                  if(response.success) {
                                    notify(response.message || "Entry deleted.", "success");
                                    setStudentResponses(prev => prev.filter(r => r.id !== res.id));
                                  } else notify(response.error || "Deletion failed.", "error");
                                  setLoading("");
                                }
                              }}
                              disabled={loading.startsWith("delete")}
                              className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 transition-colors shadow-sm cursor-pointer"
                              title="Delete Record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>

                          </div>
                        </td>
                      )}
                    </tr>
                  );
                }) : <tr><td colSpan={10} className="p-8 text-center text-slate-400 font-bold">No submissions found in this dataset.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= MODAL FOR STUDENT DATA WITH SMOOTH PREV / NEXT NAVIGATION ================= */}
      {selectedResponseIndex !== null && currentFilteredResponses[selectedResponseIndex] && (() => {
        const currentRes = currentFilteredResponses[selectedResponseIndex];
        const hasPrev = selectedResponseIndex > 0;
        const hasNext = selectedResponseIndex < totalFilteredCount - 1;

        let parsedData: any = {};
        try {
          parsedData = typeof currentRes.dynamicData === 'string'
            ? JSON.parse(currentRes.dynamicData)
            : currentRes.dynamicData || {};
        } catch (e) {}

        const validEntries = Object.entries(parsedData).filter(
          ([k, v]) => !k.startsWith('$ACTION_') && v !== null && v !== ""
        );

        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
            <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col clay-card shadow-2xl border-2 border-white/95 overflow-hidden">
              {/* Modal Top Header with Quick Prev/Next & Counter */}
              <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-b from-white to-slate-50/50">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-black uppercase text-blue-700 bg-blue-100/80 px-2.5 py-0.5 rounded-full border border-blue-200">
                      Applicant {selectedResponseIndex + 1} of {totalFilteredCount}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      Applied: {currentRes.date}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-[#0F2547] truncate">{currentRes.name}</h3>
                  <p className="text-xs text-slate-500 font-medium truncate">{currentRes.email}</p>
                </div>

                {/* Header Controls: Prev, Next, Close */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setSelectedResponseIndex(prev => (prev !== null && prev > 0 ? prev - 1 : prev))}
                    disabled={!hasPrev}
                    className="clay-btn p-2 rounded-xl text-slate-700 hover:text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed shadow-xs cursor-pointer"
                    title="Previous Applicant (Left Arrow)"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setSelectedResponseIndex(prev => (prev !== null && prev < totalFilteredCount - 1 ? prev + 1 : prev))}
                    disabled={!hasNext}
                    className="clay-btn p-2 rounded-xl text-slate-700 hover:text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed shadow-xs cursor-pointer"
                    title="Next Applicant (Right Arrow)"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setSelectedResponseIndex(null)}
                    className="w-9 h-9 bg-slate-100 hover:bg-red-100 hover:text-red-600 rounded-xl font-bold flex items-center justify-center transition-colors ml-1 cursor-pointer"
                    title="Close (Esc)"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Modal Content Body */}
              <div className="p-6 overflow-y-auto space-y-3.5 bg-slate-50/40 flex-1 custom-scrollbar">
                {validEntries.length === 0 ? (
                  <div className="text-center text-slate-400 text-xs font-bold py-12 space-y-1">
                    <p>No extra dynamic fields recorded for this entry.</p>
                  </div>
                ) : (
                  validEntries.map(([key, value], i) => (
                    <div key={i} className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs hover:border-blue-200 transition-colors">
                      <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider mb-1 block">{key}</span>
                      {String(value).startsWith("http") || String(value).startsWith("/uploads") || String(value).startsWith("/") ? (
                        <div className="mt-1.5">
                          <a href={String(value)} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-blue-600 hover:underline flex items-center gap-1.5">
                            <LinkIcon className="w-4 h-4"/> View Attachment Link
                          </a>
                        </div>
                      ) : String(value).startsWith("data:application/pdf") || String(value).startsWith("data:image/") ? (
                        <div className="mt-1.5">
                          <a href={String(value)} download={`${key.replace(/\s+/g, '_')}`} className="text-sm font-bold text-emerald-600 hover:underline flex items-center gap-1.5">
                            <Download className="w-4 h-4"/> Download Attached Document
                          </a>
                        </div>
                      ) : (
                        <p className="text-sm font-bold mt-1 text-slate-800 leading-relaxed">
                          {Array.isArray(value) ? (
                            <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">{value.join(", ")}</span>
                          ) : (
                            String(value)
                          )}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Modal Bottom Footer Navigation Bar */}
              <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  onClick={() => setSelectedResponseIndex(prev => (prev !== null && prev > 0 ? prev - 1 : prev))}
                  disabled={!hasPrev}
                  className="clay-btn px-4 py-2 text-xs font-bold text-slate-700 hover:text-blue-600 flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <div className="text-center">
                  <span className="text-xs font-black text-[#0F2547]">
                    Applicant {selectedResponseIndex + 1} of {totalFilteredCount}
                  </span>
                  <span className="hidden sm:inline text-[10px] text-slate-400 block font-medium">Use ← and → keyboard keys to navigate</span>
                </div>

                <button
                  onClick={() => setSelectedResponseIndex(prev => (prev !== null && prev < totalFilteredCount - 1 ? prev + 1 : prev))}
                  disabled={!hasNext}
                  className="clay-btn px-4 py-2 text-xs font-bold text-slate-700 hover:text-blue-600 flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

            </div>
          </div>
        );
      })()}
    </section>
  );
}