import {
  BarChart3, BookOpen, Brain, FileText, FileUp, Layers, LayoutDashboard,
  Library, MessageSquare, Moon, Search, Sun, X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, type Doc } from "../api";
import { useStudy } from "../context/StudyContext";
import { Kbd } from "./ui";

interface Item {
  id: string;
  label: string;
  hint: string;
  icon: typeof LayoutDashboard;
  group: string;
  action: () => void;
}

export default function CommandPalette() {
  const { commandOpen, setCommandOpen, theme, toggleTheme } = useStudy();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [docs, setDocs] = useState<Doc[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!commandOpen) return;
    setQuery("");
    setActive(0);
    setTimeout(() => inputRef.current?.focus(), 20);
    api.documents().then(setDocs).catch(() => setDocs([]));
  }, [commandOpen]);

  const items = useMemo<Item[]>(() => {
    const go = (path: string) => () => {
      navigate(path);
      setCommandOpen(false);
    };
    const base: Item[] = [
      { id: "dash", label: "Dashboard", hint: "Overview & daily study goal", icon: LayoutDashboard, group: "Navigate", action: go("/") },
      { id: "chat", label: "Ask Document Chat", hint: "Cited Q&A from your PDFs", icon: MessageSquare, group: "Navigate", action: go("/chat") },
      { id: "learn", label: "Learning Companion", hint: "Simple explanations & notes", icon: BookOpen, group: "Navigate", action: go("/learn") },
      { id: "quiz", label: "Quiz Center", hint: "Practice & test yourself", icon: Brain, group: "Navigate", action: go("/quiz") },
      { id: "flash", label: "Flashcards", hint: "Flip & memorize", icon: Layers, group: "Navigate", action: go("/flashcards") },
      { id: "prog", label: "Learning Progress", hint: "Scores & weak topics", icon: BarChart3, group: "Navigate", action: go("/progress") },
      { id: "lib", label: "Document Library", hint: "Browse uploaded PDFs", icon: Library, group: "Navigate", action: go("/library") },
      { id: "up", label: "Upload a PDF", hint: "Add new study notes", icon: FileUp, group: "Quick actions", action: go("/upload") },
      {
        id: "theme",
        label: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        hint: "Toggle comfortable reading theme",
        icon: theme === "dark" ? Sun : Moon,
        group: "Preferences",
        action: () => {
          toggleTheme();
          setCommandOpen(false);
        },
      },
    ];
    const docItems: Item[] = docs.map((d) => ({
      id: `doc-${d.id}`,
      label: d.filename,
      hint: `${d.page_count} pages · Open in Chat`,
      icon: FileText,
      group: "Your PDFs",
      action: go(`/chat?doc=${d.id}`),
    }));
    const all = [...base, ...docItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((it) => it.label.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q));
  }, [docs, navigate, query, setCommandOpen, theme, toggleTheme]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!commandOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCommandOpen(false);
      else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((a) => (items.length ? (a + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => (items.length ? (a - 1 + items.length) % items.length : 0));
      } else if (e.key === "Enter" && items[active]) {
        e.preventDefault();
        items[active].action();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandOpen, items, active, setCommandOpen]);

  if (!commandOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={() => setCommandOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
    >
      <div
        className="pop-in w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-white/10 dark:bg-[#14172a]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-white/10">
          <Search className="h-5 w-5 text-brand-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, PDF, or action..."
            className="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-slate-400 dark:text-white"
          />
          <button
            onClick={() => setCommandOpen(false)}
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <li className="py-10 text-center text-sm text-slate-400">No matches found for “{query}”.</li>
          ) : (
            items.map((it, idx) => {
              const Icon = it.icon;
              const isSelected = idx === active;
              return (
                <li key={it.id}>
                  <button
                    onMouseEnter={() => setActive(idx)}
                    onClick={it.action}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      isSelected
                        ? "bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200"
                        : "text-ink hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <div
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                        isSelected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{it.label}</div>
                      <div className="truncate text-xs text-slate-400">{it.hint}</div>
                    </div>
                    <span className="hidden text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:inline">{it.group}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-400 dark:border-white/10 dark:bg-black/20">
          <span className="flex items-center gap-2">
            <Kbd>↑</Kbd><Kbd>↓</Kbd> navigate <Kbd>↵</Kbd> open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}
