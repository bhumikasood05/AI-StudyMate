import { ChevronDown, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import type { Source } from "../api";

/** Shows exactly which document, page and passage an answer came from.
 *  Supports clicking inline [1], [2] badges to jump open the matching excerpt. */
export default function SourceList({
  sources,
  activeIndex,
  onSelect,
}: {
  sources: Source[];
  activeIndex?: number | null;
  onSelect?: (index: number | null) => void;
}) {
  const [internalOpen, setInternalOpen] = useState<number | null>(null);
  const open = activeIndex !== undefined ? activeIndex : internalOpen;

  useEffect(() => {
    if (activeIndex !== undefined && activeIndex !== null) {
      setInternalOpen(activeIndex);
    }
  }, [activeIndex]);

  if (!sources.length) return null;

  const toggle = (i: number) => {
    const next = open === i ? null : i;
    if (onSelect) onSelect(next);
    else setInternalOpen(next);
  };

  return (
    <div className="mt-4 border-t border-slate-200/70 pt-3 dark:border-white/10">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Verified sources ({sources.length})
        </span>
      </div>
      <ul className="space-y-2">
        {sources.map((s, i) => {
          const isOpen = open === i;
          return (
            <li
              key={`${s.chunk_id}-${i}`}
              className={`overflow-hidden rounded-xl border transition ${
                isOpen
                  ? "border-brand-400/70 bg-brand-50/50 shadow-sm dark:border-brand-400/40 dark:bg-brand-500/10"
                  : "border-slate-200/80 bg-slate-50/70 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20"
              }`}
            >
              <button
                onClick={() => toggle(i)}
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm"
                aria-expanded={isOpen}
              >
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md text-[11px] font-bold transition ${
                  isOpen
                    ? "bg-brand-600 text-white"
                    : "bg-brand-100 text-brand-700 dark:bg-brand-500/25 dark:text-brand-200"
                }`}>
                  {i + 1}
                </span>
                <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink dark:text-slate-100 sm:text-sm">
                  {s.filename}
                </span>
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-slate-200 dark:bg-white/10 dark:text-brand-200 dark:ring-white/10">
                  Page {s.page}
                </span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {isOpen && (
                <div className="fade-up border-t border-brand-200/60 bg-white/80 px-3.5 py-3 text-xs leading-relaxed text-slate-600 dark:border-brand-400/20 dark:bg-black/20 dark:text-slate-300 sm:text-sm">
                  {s.topic && (
                    <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-brand-600 dark:text-brand-300">
                      {s.topic}
                    </div>
                  )}
                  <span className="mr-1 font-serif text-base leading-none text-brand-500">“</span>
                  {s.excerpt}
                  <span className="ml-1 font-serif text-base leading-none text-brand-500">”</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
