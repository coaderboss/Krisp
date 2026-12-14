"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useSession } from "next-auth/react";
import { Database, FolderKanban, PenTool, SlidersHorizontal } from "lucide-react";
import { motion } from "framer-motion";
import {
  getAllFormsAdmin,
  saveCompleteForm,
  toggleFormStatus,
  deleteForm,
  plugFormToWorkflow,
  unplugFormFromWorkflow,
} from "@/actions/settings";
import { submitReviewRequest } from "@/actions/requests";
import { useAdminUI } from "@/components/admin/AdminUIProvider";
import { AdminSkeletonGrid, SubTabPillBar, type SubTabOption } from "@/components/admin/MotionPrimitives";
import FormBuilder from "./forms/FormBuilder";
import LiveIntakeControl from "./forms/LiveIntakeControl";
import SubmissionsVault from "./forms/SubmissionsVault";
import SystemConfigTab from "./forms/SystemConfigTab";
import type { BuilderView, FormItem, FormQuestionItem } from "./forms/types";

interface SettingsTabProps {
  isAdmin?: boolean;
}

export default function SettingsTab({ isAdmin: propIsAdmin }: SettingsTabProps = {}) {
  const { data: session } = useSession();

  const isAdmin = useMemo(() => {
    if (propIsAdmin !== undefined) return propIsAdmin;
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) return true;
    return session?.user?.role === "CLUB_ADMIN" || session?.user?.email === "admin@csjmu.ac.in";
  }, [propIsAdmin, session]);

  const [loading, setLoading] = useState<string>("init");
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [settingsSubTab, setSettingsSubTab] = useState<"BUILDER" | "PUBLISHED" | "RESPONSES" | "CONFIG">("BUILDER");

  const [forms, setForms] = useState<FormItem[]>([]);
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [vaultFormId, setVaultFormId] = useState("");
  const [builderView, setBuilderView] = useState<BuilderView>("INSTRUCTIONS");
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const localNotify = useCallback((text: string, type: "success" | "error" = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setMessage({ text, type });
    toastTimerRef.current = setTimeout(() => {
      setMessage(null);
      toastTimerRef.current = null;
    }, 5000);
  }, []);

  const { notify, confirmDialog, hasProvider } = useAdminUI(localNotify);

  const changeSettingsSubTab = useCallback((tab: "BUILDER" | "PUBLISHED" | "RESPONSES" | "CONFIG") => {
    setSettingsSubTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.pathname.startsWith("/admin/settings")) {
        url.searchParams.set("tab", tab);
        window.history.replaceState(null, "", url.toString());
        window.dispatchEvent(new CustomEvent("cb:admin-tab-changed", { detail: tab }));
      }
    }
  }, []);

  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab")?.toUpperCase();
      if (tabParam === "BUILDER" || tabParam === "PUBLISHED" || tabParam === "RESPONSES" || tabParam === "CONFIG") {
        setSettingsSubTab(tabParam);
        window.dispatchEvent(new CustomEvent("cb:admin-tab-changed", { detail: tabParam }));
      }
    };
    queueMicrotask(syncFromUrl);

    const onAdminNavigate = (event: Event) => {
      const custom = event as CustomEvent<{ path?: string; tab?: string }>;
      const t = (custom.detail?.tab || "").toUpperCase();
      if (t === "BUILDER" || t === "PUBLISHED" || t === "RESPONSES" || t === "CONFIG") {
        setSettingsSubTab(t);
      }
    };

    window.addEventListener("cb:admin-navigate", onAdminNavigate);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      window.removeEventListener("cb:admin-navigate", onAdminNavigate);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const formsRes = await getAllFormsAdmin();
        if (!active) return;
        if (formsRes?.success && formsRes.data && formsRes.data.length > 0) {
          const list = formsRes.data as unknown as FormItem[];
          setForms(list);
          setEditingFormId(list[0].id);
          setVaultFormId(list[0].id);
        } else {
          if (formsRes && !formsRes.success) notify(formsRes.error || "Failed to load saved forms.", "error");
          const defaultMaster: FormItem = {
            id: "master",
            serial: 1,
            title: "Master Form: Weekly Bulletin",
            description: "Main application form for club presenters.",
            isMaster: true,
            isActive: true,
            execVaultAccess: true,
            formMode: "QUEUE",
            hasDeclaration: true,
            instructionText: JSON.stringify({
              theme: "classic",
              blocks: [{ id: "1", type: "h3", content: "Official Program Guidelines" }],
            }),
            declarationText: "I agree to the terms.",
            questions: [],
          };
          setForms([defaultMaster]);
          setEditingFormId("master");
          setVaultFormId("master");
        }
      } catch {
        if (active) notify("Network error loading intake form directory.", "error");
      } finally {
        if (active) setLoading("");
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, [notify]);

  const activeForm = useMemo(() => forms.find((f) => f.id === editingFormId), [forms, editingFormId]);
  const allowedVaultForms = useMemo(() => forms.filter((f) => isAdmin || f.execVaultAccess), [forms, isAdmin]);

  const updateActiveForm = useCallback(
    (updates: Partial<FormItem>) => {
      setForms((prev) => prev.map((f) => (f.id === editingFormId ? { ...f, ...updates } : f)));
    },
    [editingFormId]
  );

  const addField = (type: string) => {
    const newField: FormQuestionItem = {
      id: `f_${Date.now()}`,
      fieldName: `field_${Date.now()}`,
      fieldLabel: type === "FILE_UPLOAD" ? "Upload Document" : "New Question",
      fieldType: type,
      options: type === "FILE_UPLOAD" ? [".pdf", ".jpg", ".png"] : type === "DROPDOWN" || type === "CHECKBOX" ? ["Option 1"] : [],
      isRequired: true,
      isHighlighted: false,
      maxLength: type === "FILE_UPLOAD" ? 5 : null,
      isMultiSelect: false,
      placeholder: type === "FILE_UPLOAD" ? "1" : "",
    };
    updateActiveForm({ questions: [...(activeForm?.questions || []), newField] });
    setActiveFieldId(newField.id);
    setBuilderView("FIELDS");
  };

  const moveField = (index: number, direction: "up" | "down") => {
    const next = [...(activeForm?.questions || [])];
    if (direction === "up" && index > 0) [next[index - 1], next[index]] = [next[index], next[index - 1]];
    else if (direction === "down" && index < next.length - 1) [next[index + 1], next[index]] = [next[index], next[index + 1]];
    updateActiveForm({ questions: next });
  };

  const updateField = (id: string, key: keyof FormQuestionItem, value: FormQuestionItem[keyof FormQuestionItem]) => {
    if (key === "isHighlighted" && value === true && (activeForm?.questions || []).filter((f) => f.isHighlighted).length >= 4) {
      return notify("Maximum 4 pinned fields allowed!", "error");
    }
    updateActiveForm({
      questions: (activeForm?.questions || []).map((f) => (f.id === id ? { ...f, [key]: value } : f)),
    });
  };

  const removeField = (id: string) => {
    updateActiveForm({ questions: (activeForm?.questions || []).filter((f) => f.id !== id) });
    if (activeFieldId === id) setActiveFieldId(null);
  };

  const duplicateField = (id: string) => {
    const source = (activeForm?.questions || []).find((f) => f.id === id);
    if (!source) return;
    const copy: FormQuestionItem = {
      ...source,
      id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      fieldName: `field_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      fieldLabel: `${source.fieldLabel} (Copy)`,
      isHighlighted: false,
      isTopicField: false,
    };
    const idx = (activeForm?.questions || []).findIndex((f) => f.id === id);
    const next = [...(activeForm?.questions || [])];
    next.splice(idx + 1, 0, copy);
    updateActiveForm({ questions: next });
    setActiveFieldId(copy.id);
    notify("Field duplicated cleanly.", "success");
  };

  const reorderFields = (nextQuestions: FormQuestionItem[]) => {
    updateActiveForm({ questions: nextQuestions });
  };

  const handleCreateNewForm = () => {
    const newForm: FormItem = {
      id: `new_${Date.now()}`,
      title: "Untitled Event",
      description: "",
      instructionText: JSON.stringify({
        theme: "classic",
        blocks: [
          { id: "1", type: "h3", content: "Official Program Guidelines" },
          { id: "2", type: "p", content: "Please read the following instructions carefully before proceeding." },
        ],
      }),
      isMaster: false,
      isActive: false,
      execVaultAccess: true,
      formMode: "EVENT",
      hasDeclaration: true,
      declarationText: "I agree to the terms.",
      questions: [],
    };
    setForms((prev) => [...prev, newForm]);
    setEditingFormId(newForm.id);
    setActiveFieldId(null);
    changeSettingsSubTab("BUILDER");
    setBuilderView("FIELDS");
  };

  const handlePublishForm = async () => {
    if (!activeForm) return;
    setLoading("publish");
    try {
      const res = await saveCompleteForm(activeForm.id, { ...activeForm, isActive: true }, activeForm.questions || []);
      if (res?.success) {
        notify(res.message || "Form published successfully!", "success");
        const formsRes = await getAllFormsAdmin();
        if (formsRes?.success && formsRes.data) {
          setForms(formsRes.data as unknown as FormItem[]);
          if (res.formId) setEditingFormId(res.formId);
        }
      } else {
        notify(res?.error || "Failed to publish form", "error");
      }
    } catch {
      notify("Network error while saving and publishing form.", "error");
    } finally {
      setLoading("");
    }
  };

  const handleSubmitForReview = async () => {
    if (!activeForm) return;
    if (!activeForm.questions || activeForm.questions.length === 0) {
      return notify("Cannot submit an empty form. Please add at least one question.", "error");
    }
    if (activeForm.questions.filter((f) => f.isHighlighted).length > 4) {
      return notify("Validation Error: You can pin a maximum of 4 fields to the Submissions Vault.", "error");
    }
    setLoading("publish");
    try {
      const payload = {
        formId: activeForm.id,
        title: activeForm.title || "Untitled Form",
        description: activeForm.description || "",
        instructionText: activeForm.instructionText || "",
        formMode: activeForm.formMode || "NORMAL",
        isMaster: activeForm.isMaster || false,
        hasDeclaration: activeForm.hasDeclaration ?? false,
        declarationText: activeForm.declarationText || "",
        fields: activeForm.questions.map((q, idx) => ({
          fieldName: q.fieldName || `field_${Date.now()}_${idx}`,
          fieldLabel: q.fieldLabel || `Field ${idx + 1}`,
          fieldType: q.fieldType || "TEXT",
          options: q.options || [],
          isRequired: q.isRequired ?? true,
          isHighlighted: q.isHighlighted ?? false,
          isTopicField: q.isTopicField ?? false,
          conditionalRule: q.conditionalRule ?? null,
          optionLimits: q.optionLimits ?? null,
          placeholder: q.placeholder || "",
          maxLength: q.maxLength ? Number(q.maxLength) : null,
          isMultiSelect: q.isMultiSelect ?? false,
          orderIndex: idx,
        })),
      };
      const res = await submitReviewRequest("UPDATE_FORM", payload);
      if (res?.success) notify("Form changes submitted to Supreme Admin for review! Check your Activity Pathway.", "success");
      else notify(res?.error || "Failed to submit form for review.", "error");
    } catch {
      notify("Network error while submitting form for review.", "error");
    } finally {
      setLoading("");
    }
  };

  const toggleFormActiveStatus = async (formId: string, currentStatus: boolean) => {
    setLoading(`toggle_active_${formId}`);
    try {
      const res = await toggleFormStatus(formId, { isActive: !currentStatus });
      if (res?.success) {
        setForms((prev) => prev.map((f) => (f.id === formId ? { ...f, isActive: !currentStatus } : f)));
        notify(res.message || (!currentStatus ? "Portal intake enabled (LIVE)" : "Portal intake disabled (HIDDEN)"), "success");
      } else {
        notify(res?.error || "Failed to change visibility", "error");
      }
    } catch {
      notify("Network error", "error");
    } finally {
      setLoading("");
    }
  };

  const toggleExecVaultAccess = async (formId: string, currentAccess: boolean) => {
    setLoading(`toggle_vault_${formId}`);
    try {
      const res = await toggleFormStatus(formId, { execVaultAccess: !currentAccess });
      if (res?.success) {
        setForms((prev) => prev.map((f) => (f.id === formId ? { ...f, execVaultAccess: !currentAccess } : f)));
        notify(res.message || (!currentAccess ? "Exec access granted" : "Exec access revoked"), "success");
      } else {
        notify(res?.error || "Failed to change vault access", "error");
      }
    } catch {
      notify("Network error", "error");
    } finally {
      setLoading("");
    }
  };

  const handlePlugForm = async (formId: string) => {
    setLoading(`plug_${formId}`);
    try {
      const res = await plugFormToWorkflow(formId);
      if (res?.success) {
        notify(res.message || "Form plugged into Core Workflow!", "success");
        setForms((prev) =>
          prev.map((f) => ({
            ...f,
            isMaster: f.id === formId,
            formMode: f.id === formId ? "QUEUE" : f.isMaster ? "EVENT" : f.formMode,
          }))
        );
      } else {
        notify(res?.error || "Failed to connect form.", "error");
      }
    } catch {
      notify("Network error while plugging form.", "error");
    } finally {
      setLoading("");
    }
  };

  const handleUnplugForm = async (formId: string) => {
    setLoading(`plug_${formId}`);
    try {
      const res = await unplugFormFromWorkflow(formId);
      if (res?.success) {
        notify(res.message || "Form unplugged from Core Workflow.", "success");
        setForms((prev) => prev.map((f) => (f.id === formId ? { ...f, isMaster: false, formMode: "EVENT" } : f)));
      } else {
        notify(res?.error || "Failed to disconnect form.", "error");
      }
    } catch {
      notify("Network error while unplugging form.", "error");
    } finally {
      setLoading("");
    }
  };

  const handleDeleteForm = async (formId: string, formTitle: string) => {
    const ok = await confirmDialog({
      title: `Delete "${formTitle}"?`,
      description: "This action permanently removes the form and cannot be undone.",
      confirmLabel: "Delete Form",
      tone: "danger",
    });
    if (!ok) return;
    if (formId.startsWith("new_")) {
      setForms((prev) => {
        const remaining = prev.filter((f) => f.id !== formId);
        if (editingFormId === formId) {
          setEditingFormId(remaining[0]?.id || null);
          setActiveFieldId(null);
        }
        return remaining;
      });
      return notify("Unsaved form draft discarded.", "success");
    }

    setLoading(`delete_${formId}`);
    try {
      const res = await deleteForm(formId);
      if (res?.success) {
        notify(res.message || "Form deleted successfully!", "success");
        setForms((prev) => {
          const remaining = prev.filter((f) => f.id !== formId);
          if (editingFormId === formId) {
            setEditingFormId(remaining[0]?.id || null);
            setActiveFieldId(null);
          }
          return remaining;
        });
      } else {
        notify(res?.error || "Failed to delete form", "error");
      }
    } catch {
      notify("Network error while deleting form", "error");
    } finally {
      setLoading("");
    }
  };

  const handleDecrementFormCount = useCallback((formId: string) => {
    setForms((prev) =>
      prev.map((f) =>
        f.id === formId && f._count
          ? { ...f, _count: { ...f._count, responses: Math.max(0, (f._count.responses ?? 1) - 1) } }
          : f
      )
    );
  }, []);

  if (loading === "init") return <AdminSkeletonGrid cards={3} />;

  const settingsTabs: SubTabOption<"BUILDER" | "PUBLISHED" | "RESPONSES" | "CONFIG">[] = [
    { key: "BUILDER", label: "Form Builder", icon: PenTool },
    { key: "PUBLISHED", label: "Live Portals", icon: FolderKanban },
    ...(allowedVaultForms.length > 0
      ? [{ key: "RESPONSES" as const, label: "Vault", icon: Database }]
      : []),
    ...(isAdmin ? [{ key: "CONFIG" as const, label: "Config", icon: SlidersHorizontal }] : []),
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {!hasProvider && message && (
        <div className={`p-4 rounded-xl text-xs font-bold text-center border shadow-sm ${message.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-800 border-red-200"}`}>
          {message.text}
        </div>
      )}

      <div className={hasProvider ? "lg:hidden" : ""}>
        <SubTabPillBar
          layoutGroupId="settings-tabs"
          options={settingsTabs}
          activeKey={settingsSubTab}
          onChange={changeSettingsSubTab}
        />
      </div>

      {settingsSubTab === "BUILDER" && activeForm && (
        <FormBuilder
          forms={forms}
          activeForm={activeForm}
          editingFormId={editingFormId}
          setEditingFormId={setEditingFormId}
          builderView={builderView}
          setBuilderView={setBuilderView}
          activeFieldId={activeFieldId}
          setActiveFieldId={setActiveFieldId}
          isAdmin={isAdmin}
          loading={loading}
          onUpdateActiveForm={updateActiveForm}
          onAddField={addField}
          onMoveField={moveField}
          onReorderFields={reorderFields}
          onDuplicateField={duplicateField}
          onUpdateField={updateField}
          onRemoveField={removeField}
          onCreateNewForm={handleCreateNewForm}
          onPublishForm={handlePublishForm}
          onSubmitForReview={handleSubmitForReview}
        />
      )}

      {settingsSubTab === "PUBLISHED" && (
        <LiveIntakeControl
          forms={forms}
          isAdmin={isAdmin}
          loading={loading}
          onCreateNewForm={handleCreateNewForm}
          onToggleActiveStatus={toggleFormActiveStatus}
          onToggleExecVaultAccess={toggleExecVaultAccess}
          onJumpToBuilder={(formId) => {
            setEditingFormId(formId);
            setActiveFieldId(null);
            changeSettingsSubTab("BUILDER");
            setBuilderView("FIELDS");
          }}
          onQuickPreview={(formId) => {
            setEditingFormId(formId);
            setActiveFieldId(null);
            changeSettingsSubTab("BUILDER");
            setBuilderView("PREVIEW");
          }}
          onOpenFormVault={(formId) => {
            setVaultFormId(formId);
            changeSettingsSubTab("RESPONSES");
          }}
          onPlugForm={handlePlugForm}
          onUnplugForm={handleUnplugForm}
          onDeleteForm={handleDeleteForm}
        />
      )}

      {settingsSubTab === "RESPONSES" && (
        <SubmissionsVault
          allowedVaultForms={allowedVaultForms}
          vaultFormId={vaultFormId}
          setVaultFormId={setVaultFormId}
          isAdmin={isAdmin}
          notify={notify}
          onDecrementFormCount={handleDecrementFormCount}
        />
      )}

      {settingsSubTab === "CONFIG" && isAdmin && (
        <SystemConfigTab isAdmin={isAdmin} notify={notify} />
      )}
    </motion.section>
  );
}
