import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useStudy } from "../context/StudyContext";

const PRESETS = [
  { label: "25m", seconds: 25 * 60, name: "Focus" },
  { label: "15m", seconds: 15 * 60, name: "Sprint" },
  { label: "5m", seconds: 5 * 60, name: "Break" },
];

export default function FocusTimer({ compact = false }: { compact?: boolean }) {
  const { toast } = useStudy();
  const [presetIdx, setPresetIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PRESETS[0].seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          toast(`${PRESETS[presetIdx].name} session complete! Great work.`, "success");
          return PRESETS[presetIdx].seconds;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, presetIdx, toast]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const pct = 100 - (secondsLeft / PRESETS[presetIdx].seconds) * 100;

  const choose = (idx: number) => {
    setPresetIdx(idx);
    setSecondsLeft(PRESETS[idx].seconds);
    setRunning(false);
  };

  if (compact) {
    return (
      <button
        onClick={() => setRunning((r) => !r)}
        title={`Focus timer (${PRESETS[presetIdx].name}): ${mins}:${secs} — click to ${running ? "pause" : "start"}`}
        className={`flex w-full cursor-pointer flex-col items-center gap-1 rounded-xl p-2 text-[10px] font-bold transition ${
          running
            ? "bg-brand-600 text-white"
            : "bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700 dark:bg-white/[0.06] dark:text-slate-300"
        }`}
      >
        <Timer className="h-4 w-4" />
        <span>{mins}:{secs}</span>
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-brand-50/70 to-violet-50/70 p-3 dark:border-white/10 dark:from-brand-500/10 dark:to-violet-500/10">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">
          <Timer className="h-3.5 w-3.5" /> {PRESETS[presetIdx].name} timer
        </span>
        <div className="flex gap-1">
          {PRESETS.map((p, i) => (
            <button
              key={p.label}
              onClick={() => choose(i)}
              className={`cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-bold transition ${
                presetIdx === i
                  ? "bg-brand-600 text-white"
                  : "text-slate-500 hover:bg-white/70 dark:text-slate-400 dark:hover:bg-white/10"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-2xl font-extrabold tabular-nums text-ink dark:text-white">
          {mins}:{secs}
        </span>
        <div className="flex gap-1.5">
          <button
            onClick={() => setRunning((r) => !r)}
            aria-label={running ? "Pause timer" : "Start timer"}
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl bg-brand-600 text-white shadow-sm transition hover:bg-brand-700"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
          </button>
          <button
            onClick={() => {
              setRunning(false);
              setSecondsLeft(PRESETS[presetIdx].seconds);
            }}
            aria-label="Reset timer"
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl bg-white/80 text-slate-600 transition hover:bg-white dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/70 dark:bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
