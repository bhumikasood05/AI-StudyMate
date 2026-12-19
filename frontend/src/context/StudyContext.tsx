import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

/* ---------------- Theme (Light / Dark study mode) ---------------- */
type Theme = "light" | "dark";
const THEME_KEY = "studymate_theme";

/* ---------------- Daily Study Activity (localStorage) ---------------- */
export type StudyActionType = "chat" | "learn" | "quiz" | "flashcard" | "upload";
interface DailyActivity {
  date: string; // YYYY-MM-DD
  points: number;
  streak: number;
  lastActiveDate: string;
}

const ACTIVITY_KEY = "studymate_activity";
const DAILY_GOAL = 10; // points per day (e.g., 10 actions)
const ACTION_POINTS: Record<StudyActionType, number> = {
  chat: 1,
  learn: 2,
  quiz: 4,
  flashcard: 1,
  upload: 3,
};

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesterdayISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function loadActivity(): DailyActivity {
  const today = todayISO();
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyActivity;
      if (parsed.date === today) return parsed;
      const keptStreak = parsed.lastActiveDate === yesterdayISO() ? parsed.streak : 0;
      return { date: today, points: 0, streak: keptStreak, lastActiveDate: parsed.lastActiveDate };
    }
  } catch {
    /* ignore corrupt storage */
  }
  return { date: today, points: 0, streak: 0, lastActiveDate: "" };
}

/* ---------------- Toasts ---------------- */
type ToastTone = "success" | "error" | "info";
interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

interface AppCtx {
  theme: Theme;
  toggleTheme: () => void;
  activity: DailyActivity;
  dailyGoal: number;
  recordStudyAction: (type: StudyActionType) => void;
  toast: (message: string, tone?: ToastTone) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

const StudyContext = createContext<AppCtx | null>(null);

export function StudyProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") return saved;
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  const [activity, setActivity] = useState<DailyActivity>(loadActivity);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleTheme = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);

  const toast = useCallback((message: string, tone: ToastTone = "success") => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((list) => list.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const recordStudyAction = useCallback((type: StudyActionType) => {
    const today = todayISO();
    setActivity((prev) => {
      const basePoints = prev.date === today ? prev.points : 0;
      const nextPoints = basePoints + ACTION_POINTS[type];
      const nextStreak =
        prev.lastActiveDate === today
          ? Math.max(1, prev.streak)
          : prev.lastActiveDate === yesterdayISO()
            ? prev.streak + 1
            : 1;
      const next: DailyActivity = { date: today, points: nextPoints, streak: nextStreak, lastActiveDate: today };
      try {
        localStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      if (basePoints < DAILY_GOAL && nextPoints >= DAILY_GOAL) {
        toast("Daily study goal complete! Amazing focus!", "success");
      }
      return next;
    });
  }, [toast]);

  const value = useMemo<AppCtx>(
    () => ({ theme, toggleTheme, activity, dailyGoal: DAILY_GOAL, recordStudyAction, toast, commandOpen, setCommandOpen }),
    [theme, toggleTheme, activity, recordStudyAction, toast, commandOpen],
  );

  return (
    <StudyContext.Provider value={value}>
      {children}
      {/* Toast Stack */}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2" aria-live="polite">
        {toasts.map((t) => {
          const styles = {
            success: "border-emerald-200/80 bg-white/95 text-emerald-900 dark:border-emerald-500/30 dark:bg-slate-900/95 dark:text-emerald-200",
            error: "border-rose-200/80 bg-white/95 text-rose-900 dark:border-rose-500/30 dark:bg-slate-900/95 dark:text-rose-200",
            info: "border-brand-200/80 bg-white/95 text-ink dark:border-brand-500/30 dark:bg-slate-900/95 dark:text-slate-100",
          }[t.tone];
          const Icon = t.tone === "success" ? CheckCircle2 : t.tone === "error" ? AlertCircle : Info;
          const iconColor = t.tone === "success" ? "text-emerald-500" : t.tone === "error" ? "text-rose-500" : "text-brand-500";
          return (
            <div
              key={t.id}
              className={`toast-in pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-xl backdrop-blur-md ${styles}`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
              <span className="flex-1">{t.message}</span>
              <button
                onClick={() => setToasts((l) => l.filter((x) => x.id !== t.id))}
                className="rounded-lg p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </StudyContext.Provider>
  );
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error("useStudy must be used inside StudyProvider");
  return ctx;
}
