"use client";

import { useState } from "react";
import { Reorder, AnimatePresence, motion } from "framer-motion";
import {
  ShieldAlert,
  Trash2,
  GripVertical,
  Type,
  List,
  Upload,
  CheckSquare,
  Settings,
  Send,
  Eye,
  FolderKanban,
  ChevronDown,
  Hash,
  FileText,
  LayoutPanelLeft,
  MousePointerSquareDashed,
  Play,
  Heading,
  ListOrdered,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  PlugZap,
  Palette,
  Copy,
  Target,
  Monitor,
  Smartphone,
  X,
  Plus,
  Calendar,
  Clock,
  Link2,
  Phone,
  Star,
  AlignLeft,
  Minus,
  GitBranch,
  Users,
} from "lucide-react";
import InstructionThemeCard from "@/components/shared/InstructionThemeCard";
import type {
  BuilderView,
  FormItem,
  FormQuestionItem,
  InstructionBlock,
  InstructionBlockType,
  InstructionData,
  InstructionTheme,
} from "./types";

interface FormBuilderProps {
  forms: FormItem[];
  activeForm: FormItem;
  editingFormId: string | null;
  setEditingFormId: (id: string | null) => void;
  builderView: BuilderView;
  setBuilderView: (view: BuilderView) => void;
  activeFieldId: string | null;
  setActiveFieldId: (id: string | null) => void;
  isAdmin: boolean;
  loading: string;
  onUpdateActiveForm: (updates: Partial<FormItem>) => void;
  onAddField: (type: string) => void;
  onMoveField: (index: number, direction: "up" | "down") => void;
  onReorderFields: (questions: FormQuestionItem[]) => void;
  onDuplicateField: (id: string) => void;
  onUpdateField: (id: string, key: keyof FormQuestionItem, value: FormQuestionItem[keyof FormQuestionItem]) => void;
  onRemoveField: (id: string) => void;
  onCreateNewForm: () => void;
  onPublishForm: () => void;
  onSubmitForReview: () => void;
}

function parseInstructionData(rawText?: string | null): InstructionData {
  if (!rawText) return { isEnabled: true, theme: "classic", blocks: [] };
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (Array.isArray(parsed)) {
      return { isEnabled: true, theme: "classic", blocks: parsed as InstructionBlock[] };
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as { isEnabled?: boolean; theme?: InstructionTheme; blocks?: InstructionBlock[] };
      return {
        isEnabled: obj.isEnabled ?? true,
        theme: obj.theme || "classic",
        blocks: Array.isArray(obj.blocks) ? obj.blocks : [],
      };
    }
    return { isEnabled: true, theme: "classic", blocks: [] };
  } catch {
    return {
      isEnabled: true,
      theme: "classic",
      blocks: [{ id: "legacy", type: "p", content: rawText }],
    };
  }
}

