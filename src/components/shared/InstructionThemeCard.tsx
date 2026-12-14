"use client";

import { AlertTriangle, FileText, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import { sanitizeHtmlContent } from "@/lib/sanitize";
import type { InstructionBlock, InstructionTheme } from "@/components/admin/forms/types";

interface InstructionThemeCardProps {
  theme: InstructionTheme;
  blocks: InstructionBlock[];
  title?: string;
  subtitle?: string;
  compact?: boolean;
  footer?: React.ReactNode;
}

export default function InstructionThemeCard({
  theme,
  blocks,
  title = "Official Program Guidelines",
  subtitle = "Please read these guidelines carefully before proceeding to the application.",
  compact = false,
  footer,
}: InstructionThemeCardProps) {
  let runningNum = 0;

  const isCyber = theme === "cyber";
  const isClay = theme === "clay";
  const isEditorial = theme === "editorial";
  const isCobalt = theme === "cobalt";

  const renderBlocks = () => {
    if (blocks.length === 0) {
      return (
        <div className={`text-center py-8 text-xs font-bold ${isCyber ? "text-emerald-700" : "text-slate-400"}`}>
          No instruction blocks added yet.
        </div>
      );
    }

    return (
      <div className={compact ? "space-y-4" : "space-y-5"}>
        {blocks.map((block) => {
          if (block.type === "h3") {
            return (
              <h3
                key={block.id}
                className={`text-base sm:text-xl font-extrabold pb-2.5 ${
                  isCyber
                    ? "text-emerald-400 border-b border-emerald-900/60"
                    : isClay
                    ? "text-blue-950 border-b-2 border-white"
                    : isEditorial
                    ? "text-emerald-950 border-b border-emerald-100"
                    : isCobalt
                    ? "text-indigo-950 border-b border-indigo-100"
                    : "text-[#0F2547] border-b border-slate-100"
                }`}
                dangerouslySetInnerHTML={{ __html: sanitizeHtmlContent(block.content || "Heading...") }}
              />
            );
          }
          if (block.type === "p") {
            return (
              <p
                key={block.id}
                className={`text-xs sm:text-sm leading-relaxed ${
                  isCyber
                    ? "text-emerald-100/80 font-medium"
                    : isClay
                    ? "text-slate-600 font-semibold"
                    : "text-slate-600 font-medium"
                }`}
                dangerouslySetInnerHTML={{ __html: sanitizeHtmlContent(block.content || "Paragraph text...") }}
              />
            );
          }
          if (block.type === "bullet") {
            return (
              <div key={block.id} className="flex gap-3 items-start pl-1">
                <div
                  className={`w-2 h-2 rounded-full shrink-0 mt-2 ${
                    isCyber
                      ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                      : isEditorial
                      ? "bg-emerald-600"
                      : isCobalt
                      ? "bg-indigo-600"
                      : "bg-blue-600"
                  }`}
                />
                <p
                  className={`text-xs sm:text-sm leading-relaxed ${
                    isCyber ? "text-emerald-100/85 font-medium" : "text-slate-700 font-medium"
                  }`}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtmlContent(block.content || "Bullet item...") }}
                />
              </div>
            );
          }
          if (block.type === "number") {
            runningNum++;
            return (
              <div key={block.id} className="flex gap-3 items-start">
                <div
                  className={`w-6 h-6 flex items-center justify-center shrink-0 font-black text-xs ${
                    isCyber
                      ? "rounded bg-emerald-950 text-emerald-400 border border-emerald-800"
                      : isClay
                      ? "rounded-xl bg-[#eef2f6] text-blue-700 shadow-[3px_3px_6px_#d1d9e2,-3px_-3px_6px_#ffffff] border border-white/60"
                      : isEditorial
                      ? "rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200"
                      : isCobalt
                      ? "rounded-lg bg-indigo-100 text-indigo-800 border border-indigo-200"
                      : "rounded-lg bg-blue-50 text-blue-700 border border-blue-100"
                  }`}
                >
                  {runningNum}
                </div>
                <p
                  className={`text-xs sm:text-sm leading-relaxed mt-0.5 ${
                    isCyber ? "text-emerald-100/85 font-medium" : "text-slate-700 font-medium"
                  }`}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtmlContent(block.content || "Numbered item...") }}
                />
              </div>
            );
          }
          if (block.type === "alert") {
            return (
              <div
                key={block.id}
                className={`p-4 flex gap-3 ${
                  isCyber
                    ? "bg-rose-950/30 border-l-2 border-rose-500 rounded-r-xl"
                    : isClay
                    ? "bg-[#eef2f6] shadow-[inset_5px_5px_10px_#d1d9e2,inset_-5px_-5px_10px_#ffffff] rounded-2xl border border-white/50"
                    : "bg-amber-50/90 rounded-2xl border border-amber-200"
                }`}
              >
                <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${isCyber ? "text-rose-400" : "text-amber-600"}`} />
                <p
                  className={`text-xs font-bold leading-relaxed ${
                    isCyber ? "text-rose-200" : "text-amber-900"
                  }`}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtmlContent(block.content || "Important notice...") }}
                />
              </div>
            );
          }
          return null;
        })}
      </div>
    );
  };

  if (isEditorial || isCobalt) {
    return (
      <div
        className={`rounded-[28px] overflow-hidden border shadow-lg bg-white ${
          isEditorial ? "border-emerald-200" : "border-indigo-200"
        }`}
      >
        <div
          className={`p-6 sm:p-8 text-white relative overflow-hidden ${
            isEditorial
              ? "bg-gradient-to-br from-emerald-700 via-teal-700 to-emerald-900"
              : "bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700"
          }`}
        >
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center shrink-0">
              {isEditorial ? <ShieldCheck className="w-6 h-6 text-emerald-100" /> : <Sparkles className="w-6 h-6 text-indigo-100" />}
            </div>
            <div>
              <span className="inline-block text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 mb-1.5">
                {isEditorial ? "Editorial Briefing" : "Cobalt Blueprint"}
              </span>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">{title}</h2>
              <p className="text-xs text-white/80 font-medium mt-1">{subtitle}</p>
            </div>
          </div>
        </div>
        <div className={compact ? "p-5 sm:p-6 space-y-5" : "p-6 sm:p-9 space-y-6"}>
          {renderBlocks()}
          {footer && <div className="pt-5 border-t border-slate-100">{footer}</div>}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`transition-all duration-300 relative overflow-hidden ${
        compact ? "p-5 sm:p-6 space-y-5" : "p-7 sm:p-10 space-y-6"
      } ${
        isCyber
          ? "bg-[#070B14] rounded-2xl border border-emerald-800/70 shadow-[0_12px_40px_rgba(16,185,129,0.12)] font-mono text-emerald-50"
          : isClay
          ? "bg-[#eef2f6] rounded-[36px] shadow-[10px_10px_22px_#d1d9e2,-10px_-10px_22px_#ffffff] border-2 border-white/80"
          : "bg-white rounded-[28px] border border-slate-200/90 shadow-md"
      }`}
    >
      <div
        className={`text-center pb-5 ${
          isCyber ? "border-b border-emerald-900/60" : isClay ? "border-b-2 border-white" : "border-b border-slate-100"
        }`}
      >
        <div
          className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center mb-3 ${
            isCyber
              ? "bg-emerald-950 text-emerald-400 border border-emerald-700/60"
              : isClay
              ? "bg-[#eef2f6] text-blue-700 shadow-[4px_4px_8px_#d1d9e2,-4px_-4px_8px_#ffffff]"
              : "bg-blue-50 text-blue-600 border border-blue-100"
          }`}
        >
          {isCyber ? <Terminal className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
        </div>
        <h2 className={`text-xl sm:text-2xl font-black ${isCyber ? "text-emerald-400" : isClay ? "text-blue-950" : "text-[#0F2547]"}`}>
          {title}
        </h2>
        <p className={`text-xs font-medium mt-1 ${isCyber ? "text-emerald-500/90" : "text-slate-500"}`}>{subtitle}</p>
      </div>

      {renderBlocks()}

      {footer && (
        <div className={`pt-5 ${isCyber ? "border-t border-emerald-900/60" : isClay ? "border-t-2 border-white" : "border-t border-slate-100"}`}>
          {footer}
        </div>
      )}
    </div>
  );
}
