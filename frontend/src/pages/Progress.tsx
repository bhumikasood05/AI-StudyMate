import { AlertTriangle, BarChart3, CheckCircle2, Lightbulb, Target, TrendingUp, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { Button, Card, EmptyState, ErrorBanner, PageHeader, PageSkeleton, StatCard, formatDate } from "../components/ui";
import { useStudy } from "../context/StudyContext";
import { useLoad } from "../hooks";

export const statusColor = (acc: number) => (acc >= 85 ? "#10b981" : acc >= 60 ? "#f59e0b" : "#f43f5e");

export default function ProgressPage() {
  const { theme } = useStudy();
  const { data: p, loading, error, reload } = useLoad(api.progress);
  const dark = theme === "dark";

  if (loading) return <PageSkeleton />;
  if (error || !p) return <ErrorBanner message={error || "Could not load progress."} onRetry={reload} />;

  const tooltipStyle = {
    background: dark ? "#1e2238" : "#ffffff",
    border: dark ? "1px solid rgba(255,255,255,0.1)" : "1px solid #e2e8f0",
    borderRadius: "12px",
    color: dark ? "#f1f5f9" : "#171732",
  };
  const gridColor = dark ? "rgba(255,255,255,0.08)" : "#e2e8f0";
  const axisColor = dark ? "#94a3b8" : "#64748b";

  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Learning Progress"
        subtitle="Track your score growth, spot weak chapters early, and focus where it matters most."
      />

      {p.quizzes_taken === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="Your progress chart is waiting"
          text="Complete your first quiz and we'll map out your accuracy, score trend, and weak topics automatically."
          action={<Link to="/quiz"><Button>Go to Quiz Center</Button></Link>}
        />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={Target} label="Quizzes taken" value={p.quizzes_taken} />
            <StatCard icon={TrendingUp} label="Average score" value={`${p.average_score}%`} tone="emerald" />
            <StatCard icon={Trophy} label="Best score" value={`${p.best_score}%`} tone="amber" />
            <StatCard
              icon={AlertTriangle}
              label="Weak topics"
              value={p.weak_topics.length}
              tone={p.weak_topics.length ? "rose" : "emerald"}
              hint={p.weak_topics.length ? "Needs practice" : "You're crushing it"}
            />
          </div>

          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-4 font-extrabold text-ink dark:text-white">Score history</h2>
              <div className="h-64" role="img" aria-label="Line chart of quiz scores over time">
                <ResponsiveContainer>
                  <LineChart data={p.history.map((h, i) => ({ name: `#${i + 1}`, score: h.percentage, title: h.quiz_title }))} margin={{ left: -20, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} stroke={axisColor} />
                    <YAxis domain={[0, 100]} tickLine={false} axisLine={false} fontSize={12} unit="%" stroke={axisColor} />
                    <Tooltip formatter={(v) => [`${v}%`, "Score"]} labelFormatter={(_, pl) => pl?.[0]?.payload?.title ?? ""} contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={3} dot={{ r: 4, fill: "#6366f1" }} activeDot={{ r: 7 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <h2 className="mb-4 font-extrabold text-ink dark:text-white">Topic mastery</h2>
              <div className="h-64" role="img" aria-label="Bar chart of accuracy per topic">
                <ResponsiveContainer>
                  <BarChart data={p.topics} layout="vertical" margin={{ left: 10, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tickLine={false} axisLine={false} fontSize={12} unit="%" stroke={axisColor} />
                    <YAxis type="category" dataKey="topic" width={115} tickLine={false} axisLine={false} fontSize={12} stroke={axisColor} />
                    <Tooltip formatter={(v, _n, item) => [`${v}% (${item.payload.correct}/${item.payload.total})`, "Accuracy"]} contentStyle={tooltipStyle} />
                    <Bar dataKey="accuracy" radius={[0, 8, 8, 0]} barSize={18}>
                      {p.topics.map((t) => <Cell key={t.topic} fill={statusColor(t.accuracy)} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-500" />Weak (&lt;60%)</span>
                <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber-500" />Improving</span>
                <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500" />Strong (85%+)</span>
              </div>
            </Card>
          </div>

          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 flex items-center gap-2 font-extrabold text-ink dark:text-white">
                <Lightbulb className="h-5 w-5 text-amber-500" /> Recommended next steps
              </h2>
              <ul className="space-y-2.5">
                {p.recommendations.map((r) => (
                  <li key={r} className="flex gap-2.5 rounded-xl border border-amber-200/70 bg-amber-50/80 p-3 text-sm text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    {r}
                  </li>
                ))}
              </ul>
              {p.weak_topics.length > 0 && (
                <Link to="/quiz" className="mt-4 inline-block"><Button>Practice weak topics</Button></Link>
              )}
            </Card>

            <Card>
              <h2 className="mb-3 font-extrabold text-ink dark:text-white">Flashcard breakdown</h2>
              {p.flashcards.total === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No flashcards yet. <Link className="font-semibold text-brand-600 dark:text-brand-400" to="/flashcards">Create a deck</Link>.
                </p>
              ) : (
                <div className="space-y-4">
                  {([
                    ["Mastered", p.flashcards.learned, "from-emerald-400 to-teal-500"],
                    ["Needs revision", p.flashcards.revise, "from-amber-400 to-orange-500"],
                    ["Not reviewed", p.flashcards.new, "from-slate-300 to-slate-400"],
                  ] as const).map(([label, n, grad]) => (
                    <div key={label}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="font-medium text-slate-600 dark:text-slate-300">{label}</span>
                        <span className="font-bold text-ink dark:text-white">{n}</span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                        <div className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${grad}`} style={{ width: `${(n / p.flashcards.total) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-extrabold text-ink dark:text-white">Quiz history</h2>
              <ul className="divide-y divide-slate-100 dark:divide-white/10">
                {[...p.history].reverse().slice(0, 8).map((h) => (
                  <li key={h.attempt_id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-bold text-ink dark:text-white">{h.quiz_title}</div>
                      <div className="text-xs text-slate-400">{formatDate(h.date)}</div>
                    </div>
                    <span className="shrink-0 rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: statusColor(h.percentage) }}>
                      {h.score}/{h.total} · {Math.round(h.percentage)}%
                    </span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <h2 className="mb-3 font-extrabold text-ink dark:text-white">Recent mistakes</h2>
              {p.recent_mistakes.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No mistakes recorded yet. Awesome!</p>
              ) : (
                <ul className="space-y-3">
                  {p.recent_mistakes.slice(0, 5).map((m, i) => (
                    <li key={i} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 text-sm dark:border-white/10 dark:bg-white/[0.04]">
                      <div className="font-bold text-ink dark:text-white">{m.question}</div>
                      <div className="mt-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">You: {m.your_answer || "(blank)"}</div>
                      <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Correct: {m.correct_answer}</div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