function createInstructionBlockId(): string {
  return `block_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function toDateTimeLocalValue(val?: Date | string | null): string {
  if (!val) return "";
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ELEMENT_PALETTE = [
  { type: "TEXT", label: "Short Text", icon: Type, accent: "text-blue-600 bg-blue-50 border-blue-200/70" },
  { type: "LONG_TEXT", label: "Paragraph", icon: AlignLeft, accent: "text-indigo-600 bg-indigo-50 border-indigo-200/70" },
  { type: "NUMBER", label: "Number", icon: Hash, accent: "text-orange-600 bg-orange-50 border-orange-200/70" },
  { type: "DROPDOWN", label: "Dropdown", icon: List, accent: "text-purple-600 bg-purple-50 border-purple-200/70" },
  { type: "CHECKBOX", label: "Choice", icon: CheckSquare, accent: "text-amber-600 bg-amber-50 border-amber-200/70" },
  { type: "DATE", label: "Date", icon: Calendar, accent: "text-cyan-600 bg-cyan-50 border-cyan-200/70" },
  { type: "TIME", label: "Time", icon: Clock, accent: "text-teal-600 bg-teal-50 border-teal-200/70" },
  { type: "URL", label: "URL Link", icon: Link2, accent: "text-sky-600 bg-sky-50 border-sky-200/70" },
  { type: "PHONE", label: "Phone", icon: Phone, accent: "text-violet-600 bg-violet-50 border-violet-200/70" },
  { type: "RATING", label: "Rating", icon: Star, accent: "text-yellow-600 bg-yellow-50 border-yellow-200/70" },
  { type: "FILE_UPLOAD", label: "File Upload", icon: Upload, accent: "text-emerald-600 bg-emerald-50 border-emerald-200/70" },
  { type: "SECTION_HEADER", label: "Section", icon: Minus, accent: "text-slate-600 bg-slate-100 border-slate-300/70" },
] as const;

export default function FormBuilder({
  forms,
  activeForm,
  editingFormId,
  setEditingFormId,
  builderView,
  setBuilderView,
  activeFieldId,
  setActiveFieldId,
  isAdmin,
  loading,
  onUpdateActiveForm,
  onAddField,
  onMoveField,
  onReorderFields,
  onDuplicateField,
  onUpdateField,
  onRemoveField,
  onCreateNewForm,
  onPublishForm,
  onSubmitForReview,
}: FormBuilderProps) {
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const instructionData = parseInstructionData(activeForm.instructionText);
  const currentTheme = instructionData.theme;
  const currentBlocks = instructionData.blocks;
  const activeField = activeForm.questions.find((f) => f.id === activeFieldId);

  const updateInstructionData = (newTheme?: InstructionTheme, newBlocks?: InstructionBlock[], newIsEnabled?: boolean) => {
    const payload: InstructionData = {
      isEnabled: newIsEnabled !== undefined ? newIsEnabled : instructionData.isEnabled,
      theme: newTheme !== undefined ? newTheme : instructionData.theme,
      blocks: newBlocks !== undefined ? newBlocks : instructionData.blocks,
    };
    onUpdateActiveForm({ instructionText: JSON.stringify(payload) });
  };

  const updateInstructionBlock = (id: string, content: string) => {
    updateInstructionData(
      undefined,
      currentBlocks.map((b) => (b.id === id ? { ...b, content } : b))
    );
  };

  const removeInstructionBlock = (id: string) => {
    updateInstructionData(
      undefined,
      currentBlocks.filter((b) => b.id !== id)
    );
  };

  const addInstructionBlock = (type: InstructionBlockType) => {
    const newBlock: InstructionBlock = { id: createInstructionBlockId(), type, content: "" };
    updateInstructionData(undefined, [...currentBlocks, newBlock]);
  };

  const selectFieldForEditing = (fieldId: string) => {
    setActiveFieldId(fieldId);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const renderPropertiesContent = () => {
    if (!activeField) {
      return (
        <div className="text-center py-10 text-slate-400">
          <Settings className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-xs font-extrabold text-[#0F2547]">No field selected</p>
          <p className="text-[11px] text-slate-400 mt-1">Tap any field card on the canvas to configure validation &amp; options.</p>
        </div>
      );
    }

    const fieldIndex = activeForm.questions.findIndex((f) => f.id === activeFieldId);
    const safeOpts = Array.isArray(activeField.options) ? activeField.options : [];

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200/80">
          <select
            value={activeField.fieldType}
            onChange={(e) => {
              const newType = e.target.value;
              let options: string[] = [];
              let maxLength: number | null = null;
              let placeholder = "";
              let isMultiSelect = false;

              if (newType === "FILE_UPLOAD") {
                options = [".pdf", ".jpg", ".png"];
                maxLength = 5;
                placeholder = "1";
              } else if (newType === "RATING") {
                maxLength = 5;
              } else if (newType === "DROPDOWN" || newType === "CHECKBOX") {
                const hasExtOnly = safeOpts.length > 0 && safeOpts.every((o) => o.startsWith("."));
                options = safeOpts.length > 0 && !hasExtOnly ? safeOpts : ["Option 1"];
                isMultiSelect = newType === "CHECKBOX" ? Boolean(activeField.isMultiSelect) : false;
              }

              onUpdateActiveForm({
                questions: activeForm.questions.map((f) =>
                  f.id === activeFieldId
                    ? {
                        ...f,
                        fieldType: newType,
                        options,
                        maxLength,
                        placeholder,
                        isMultiSelect,
                        ...(newType === "SECTION_HEADER" ? { isRequired: false, isHighlighted: false } : {}),
                      }
                    : f
                ),
              });
            }}
            className="flex-1 bg-white border border-slate-200 text-xs font-extrabold text-slate-700 py-2 px-2.5 rounded-xl cursor-pointer outline-none"
          >
            <option value="TEXT">Short Text</option>
            <option value="LONG_TEXT">Long Paragraph</option>
            <option value="NUMBER">Number Field</option>
            <option value="DROPDOWN">Dropdown Select</option>
            <option value="CHECKBOX">Choice Checkbox</option>
            <option value="DATE">Date Picker</option>
            <option value="TIME">Time Picker</option>
            <option value="URL">Website / URL Link</option>
            <option value="PHONE">Phone Number</option>
            <option value="RATING">Rating Scale (1-5 / 1-10)</option>
            <option value="FILE_UPLOAD">File Upload Config</option>
            <option value="SECTION_HEADER">Section Divider Header</option>
          </select>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => onMoveField(fieldIndex, "up")} disabled={fieldIndex === 0} className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-30 transition-colors cursor-pointer" title="Move Up"><ArrowUp className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => onMoveField(fieldIndex, "down")} disabled={fieldIndex === activeForm.questions.length - 1} className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-30 transition-colors cursor-pointer" title="Move Down"><ArrowDown className="w-3.5 h-3.5" /></button>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
            {activeField.fieldType === "SECTION_HEADER" ? "Section Title" : "Question Label"}
          </label>
          <input
            type="text"
            value={activeField.fieldLabel}
            onChange={(e) => onUpdateField(activeField.id, "fieldLabel", e.target.value)}
            className="w-full bg-white border border-slate-200 p-2.5 text-xs sm:text-sm font-bold text-[#0F2547] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none rounded-xl"
          />
        </div>

        {(activeField.fieldType === "TEXT" ||
          activeField.fieldType === "LONG_TEXT" ||
          activeField.fieldType === "NUMBER" ||
          activeField.fieldType === "URL" ||
          activeField.fieldType === "PHONE" ||
          activeField.fieldType === "SECTION_HEADER") && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                {activeField.fieldType === "SECTION_HEADER" ? "Section Subtitle" : "Placeholder Hint"}
              </label>
              <input
                type="text"
                value={activeField.placeholder || ""}
                onChange={(e) => onUpdateField(activeField.id, "placeholder", e.target.value)}
                className="w-full bg-white border border-slate-200 p-2.5 text-xs font-semibold focus:border-blue-500 outline-none rounded-xl"
                placeholder={activeField.fieldType === "URL" ? "https://github.com/..." : "e.g. Enter details..."}
              />
            </div>
            {activeField.fieldType !== "SECTION_HEADER" && (
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  {activeField.fieldType === "NUMBER" ? "Maximum Digits / Limit" : "Max Character Length"}
                </label>
                <input
                  type="number"
                  value={activeField.maxLength ?? ""}
                  onChange={(e) => onUpdateField(activeField.id, "maxLength", e.target.value !== "" ? Number(e.target.value) : null)}
                  className="w-full bg-white border border-slate-200 p-2.5 text-xs font-semibold focus:border-blue-500 outline-none rounded-xl"
                  placeholder="Leave empty for unlimited"
                />
              </div>
            )}
          </div>
        )}

        {activeField.fieldType === "RATING" && (
          <div className="p-3 bg-yellow-50/60 border border-yellow-200 rounded-2xl space-y-2">
            <label className="block text-[11px] font-black uppercase tracking-wider text-yellow-900">Rating Scale Max</label>
            <div className="grid grid-cols-2 gap-2">
              {[5, 10].map((scale) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() => onUpdateField(activeField.id, "maxLength", scale)}
                  className={`py-2 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
                    (activeField.maxLength === 10 ? 10 : 5) === scale
                      ? "bg-yellow-500 text-white border-yellow-600"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  1 to {scale} Stars
                </button>
              ))}
            </div>
          </div>
        )}

        {(activeField.fieldType === "DROPDOWN" || activeField.fieldType === "CHECKBOX") && (() => {
          const currentLimits = (activeField.optionLimits || {}) as Record<string, number | null>;
          const updateLimits = (nextLimits: Record<string, number | null>) => {
            const cleaned: Record<string, number> = {};
            for (const [k, v] of Object.entries(nextLimits)) {
              if (v !== null && v !== undefined && Number(v) >= 1) cleaned[k] = Math.floor(Number(v));
            }
            onUpdateField(
              activeField.id,
              "optionLimits",
              Object.keys(cleaned).length > 0 ? cleaned : null
            );
          };

          return (
            <div className="space-y-2.5 p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-2xl">
              <div className="flex justify-between items-center gap-2 flex-wrap">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                  Options &amp; Seat Quotas ({safeOpts.length})
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, number> = {};
                      for (const o of safeOpts) next[o] = 1;
                      onUpdateField(activeField.id, "optionLimits", next);
                    }}
                    className="text-[9px] font-black text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200 hover:bg-amber-100 cursor-pointer"
                    title="Limit every option to 1 unique student"
                  >
                    Unique (1x)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateField(activeField.id, "optionLimits", null)}
                    className="text-[9px] font-bold text-slate-600 bg-white px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
                    title="Remove all option caps"
                  >
                    ∞
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateField(activeField.id, "options", [...safeOpts, `Option ${safeOpts.length + 1}`])}
                    className="text-[10px] font-black text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 hover:bg-blue-100 cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {safeOpts.map((opt, idx) => {
                  const limitVal = currentLimits[opt];
                  return (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const newName = e.target.value;
                          const newOpts = [...safeOpts];
                          newOpts[idx] = newName;
                          onUpdateField(activeField.id, "options", newOpts);
                          if (limitVal !== undefined) {
                            const nextLimits = { ...currentLimits };
                            delete nextLimits[opt];
                            if (newName) nextLimits[newName] = limitVal;
                            updateLimits(nextLimits);
                          }
                        }}
                        className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl py-1.5 px-2.5 text-xs outline-none focus:border-blue-400 font-semibold"
                      />
                      <input
                        type="number"
                        min={1}
                        value={limitVal ?? ""}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const nextLimits = { ...currentLimits };
                          if (!raw) delete nextLimits[opt];
                          else nextLimits[opt] = Math.max(1, Math.floor(Number(raw)));
                          updateLimits(nextLimits);
                        }}
                        title="Max students who can pick this option (empty = unlimited)"
                        placeholder="∞"
                        className="w-14 bg-white border border-slate-200 rounded-xl py-1.5 px-2 text-xs text-center font-black text-blue-700 outline-none focus:border-blue-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextLimits = { ...currentLimits };
                          delete nextLimits[opt];
                          updateLimits(nextLimits);
                          onUpdateField(activeField.id, "options", safeOpts.filter((_, i) => i !== idx));
                        }}
                        disabled={safeOpts.length <= 1}
                        className="text-red-400 hover:text-red-600 disabled:opacity-30 p-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="text-[9px] text-slate-500 font-semibold">
                Tip: Set <strong>1</strong> for first-come unique picks, <strong>5 / 10</strong> for batch seats, or leave blank for unlimited.
              </p>
              {activeField.fieldType === "CHECKBOX" && (
                <label className="flex items-center gap-2 pt-2 border-t border-slate-200 cursor-pointer">
                  <input type="checkbox" checked={Boolean(activeField.isMultiSelect)} onChange={(e) => onUpdateField(activeField.id, "isMultiSelect", e.target.checked)} className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4" />
                  <span className="text-xs font-bold text-slate-700">Allow Multiple Selection</span>
                </label>
              )}
            </div>
          );
        })()}

        {activeField.fieldType === "FILE_UPLOAD" && (
          <div className="space-y-3.5 p-3.5 bg-emerald-50/50 border border-emerald-200 rounded-2xl">
            <div className="flex items-start gap-2 bg-white p-2.5 rounded-xl border border-emerald-200">
              <ShieldAlert className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p className="text-[10px] font-bold text-emerald-800 leading-tight">Uploaded directly to club Google Drive Vault.</p>
            </div>
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-2">Allowed Formats</label>
              <div className="flex flex-wrap gap-1.5">
                {[".pdf", ".jpg", ".png", ".docx"].map((ext) => (
                  <label key={ext} className="flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 border border-slate-200 rounded-lg">
                    <input
                      type="checkbox"
                      checked={safeOpts.includes(ext)}
                      onChange={(e) => {
                        const newOpts = e.target.checked ? [...safeOpts, ext] : safeOpts.filter((o) => o !== ext);
                        onUpdateField(activeField.id, "options", newOpts);
                      }}
                      className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                    />
                    <span className="text-[10px] font-black uppercase text-slate-700">{ext}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex gap-2.5">
              <div className="flex-1">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Max Size (MB)</label>
                <input type="number" value={activeField.maxLength || 5} onChange={(e) => onUpdateField(activeField.id, "maxLength", Number(e.target.value))} className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold" min="1" max="50" />
              </div>
              <div className="flex-1">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Max Files</label>
                <input type="number" value={activeField.placeholder || "1"} onChange={(e) => onUpdateField(activeField.id, "placeholder", e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold" min="1" max="5" />
              </div>
            </div>
          </div>
        )}

        {activeField.fieldType !== "SECTION_HEADER" && (
          <div className="space-y-2 pt-3 border-t border-slate-200">
            <label className="flex items-center justify-between gap-2 cursor-pointer bg-slate-50 p-3 rounded-xl border border-slate-200/80">
              <span className="text-xs font-bold text-slate-700">Required Question</span>
              <input type="checkbox" checked={activeField.isRequired} onChange={(e) => onUpdateField(activeField.id, "isRequired", e.target.checked)} className="rounded text-blue-600 w-4 h-4" />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer bg-amber-50/70 p-3 rounded-xl border border-amber-200">
              <div>
                <span className="text-xs font-bold text-amber-900 block">Pin to Vault Table</span>
                <span className="text-[10px] text-amber-700 font-medium">Up to 4 summary columns</span>
              </div>
              <input type="checkbox" checked={activeField.isHighlighted} onChange={(e) => onUpdateField(activeField.id, "isHighlighted", e.target.checked)} className="rounded text-amber-600 w-4 h-4" />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer bg-blue-50/70 p-3 rounded-xl border border-blue-200">
              <div>
                <span className="text-xs font-bold text-blue-900 flex items-center gap-1">
                  <Target className="w-3.5 h-3.5 text-blue-600" /> Use as Workflow Topic
                </span>
                <span className="text-[10px] text-blue-700 font-medium">Syncs presenter topic directly to queue</span>
              </div>
              <input type="checkbox" checked={Boolean(activeField.isTopicField)} onChange={(e) => onUpdateField(activeField.id, "isTopicField", e.target.checked)} className="rounded text-blue-600 w-4 h-4" />
            </label>
          </div>
        )}

        {/* CONDITIONAL BRANCHING LOGIC */}
        {fieldIndex > 0 && (
          <div className="p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-200/80 space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px] font-black uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-indigo-600" /> Conditional Display
              </span>
              <input
                type="checkbox"
                checked={Boolean(activeField.conditionalRule)}
                onChange={(e) => {
                  if (!e.target.checked) {
                    onUpdateField(activeField.id, "conditionalRule", null);
                  } else {
                    const parentCandidate = activeForm.questions
                      .slice(0, fieldIndex)
                      .find((q) => q.fieldType !== "SECTION_HEADER" && q.fieldType !== "FILE_UPLOAD");
                    onUpdateField(activeField.id, "conditionalRule", {
                      dependsOnFieldLabel: parentCandidate?.fieldLabel || "",
                      operator: "equals",
                      value: parentCandidate?.options?.[0] || "",
                    });
                  }
                }}
                className="rounded text-indigo-600 w-4 h-4"
              />
            </label>

            {activeField.conditionalRule && (() => {
              const rule = activeField.conditionalRule;
              const candidates = activeForm.questions
                .slice(0, fieldIndex)
                .filter((q) => q.fieldType !== "SECTION_HEADER" && q.fieldType !== "FILE_UPLOAD");
              const selectedParent = candidates.find((c) => c.fieldLabel === rule.dependsOnFieldLabel);
              return (
                <div className="space-y-2 pt-1 text-xs">
                  <select
                    value={rule.dependsOnFieldLabel}
                    onChange={(e) =>
                      onUpdateField(activeField.id, "conditionalRule", {
                        ...rule,
                        dependsOnFieldLabel: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-indigo-200 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none"
                  >
                    <option value="">Select prior question...</option>
                    {candidates.map((c) => (
                      <option key={c.id} value={c.fieldLabel}>
                        When &ldquo;{c.fieldLabel}&rdquo;
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1.5">
                    <select
                      value={rule.operator}
                      onChange={(e) =>
                        onUpdateField(activeField.id, "conditionalRule", {
                          ...rule,
                          operator: e.target.value === "not_equals" ? "not_equals" : "equals",
                        })
                      }
                      className="bg-white border border-indigo-200 rounded-xl px-2 py-1.5 text-xs font-bold outline-none"
                    >
                      <option value="equals">Equals</option>
                      <option value="not_equals">Not Equals</option>
                    </select>
                    {selectedParent?.options && selectedParent.options.length > 0 ? (
                      <select
                        value={rule.value}
                        onChange={(e) =>
                          onUpdateField(activeField.id, "conditionalRule", {
                            ...rule,
                            value: e.target.value,
                          })
                        }
                        className="flex-1 bg-white border border-indigo-200 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none"
                      >
                        <option value="">Select value...</option>
                        {selectedParent.options.map((o, i) => (
                          <option key={i} value={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={rule.value}
                        onChange={(e) =>
                          onUpdateField(activeField.id, "conditionalRule", {
                            ...rule,
                            value: e.target.value,
                          })
                        }
                        placeholder="Target answer..."
                        className="flex-1 bg-white border border-indigo-200 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none"
                      />
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            onClick={() => onDuplicateField(activeField.id)}
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </button>
          <button
            type="button"
            onClick={() => {
              onRemoveField(activeField.id);
              setMobileSheetOpen(false);
            }}
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full space-y-5 pb-8">
      {/* STUDIO CONTROL BAR */}
      <div className="saas-card p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex-1 sm:flex-none min-w-[210px]">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">Active Form Blueprint</span>
            <select
              value={editingFormId || ""}
              onChange={(e) => {
                setEditingFormId(e.target.value);
                setActiveFieldId(null);
              }}
              className="w-full bg-white text-[#0F2547] text-xs sm:text-sm font-black px-3.5 py-2 rounded-xl outline-none cursor-pointer border border-slate-200/90 shadow-2xs"
            >
              <optgroup label="CORE PROGRAM PIPELINE">
                {forms.filter((f) => f.isMaster).map((form) => (
                  <option key={form.id} value={form.id}>
                    ★ {form.title} ({form.questions.length} Qs)
                  </option>
                ))}
              </optgroup>
              <optgroup label="EVENTS & CUSTOM INTAKES">
                {forms.filter((f) => !f.isMaster).map((form) => (
                  <option key={form.id} value={form.id}>
                    {form.title} ({form.questions.length} Qs)
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <button
            type="button"
            onClick={onCreateNewForm}
            className="text-xs font-black text-blue-700 bg-blue-50 hover:bg-blue-100 px-3.5 py-2 rounded-xl border border-blue-200 transition-colors cursor-pointer self-end flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> New Form
          </button>

          {activeForm.isMaster ? (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-black uppercase text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl self-end">
              <PlugZap className="w-3.5 h-3.5 text-amber-600" /> Core Queue
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-black uppercase text-blue-800 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl self-end">
              <FolderKanban className="w-3.5 h-3.5 text-blue-600" /> {activeForm.formMode === "EVENT" ? "Event Form" : "Custom Intake"}
            </span>
          )}
        </div>

        {/* Mode Segmented Pills */}
        <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-2xl border border-slate-200/80 overflow-x-auto no-scrollbar">
          {(["FIELDS", "INSTRUCTIONS", "DECLARATION", "PREVIEW"] as const).map((viewKey) => {
            const active = builderView === viewKey;
            const label =
              viewKey === "FIELDS"
                ? `Fields (${activeForm.questions.length})`
                : viewKey === "INSTRUCTIONS"
                ? "Instructions"
                : viewKey === "DECLARATION"
                ? "Declaration"
                : "Preview";
            return (
              <button
                key={viewKey}
                type="button"
                onClick={() => setBuilderView(viewKey)}
                className={`relative px-3.5 py-2 text-[11px] font-black uppercase tracking-wider rounded-xl transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  active ? (viewKey === "PREVIEW" ? "text-emerald-700" : "text-[#0F2547]") : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="builder-view-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 bg-white rounded-xl shadow-xs border border-slate-200/80"
                  />
                )}
                {viewKey === "PREVIEW" && <Play className="relative z-10 w-3 h-3" />}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Publish Action */}
        {isAdmin ? (
          <button
            type="button"
            onClick={onPublishForm}
            disabled={loading === "publish"}
            className="clay-btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Send className="w-3.5 h-3.5" /> {loading === "publish" ? "Saving..." : "Publish Live"}
          </button>
        ) : (
          <button
            type="button"
            onClick={onSubmitForReview}
            disabled={loading === "publish"}
            className="bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Send className="w-3.5 h-3.5" /> {loading === "publish" ? "Submitting..." : "Submit for Review"}
          </button>
        )}
      </div>

      {/* VIEW A: FORM FIELDS STUDIO */}
      {builderView === "FIELDS" && (
        <div className="flex flex-col lg:flex-row items-start gap-5 w-full">
          {/* LEFT TOOLBOX */}
          <div className="w-full lg:w-72 shrink-0 saas-card p-4 sm:p-5 space-y-5 lg:sticky lg:top-2">
            <div>
              <h4 className="text-[10px] font-black uppercase text-slate-400 mb-3 tracking-widest flex items-center gap-1.5">
                <LayoutPanelLeft className="w-3.5 h-3.5 text-blue-600" /> Form Properties
              </h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Form Title</label>
                  <input
                    type="text"
                    value={activeForm.title}
                    onChange={(e) => onUpdateActiveForm({ title: e.target.value })}
                    className="w-full bg-white border border-slate-200 text-xs font-bold px-3 py-2 rounded-xl outline-none focus:border-blue-500"
                    placeholder="Form Title"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={activeForm.description || ""}
                    onChange={(e) => onUpdateActiveForm({ description: e.target.value })}
                    className="w-full bg-white border border-slate-200 text-xs font-medium px-3 py-2 rounded-xl resize-none outline-none focus:border-blue-500"
                    placeholder="Shown on student portal cards..."
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Routing Mode</label>
                  {activeForm.isMaster ? (
                    <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/70 space-y-0.5">
                      <span className="text-[11px] font-black text-amber-800 flex items-center gap-1">
                        <PlugZap className="w-3.5 h-3.5 text-amber-600" /> Core Queue Pipeline
                      </span>
                      <p className="text-[10px] text-amber-700 font-medium">
                        Unplug in Live Portals to convert to standard intake.
                      </p>
                    </div>
                  ) : (
                    <select
                      value={activeForm.formMode}
                      onChange={(e) => onUpdateActiveForm({ formMode: e.target.value })}
                      className="w-full bg-white border border-slate-200 text-xs font-bold px-3 py-2 rounded-xl cursor-pointer outline-none"
                    >
                      <option value="EVENT">Event Registration</option>
                      <option value="NORMAL">Standard Submission</option>
                    </select>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" /> Schedule &amp; Seat Cap
              </h4>
              <div className="space-y-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Opens At (Optional)</label>
                  <input
                    type="datetime-local"
                    value={toDateTimeLocalValue(activeForm.opensAt)}
                    onChange={(e) => onUpdateActiveForm({ opensAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
                    className="w-full bg-white border border-slate-200 text-xs font-semibold px-2.5 py-1.5 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Deadline / Closes At</label>
                  <input
                    type="datetime-local"
                    value={toDateTimeLocalValue(activeForm.closesAt)}
                    onChange={(e) => onUpdateActiveForm({ closesAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
                    className="w-full bg-white border border-slate-200 text-xs font-semibold px-2.5 py-1.5 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                    <Users className="w-3 h-3 text-blue-600" /> Max Seat Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={activeForm.maxSubmissions ?? ""}
                    onChange={(e) => onUpdateActiveForm({ maxSubmissions: e.target.value ? Number(e.target.value) : null })}
                    placeholder="Unlimited seats"
                    className="w-full bg-white border border-slate-200 text-xs font-bold px-2.5 py-1.5 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <h4 className="text-[10px] font-black uppercase text-slate-400 mb-2.5 tracking-widest flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-emerald-600" /> Field Blocks
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-2 gap-2">
                {ELEMENT_PALETTE.map((el) => {
                  const Icon = el.icon;
                  return (
                    <button
                      key={el.type}
                      type="button"
                      onClick={() => onAddField(el.type)}
                      className="flex flex-col items-center justify-center p-2.5 bg-white hover:bg-blue-50/70 border border-slate-200/90 rounded-xl text-slate-700 hover:text-blue-700 hover:border-blue-300 transition-all gap-1.5 cursor-pointer active:scale-95"
                    >
                      <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${el.accent}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-extrabold">{el.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CENTER INTERACTIVE DRAG-AND-DROP CANVAS */}
          <div className="flex-1 min-w-0 space-y-3.5 w-full">
            <div className="saas-card p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase text-blue-600 tracking-wider">Drag &amp; Drop Canvas</span>
                <h3 className="text-base sm:text-lg font-black text-[#0F2547] truncate">{activeForm.title}</h3>
              </div>
              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full shrink-0">
                {activeForm.questions.length} Question(s)
              </span>
            </div>

            {activeForm.questions.length > 0 ? (
              <Reorder.Group
                axis="y"
                values={activeForm.questions}
                onReorder={onReorderFields}
                className="space-y-3"
              >
                {activeForm.questions.map((field, index) => {
                  const isSelected = activeFieldId === field.id;
                  return (
                    <Reorder.Item
                      key={field.id}
                      value={field}
                      onClick={() => selectFieldForEditing(field.id)}
                      className={`saas-card p-4 sm:p-5 transition-colors cursor-pointer group ${
                        isSelected
                          ? "border-blue-500 ring-2 ring-blue-500/15 bg-blue-50/15"
                          : "hover:border-blue-300"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex flex-col items-center gap-1 pt-0.5 text-slate-400 shrink-0 cursor-grab active:cursor-grabbing">
                          <GripVertical className="w-4 h-4 group-hover:text-blue-600 transition-colors" />
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            Q{index + 1}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div className="min-w-0">
                              <span className="text-xs sm:text-sm font-extrabold text-[#0F2547] block">
                                {field.fieldLabel || "Untitled Question"}{" "}
                                {field.isRequired && <span className="text-red-500">*</span>}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/70">
                                  {field.fieldType}
                                </span>
                                {field.isHighlighted && (
                                  <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                    Pinned
                                  </span>
                                )}
                                {field.isTopicField && (
                                  <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                                    Workflow Topic
                                  </span>
                                )}
                                {field.conditionalRule && (
                                  <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
                                    <GitBranch className="w-2.5 h-2.5" /> If {field.conditionalRule.dependsOnFieldLabel}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => selectFieldForEditing(field.id)}
                                className="lg:hidden px-2 py-1 text-[10px] font-black text-blue-700 bg-blue-50 border border-blue-200 rounded-lg"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => onMoveField(index, "up")}
                                disabled={index === 0}
                                title="Move Up"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onMoveField(index, "down")}
                                disabled={index === activeForm.questions.length - 1}
                                title="Move Down"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDuplicateField(field.id)}
                                title="Duplicate Question"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveField(field.id)}
                                title="Delete Question"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Crisp Field Mockup */}
                          {field.fieldType === "SECTION_HEADER" && (
                            <div className="w-full border-t-2 border-blue-200 pt-2 text-xs text-slate-500 font-semibold">
                              {field.placeholder || "Visual section divider shown above upcoming questions"}
                            </div>
                          )}
                          {(field.fieldType === "TEXT" || field.fieldType === "URL" || field.fieldType === "PHONE") && (
                            <div className="w-full bg-slate-50/90 border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-400 font-medium">
                              {field.placeholder || (field.fieldType === "URL" ? "https://..." : field.fieldType === "PHONE" ? "+91 98XXXXXXXX" : "Short text response")}
                            </div>
                          )}
                          {field.fieldType === "LONG_TEXT" && (
                            <div className="w-full bg-slate-50/90 border border-slate-200/80 rounded-xl px-3.5 py-3 text-xs text-slate-400 font-medium min-h-[56px]">
                              {field.placeholder || "Detailed paragraph response..."}
                            </div>
                          )}
                          {(field.fieldType === "DATE" || field.fieldType === "TIME") && (
                            <div className="w-full bg-slate-50/90 border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-500 font-medium flex items-center justify-between">
                              <span>{field.fieldType === "DATE" ? "DD / MM / YYYY" : "HH : MM AM/PM"}</span>
                              {field.fieldType === "DATE" ? <Calendar className="w-4 h-4 text-slate-400" /> : <Clock className="w-4 h-4 text-slate-400" />}
                            </div>
                          )}
                          {field.fieldType === "RATING" && (
                            <div className="flex items-center gap-1.5 py-1">
                              {Array.from({ length: field.maxLength === 10 ? 10 : 5 }).map((_, sIdx) => (
                                <Star key={sIdx} className="w-4 h-4 text-amber-400 fill-amber-100" />
                              ))}
                              <span className="text-[10px] font-bold text-slate-400 ml-1">(1–{field.maxLength === 10 ? 10 : 5})</span>
                            </div>
                          )}
                          {field.fieldType === "NUMBER" && (
                            <div className="w-full bg-slate-50/90 border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-400 font-medium">
                              {field.placeholder || "Numeric response"}
                            </div>
                          )}
                          {field.fieldType === "DROPDOWN" && (
                            <div className="w-full bg-slate-50/90 border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-500 font-medium flex justify-between items-center gap-2">
                              <span className="truncate">
                                {(field.options || [])
                                  .slice(0, 3)
                                  .map((o) => {
                                    const cap = field.optionLimits?.[o];
                                    return cap ? `${o} (Max ${cap})` : o;
                                  })
                                  .join(", ") || "Select an option..."}
                              </span>
                              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                            </div>
                          )}
                          {field.fieldType === "CHECKBOX" && (
                            <div className="flex flex-wrap gap-2">
                              {(Array.isArray(field.options) ? field.options : []).map((opt, i) => {
                                const cap = field.optionLimits?.[opt];
                                return (
                                  <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/80 rounded-lg text-xs font-semibold text-slate-600">
                                    <span className={`w-3 h-3 border border-slate-400 ${field.isMultiSelect ? "rounded-xs" : "rounded-full"}`} />
                                    {opt}
                                    {cap ? <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">Cap {cap}</span> : null}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          {field.fieldType === "FILE_UPLOAD" && (
                            <div className="w-full bg-emerald-50/40 border border-emerald-200/70 rounded-xl p-3 flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-600">Upload attachment</span>
                              <span className="text-[9px] font-black text-emerald-700 uppercase">
                                {(field.options || []).join(" ")} &bull; MAX {field.maxLength || 5}MB
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </Reorder.Item>
                  );
                })}
              </Reorder.Group>
            ) : (
              <div className="text-center py-14 saas-card border-2 border-dashed border-slate-300 text-slate-400 space-y-2">
                <MousePointerSquareDashed className="w-9 h-9 mx-auto opacity-50" />
                <p className="font-extrabold text-sm text-[#0F2547]">Form canvas is empty</p>
                <p className="text-xs text-slate-500">Pick a question block below or from the left panel to begin.</p>
              </div>
            )}

            {/* Quick Inline Add Bar */}
            <div className="saas-card p-3 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">Quick Add:</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {ELEMENT_PALETTE.map((el) => (
                  <button
                    key={el.type}
                    type="button"
                    onClick={() => onAddField(el.type)}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-slate-200/80 text-[11px] font-bold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    + {el.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT DESKTOP INSPECTOR */}
          <div className="hidden lg:block w-80 xl:w-96 shrink-0 saas-card p-5 space-y-4 lg:sticky lg:top-2">
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                <Settings className="w-4 h-4 text-blue-600" /> Field Inspector
              </h3>
              {activeField && (
                <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                  Editing
                </span>
              )}
            </div>
            {renderPropertiesContent()}
          </div>
        </div>
      )}

      {/* MOBILE SLIDE-UP FIELD PROPERTIES SHEET */}
      <AnimatePresence>
        {builderView === "FIELDS" && mobileSheetOpen && activeField && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Edit Field Properties"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileSheetOpen(false)}
            className="lg:hidden fixed inset-0 z-[120] bg-slate-900/45 backdrop-blur-xs flex items-end justify-center"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 max-h-[85vh] flex flex-col overflow-hidden"
            >
              <div className="pt-2.5 pb-2 px-5 border-b border-slate-100 flex flex-col items-center gap-2 shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-300" />
                <div className="w-full flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-[#0F2547] flex items-center gap-1.5">
                    <Settings className="w-4 h-4 text-blue-600" /> Edit Question
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    className="px-3 py-1 rounded-xl bg-blue-600 text-white text-xs font-black flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Done
                  </button>
                </div>
              </div>
              <div className="p-5 overflow-y-auto pb-8">{renderPropertiesContent()}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* VIEW B: INSTRUCTIONS BUILDER (WITH DRAG REORDERING) */}
      {builderView === "INSTRUCTIONS" && (
        <div className="space-y-5 w-full">
          <div className="saas-card p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer bg-white px-3.5 py-2 rounded-xl border border-slate-200/80">
                <input
                  type="checkbox"
                  checked={instructionData.isEnabled}
                  onChange={(e) => updateInstructionData(undefined, undefined, e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                />
                <span className="text-xs font-black uppercase tracking-wider text-[#0F2547]">Enable Instructions Step</span>
              </label>
              <div className="hidden sm:flex items-center gap-1.5 text-slate-500">
                <Palette className="w-4 h-4 text-blue-500" />
                <span className="text-xs font-black uppercase tracking-wider">Theme</span>
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              {(
                [
                  { id: "classic", label: "Porcelain SaaS", cls: currentTheme === "classic" ? "border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20" : "border-slate-200 bg-white text-slate-600" },
                  { id: "cyber", label: "Terminal Noir", cls: currentTheme === "cyber" ? "border-emerald-500 bg-slate-900 text-emerald-400 ring-2 ring-emerald-500/30" : "border-slate-200 bg-slate-900 text-slate-300" },
                  { id: "clay", label: "Sculpted Clay", cls: currentTheme === "clay" ? "border-blue-500 bg-[#eef2f6] text-blue-900 ring-2 ring-blue-400/30" : "border-slate-200 bg-[#eef2f6] text-slate-600" },
                  { id: "editorial", label: "Emerald Briefing", cls: currentTheme === "editorial" ? "border-emerald-600 bg-emerald-700 text-white ring-2 ring-emerald-500/30" : "border-emerald-200 bg-emerald-50 text-emerald-800" },
                  { id: "cobalt", label: "Cobalt Blueprint", cls: currentTheme === "cobalt" ? "border-indigo-600 bg-indigo-600 text-white ring-2 ring-indigo-500/30" : "border-indigo-200 bg-indigo-50 text-indigo-800" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateInstructionData(t.id)}
                  className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${t.cls}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start w-full">
            <div className="saas-card p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-base font-black text-[#0F2547]">Instruction Blocks</h3>
                <p className="text-[11px] text-slate-500 font-semibold">Drag handles to reorder guidelines cleanly.</p>
              </div>

              <Reorder.Group
                axis="y"
                values={currentBlocks}
                onReorder={(next) => updateInstructionData(undefined, next)}
                className="space-y-3"
              >
                {currentBlocks.map((block) => (
                  <Reorder.Item
                    key={block.id}
                    value={block}
                    className="flex items-start gap-2 bg-white border border-slate-200/90 rounded-2xl p-2.5 group"
                  >
                    <GripVertical className="w-4 h-4 text-slate-300 group-hover:text-blue-500 mt-2.5 shrink-0 cursor-grab active:cursor-grabbing" />
                    <div className="flex-1 min-w-0">
                      {block.type === "h3" && (
                        <div className="flex items-center gap-2">
                          <Heading className="w-4 h-4 text-blue-500 shrink-0" />
                          <input type="text" value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Section Heading..." className="w-full text-sm sm:text-base font-extrabold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-blue-500/30" />
                        </div>
                      )}
                      {block.type === "p" && (
                        <div className="flex items-start gap-2">
                          <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-2.5" />
                          <textarea value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Regular paragraph text..." rows={2} className="w-full text-xs sm:text-sm font-medium text-slate-600 bg-slate-50/70 border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-blue-500/30" />
                        </div>
                      )}
                      {block.type === "bullet" && (
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0 ml-1" />
                          <input type="text" value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Bullet point..." className="w-full text-xs sm:text-sm font-medium text-slate-600 bg-slate-50/70 border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-blue-500/30" />
                        </div>
                      )}
                      {block.type === "number" && (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black text-blue-600 bg-blue-100 w-5 h-5 flex items-center justify-center rounded-md shrink-0">#</span>
                          <input type="text" value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Numbered item..." className="w-full text-xs sm:text-sm font-medium text-slate-600 bg-slate-50/70 border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-blue-500/30" />
                        </div>
                      )}
                      {block.type === "alert" && (
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-2.5" />
                          <textarea value={block.content} onChange={(e) => updateInstructionBlock(block.id, e.target.value)} placeholder="Highlight alert box text..." rows={2} className="w-full text-xs sm:text-sm font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-amber-500/30" />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeInstructionBlock(block.id)}
                      aria-label="Remove block"
                      className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0 mt-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </Reorder.Item>
                ))}
              </Reorder.Group>

              <div className="pt-4 border-t border-slate-200 border-dashed">
                <p className="text-[10px] font-black uppercase text-slate-400 mb-2.5 text-center tracking-widest">Add Block</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => addInstructionBlock("h3")} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"><Heading className="w-3 h-3" /> Heading</button>
                  <button type="button" onClick={() => addInstructionBlock("p")} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"><Type className="w-3 h-3" /> Paragraph</button>
                  <button type="button" onClick={() => addInstructionBlock("bullet")} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"><List className="w-3 h-3" /> Bullet</button>
                  <button type="button" onClick={() => addInstructionBlock("number")} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[11px] font-bold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"><ListOrdered className="w-3 h-3" /> Number</button>
                  <button type="button" onClick={() => addInstructionBlock("alert")} className="px-3 py-1.5 bg-white hover:bg-blue-50 text-slate-600 hover:text-amber-700 text-[11px] font-bold rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer"><AlertTriangle className="w-3 h-3" /> Alert Box</button>
                </div>
              </div>
            </div>

            <div className="saas-card p-4 sm:p-5 space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <h3 className="text-xs font-black uppercase tracking-widest flex items-center gap-1.5 text-slate-500">
                  <Eye className="w-4 h-4 text-blue-600" /> Student View Live Sync
                </h3>
                <span className="px-2 py-0.5 text-[9px] font-black rounded-md bg-blue-50 border border-blue-200 text-blue-700">
                  {currentTheme.toUpperCase()}
                </span>
              </div>
              <InstructionThemeCard theme={currentTheme} blocks={currentBlocks} compact />
            </div>
          </div>
        </div>
      )}

      {/* VIEW C: DECLARATION */}
      {builderView === "DECLARATION" && (
        <div className="saas-card max-w-3xl mx-auto p-5 sm:p-8 space-y-5">
          <label className="flex items-center gap-3 cursor-pointer bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <input type="checkbox" checked={activeForm.hasDeclaration} onChange={(e) => onUpdateActiveForm({ hasDeclaration: e.target.checked })} className="w-5 h-5 text-amber-600 rounded border-slate-300 cursor-pointer" />
            <span className="text-sm font-extrabold text-[#0F2547]">Enable Official Declaration Checkpoint</span>
          </label>
          {activeForm.hasDeclaration && (
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-500 uppercase tracking-widest">Declaration Statement</label>
              <textarea value={activeForm.declarationText || ""} onChange={(e) => onUpdateActiveForm({ declarationText: e.target.value })} rows={5} className="w-full bg-white border border-slate-200 rounded-2xl p-4 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="I agree that the information provided..." />
            </div>
          )}
        </div>
      )}

      {/* VIEW D: RESPONSIVE STUDENT PORTAL PREVIEW */}
      {builderView === "PREVIEW" && (
        <div className="space-y-5 pb-12">
          <div className="flex items-center justify-center gap-2">
            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 p-1 rounded-2xl shadow-2xs">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${previewDevice === "desktop" ? "bg-[#0F2547] text-white" : "text-slate-600 hover:bg-slate-50"}`}
              >
                <Monitor className="w-3.5 h-3.5" /> Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${previewDevice === "mobile" ? "bg-[#0F2547] text-white" : "text-slate-600 hover:bg-slate-50"}`}
              >
                <Smartphone className="w-3.5 h-3.5" /> Mobile App
              </button>
            </div>
          </div>

          <div className={`mx-auto transition-all duration-300 space-y-5 ${previewDevice === "mobile" ? "max-w-[390px] bg-slate-900 p-3 rounded-[38px] shadow-2xl border-4 border-slate-800" : "max-w-4xl w-full"}`}>
            <div className={`${previewDevice === "mobile" ? "bg-[#F7F9FC] rounded-[28px] p-4 space-y-4 max-h-[75vh] overflow-y-auto no-scrollbar" : "space-y-5"}`}>
              {currentBlocks.length > 0 && instructionData.isEnabled && (
                <InstructionThemeCard theme={currentTheme} blocks={currentBlocks} compact />
              )}

              <div className="saas-card p-5 sm:p-8 space-y-5">
                <div className="border-b border-slate-200 pb-4">
                  <h2 className="text-xl sm:text-2xl font-black text-[#0F2547]">{activeForm.title}</h2>
                  <p className="text-xs text-slate-500 mt-1 font-medium">{activeForm.description}</p>
                </div>
                <div className="space-y-5">
                  {activeForm.questions.map((field, idx) => (
                    <div key={field.id || idx} className="space-y-1.5">
                      {field.fieldType === "SECTION_HEADER" ? (
                        <div className="pt-3 border-t border-slate-200">
                          <h4 className="text-sm font-black text-[#0F2547]">{field.fieldLabel}</h4>
                          {field.placeholder && <p className="text-xs text-slate-500 font-medium">{field.placeholder}</p>}
                        </div>
                      ) : (
                        <>
                          <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                            {field.fieldLabel} {field.isRequired && <span className="text-red-500">*</span>}
                          </label>
                          {(field.fieldType === "TEXT" || field.fieldType === "URL" || field.fieldType === "PHONE" || field.fieldType === "DATE" || field.fieldType === "TIME") && (
                            <input
                              type={field.fieldType === "DATE" ? "date" : field.fieldType === "TIME" ? "time" : field.fieldType === "URL" ? "url" : field.fieldType === "PHONE" ? "tel" : "text"}
                              disabled
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold opacity-80"
                              placeholder={field.placeholder || "Type your answer..."}
                            />
                          )}
                          {field.fieldType === "LONG_TEXT" && (
                            <textarea rows={3} disabled className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold opacity-80" placeholder={field.placeholder || "Write detailed response..."} />
                          )}
                          {field.fieldType === "RATING" && (
                            <div className="flex flex-wrap gap-1.5">
                              {Array.from({ length: field.maxLength === 10 ? 10 : 5 }).map((_, sIdx) => (
                                <span key={sIdx} className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-xs font-black text-slate-500 flex items-center justify-center">
                                  {sIdx + 1}
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                      {field.fieldType === "NUMBER" && <input type="number" disabled className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold opacity-80" placeholder={field.placeholder || `Max Length: ${field.maxLength || "Unlimited"}`} />}
                      {field.fieldType === "DROPDOWN" && <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold opacity-80 flex justify-between items-center"><span>Select an option...</span><ChevronDown className="w-4 h-4" /></div>}
                      {field.fieldType === "CHECKBOX" && (
                        <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          {(Array.isArray(field.options) ? field.options : []).map((opt, i) => (
                            <label key={i} className="flex items-center gap-2.5 opacity-80 cursor-not-allowed">
                              <div className={`w-4 h-4 border border-slate-300 bg-white ${field.isMultiSelect ? "rounded" : "rounded-full"}`} />
                              <span className="text-xs font-bold text-slate-700">{opt}</span>
                            </label>
                          ))}
                        </div>
                      )}
                      {field.fieldType === "FILE_UPLOAD" && (
                        <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-1 opacity-80">
                          <span className="text-xs font-bold text-slate-500">Upload file attachment</span>
                          <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">
                            {(field.options || []).join(", ")} &bull; MAX {field.maxLength || 5}MB
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                  {activeForm.hasDeclaration && (
                    <div className="mt-6 p-4 rounded-2xl bg-amber-50/80 border border-amber-200">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <label className="flex items-start gap-2">
                          <input type="checkbox" disabled className="mt-1 w-4 h-4 text-amber-600 rounded border-amber-300" />
                          <span className="text-xs font-medium text-slate-700 leading-relaxed">
                            <strong className="text-amber-800 font-extrabold block mb-0.5">Official Declaration:</strong>
                            {activeForm.declarationText}
                          </span>
                        </label>
                      </div>
                    </div>
                  )}
                  <div className="pt-3 border-t border-slate-200">
                    <button type="button" disabled className="clay-btn-primary w-full py-3.5 text-xs font-black uppercase tracking-wider opacity-60 cursor-not-allowed">
                      Submit Secure Application
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
