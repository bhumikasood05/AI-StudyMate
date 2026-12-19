import {
  ArrowRight, BookOpen, Brain, CheckCircle2, FileText, Flame, Layers,
  MessageSquare, Sparkles, Target, TrendingUp, Upload,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { Button, Card, ErrorBanner, PageSkeleton, ProgressRing, StatCard, formatDate } from "../components/ui";
import { useStudy } from "../context/StudyContext";
import { useLoad } from "../hooks";

const ACTIONS = [
  {
    to: "/chat",
    label: "Ask a question",
    text: "Get cited answers with page numbers",
    icon: MessageSquare,
    accent: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  {
    to: "/learn",
    label: "Study notes",
    text: "Simple explanations & exam points",
    icon: BookOpen,
    accent: "bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white dark:bg-violet-500/15 dark:text-violet-300",
  },
  {
    to: "/quiz",
    label: "Take a quiz",
    text: "Test yourself & find weak spots",
    icon: Brain,
    accent: "bg-amber-50 text-amber-600 group-hover:bg-amber-500 group-hover:text-white dark:bg-amber-500/15 dark:text-amber-300",
  },
  {
    to: "/flashcards",
    label: "Flip flashcards",
    text: "Lock key terms into memory",
    icon: Layers,
    accent: "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300",
  },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function Dashboard() {
  const { data: d, loading, error, reload } = useLoad(api.dashboard);
  const { activity, dailyGoal, theme } = useStudy();

  if (loading) return <PageSkeleton />;
  if (error || !d) return <ErrorBanner message={error || "Could not load the dashboard."} onRetry={reload} />;

  const hasDocs = d.documents > 0;
  const goalPct = Math.min(100, Math.round((activity.points / dailyGoal) * 100));
  const dark = theme === "dark";

  const journey = [
    { label: "Upload notes", done: d.documents > 0, to: "/upload" },
    { label: "Ask a doubt", done: activity.points > 0, to: "/chat" },
    { label: "Take a quiz", done: d.quizzes_taken > 0, to: "/quiz" },
    { label: "Master cards", done: d.flashcards.learned > 0, to: "/flashcards" },
  ];

  return (
    <>
      {/* Hero Banner with Daily Goal Ring */}
      <div className="hero-mesh fade-up relative mb-7 overflow-hidden rounded-3xl p-6 text-white shadow-xl shadow-brand-600/20 sm:p-8">
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {greeting()} — ready to learn something new?
            </div>
            <h1 className="mt-3 text-2xl font-extrabold leading-tight sm:text-4xl">
              Turn your notes into real confidence.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-indigo-100 sm:text-base">
              Upload PDFs, ask doubts with verified page citations, practice quick quizzes, and remember more with flashcards.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/upload">
                <Button className="!bg-white !bg-none !text-brand-700 shadow-lg hover:!bg-indigo-50">
                  <Upload className="h-4 w-4" /> Upload PDF
                </Button>
              </Link>
              {hasDocs && (
                <Link to="/chat">
                  <Button variant="ghost" className="!text-white ring-1 ring-white/30 hover:!bg-white/15">
                    Ask AI about your notes <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              )}
            </div>
          </div>

          {/* Daily Goal Glass Card */}
          <div className="flex shrink-0 items-center gap-4 self-start rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md md:self-center">
            <ProgressRing value={goalPct} size={74} stroke={7} colorClass={goalPct >= 100 ? "text-emerald-300" : "text-white"}>
              <span className="font-display text-lg font-extrabold text-white">{goalPct}%</span>
            </ProgressRing>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-100">
                <Flame className="h-4 w-4 text-amber-300" /> Daily Goal
              </div>
              <div className="mt-0.5 font-display text-xl font-extrabold">
                {activity.points} / {dailyGoal} XP
              </div>
              <div className="text-xs text-indigo-100">
                {goalPct >= 100 ? "Goal crushed today!" : `${activity.streak || 0} day study streak`}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Study Journey Stepper */}
      <Card className="fade-up mb-7 !p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Your study flow</span>
          <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
            {journey.filter((j) => j.done).length}/{journey.length} steps started
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {journey.map((step, i) => (
            <Link
              key={step.label}
              to={step.to}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                step.done
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200"
                  : "border-slate-200/80 bg-slate-50/60 text-slate-600 hover:border-brand-300 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-[11px] font-bold text-slate-500 ring-1 ring-slate-200 dark:bg-white/10 dark:text-slate-300 dark:ring-white/15">
                  {i + 1}
                </span>
              )}
              <span className="truncate">{step.label}</span>
            </Link>
          ))}
        </div>
      </Card>

      {/* Stat Cards */}
      <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FileText} label="Documents" value={d.documents} hint={`${d.pages} pages indexed`} />
        <StatCard icon={Target} label="Quizzes taken" value={d.quizzes_taken} tone="amber" hint={d.quizzes_taken ? "Keep testing yourself" : "Try your first quiz"} />
        <StatCard icon={TrendingUp} label="Average score" value={d.quizzes_taken ? `${d.average_score}%` : "—"} tone="emerald" />
        <StatCard
          icon={Layers}
          label="Cards mastered"
          value={`${d.flashcards.learned}/${d.flashcards.total}`}
          tone="rose"
          hint={d.flashcards.revise ? `${d.flashcards.revise} need revision` : "Create a deck"}
        />
      </div>

      {/* Quick Actions */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-ink dark:text-white">Pick how you want to study</h2>
      </div>
      <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ACTIONS.map(({ to, label, text, icon: Icon, accent }) => (
          <Link
            key={to}
            to={to}
            className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-brand-400/50 hover:shadow-lg dark:border-white/[0.08] dark:bg-[#14172a] dark:hover:border-brand-400/40"
          >
            <div className={`mb-3.5 grid h-11 w-11 place-items-center rounded-2xl transition ${accent}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="flex items-center justify-between font-bold text-ink dark:text-white">
              <span>{label}</span>
              <ArrowRight className="h-4 w-4 -translate-x-1 text-slate-300 opacity-0 transition group-hover:translate-x-0 group-hover:text-brand-500 group-hover:opacity-100" />
            </div>
            <div className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</div>
          </Link>
        ))}
      </div>

      {/* Charts + Focus + Recent Docs */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-extrabold text-ink dark:text-white">Recent quiz scores</h2>
            <Link to="/progress" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-400">
              Full progress →
            </Link>
          </div>
          {d.history.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-white/10">
              <Brain className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Take a short quiz to unlock your score trend chart.</p>
              <Link to="/quiz" className="mt-3">
                <Button variant="secondary" className="!py-1.5 !text-xs">Start a quick quiz</Button>
              </Link>
            </div>
          ) : (
            <div className="h-52" role="img" aria-label="Area chart of recent quiz scores">
              <ResponsiveContainer>
                <AreaChart data={d.history.map((h, i) => ({ name: `#${i + 1}`, score: h.percentage, title: h.quiz_title }))} margin={{ left: -20, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="dashGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={dark ? 0.5 : 0.35} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={dark ? "rgba(255,255,255,0.08)" : "#e2e8f0"} vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} stroke={dark ? "#94a3b8" : "#64748b"} />
                  <YAxis domain={[0, 100]} tickLine={false} axisLine={false} fontSize={12} unit="%" stroke={dark ? "#94a3b8" : "#64748b"} />
                  <Tooltip
                    formatter={(v) => [`${v}%`, "Score"]}
                    labelFormatter={(_, pl) => pl?.[0]?.payload?.title ?? ""}
                    contentStyle={{
                      background: dark ? "#1e2238" : "#ffffff",
                      border: dark ? "1px solid rgba(255,255,255,0.1)" : "1px solid #e2e8f0",
                      borderRadius: "12px",
                      color: dark ? "#f1f5f9" : "#171732",
                    }}
                  />
                  <Area type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={3} fill="url(#dashGrad)" activeDot={{ r: 6 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 font-extrabold text-ink dark:text-white">Study tips for you</h2>
          {d.recommendations.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Upload a document to unlock personalized recommendations.</p>
          ) : (
            <ul className="space-y-2.5">
              {d.recommendations.map((r) => (
                <li
                  key={r}
                  className="rounded-xl border border-amber-200/70 bg-amber-50/80 p-3 text-sm leading-relaxed text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100"
                >
                  {r}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-extrabold text-ink dark:text-white">Recent documents</h2>
            <Link to="/library" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-400">
              View library →
            </Link>
          </div>
          {!hasDocs ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No documents yet. <Link to="/upload" className="font-semibold text-brand-600 dark:text-brand-400">Upload your first PDF</Link>.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {d.recent_documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3 transition hover:border-brand-300/60 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-500 dark:bg-rose-500/15 dark:text-rose-300">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-ink dark:text-white">{doc.filename}</div>
                    <div className="text-xs text-slate-400">{doc.page_count} pages · {formatDate(doc.uploaded_at)}</div>
                  </div>
                  <Link to={`/chat?doc=${doc.id}`}>
                    <Button variant="secondary" className="!px-3 !py-1.5 !text-xs">Ask</Button>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
