import {
  ArrowLeft, Brain, CheckCircle2, FileText, Play, Plus, RotateCcw, Sparkles, Trash2, Trophy, XCircle,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type Quiz as QuizT, type QuizResult } from "../api";
import DocumentSelect from "../components/DocumentSelect";
import { Button, Card, EmptyState, ErrorBanner, Field, PageHeader, PageSkeleton, ProgressRing, formatDate, inputClass } from "../components/ui";
import { useStudy } from "../context/StudyContext";
import { useLoad } from "../hooks";

type View = { kind: "list" } | { kind: "take"; quiz: QuizT } | { kind: "result"; quiz: QuizT; result: QuizResult };

const PRESETS = [
  { label: "Quick check", sub: "3 MCQ", mcq: 3, short: 0 },
  { label: "Balanced", sub: "5 MCQ · 2 Short", mcq: 5, short: 2 },
  { label: "Exam drill", sub: "10 MCQ · 3 Short", mcq: 10, short: 3 },
];

export default function QuizPage() {
  const [view, setView] = useState<View>({ kind: "list" });
  if (view.kind === "take")
    return <Taking quiz={view.quiz} onCancel={() => setView({ kind: "list" })} onDone={(result) => setView({ kind: "result", quiz: view.quiz, result })} />;
  if (view.kind === "result")
    return <Results quiz={view.quiz} result={view.result} onRetake={() => setView({ kind: "take", quiz: view.quiz })} onBack={() => setView({ kind: "list" })} />;
  return <QuizList onStart={(quiz) => setView({ kind: "take", quiz })} />;
}

// ---------------------------------------------------------------- list + generator
function QuizList({ onStart }: { onStart: (q: QuizT) => void }) {
  const { toast } = useStudy();
  const { data: docs } = useLoad(api.documents);
  const { data: quizzes, loading, error, reload } = useLoad(api.quizzes);
  const [docId, setDocId] = useState<number | undefined>();
  const [topic, setTopic] = useState("");
  const [mcq, setMcq] = useState(5);
  const [short, setShort] = useState(2);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function generate() {
    setBusy(true);
    setErr("");
    try {
      const quiz = await api.generateQuiz({ document_id: docId, topic: topic.trim() || undefined, mcq_count: mcq, short_count: short });
      toast("Quiz ready—good luck!", "success");
      onStart(quiz);
    } catch (e) {
      setErr((e as Error).message);
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function open(id: number) {
    try {
      onStart(await api.quiz(id));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function remove(id: number) {
    if (!confirm("Delete this quiz and its history?")) return;
    await api.deleteQuiz(id).catch((e) => setErr(e.message));
    toast("Quiz deleted", "info");
    reload();
  }

  if (loading) return <PageSkeleton cards={3} />;

  if (docs && docs.length === 0) {
    return (
      <>
        <PageHeader eyebrow="Active recall" title="Quiz Center" subtitle="Test yourself with questions built from your own material." />
        <EmptyState
          icon={Brain}
          title="Upload a document to create quizzes"
          text="Quiz questions are generated directly from your PDFs, so upload at least one first."
          action={<Link to="/upload"><Button>Upload PDF</Button></Link>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Active recall"
        title="Quiz Center"
        subtitle="Every question is verified against your PDFs and links back to the exact page."
      />
      <ErrorBanner message={err || error} onRetry={error ? reload : undefined} />

      <Card className="mb-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink dark:text-white">
            <Plus className="h-5 w-5 text-brand-500" /> Build a quiz
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => {
              const active = mcq === p.mcq && short === p.short;
              return (
                <button
                  key={p.label}
                  onClick={() => {
                    setMcq(p.mcq);
                    setShort(p.short);
                  }}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                    active
                      ? "bg-brand-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700 dark:bg-white/[0.06] dark:text-slate-300"
                  }`}
                >
                  {p.label} · {p.sub}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Field label="Document"><DocumentSelect docs={docs ?? []} value={docId} onChange={setDocId} /></Field>
          <Field label="Topic (optional)">
            <input className={inputClass} placeholder="e.g. normalization, DNA" value={topic} onChange={(e) => setTopic(e.target.value)} />
          </Field>
          <Field label="Multiple choice">
            <input type="number" min={0} max={15} className={inputClass} value={mcq} onChange={(e) => setMcq(Math.max(0, Math.min(15, Number(e.target.value))))} />
          </Field>
          <Field label="Short answer">
            <input type="number" min={0} max={10} className={inputClass} value={short} onChange={(e) => setShort(Math.max(0, Math.min(10, Number(e.target.value))))} />
          </Field>
        </div>

        <Button className="mt-5" onClick={generate} loading={busy} disabled={mcq + short === 0}>
          <Play className="h-4 w-4" /> Generate & start quiz
        </Button>
      </Card>

      <h2 className="mb-3 text-lg font-extrabold text-ink dark:text-white">Your quizzes</h2>
      {!quizzes?.length ? (
        <EmptyState icon={Sparkles} title="No quizzes yet" text="Pick a preset above and hit Generate to test your knowledge." />
      ) : (
        <div className="space-y-3">
          {quizzes.map((q) => (
            <Card key={q.id} className="fade-up flex flex-wrap items-center gap-4 hover:border-brand-300/60">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                <Brain className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-extrabold text-ink dark:text-white">{q.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {q.question_count} questions · {formatDate(q.created_at)} · {q.attempts} attempt{q.attempts === 1 ? "" : "s"}
                </div>
              </div>
              {q.best_score !== null && (
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                  q.best_score >= 80
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : q.best_score >= 60
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                }`}>
                  Best: {q.best_score}%
                </span>
              )}
              <div className="flex gap-2">
                <Button onClick={() => open(q.id)}>{q.attempts ? "Retake" : "Start"}</Button>
                <Button variant="danger" onClick={() => remove(q.id)} aria-label="Delete quiz">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- taking a quiz
const LETTERS = ["A", "B", "C", "D", "E", "F"];

function Taking({ quiz, onCancel, onDone }: { quiz: QuizT; onCancel: () => void; onDone: (r: QuizResult) => void }) {
  const { recordStudyAction, toast } = useStudy();
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const answered = quiz.questions.filter((q) => (answers[q.id] ?? "").trim()).length;
  const pct = Math.round((answered / quiz.questions.length) * 100);

  async function submit() {
    const missing = quiz.questions.length - answered;
    if (missing && !confirm(`${missing} question(s) are unanswered and will count as wrong. Submit anyway?`)) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await api.submitQuiz(quiz.id, answers);
      recordStudyAction("quiz");
      toast(`Scored ${res.score}/${res.total} (${Math.round(res.percentage)}%)!`, res.percentage >= 60 ? "success" : "info");
      onDone(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button onClick={onCancel} className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-slate-500 transition hover:text-ink dark:text-slate-400 dark:hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to quizzes
      </button>
      <PageHeader title={quiz.title} subtitle={`${answered} of ${quiz.questions.length} answered (${pct}%)`} />

      <div className="sticky top-0 z-20 mb-6 rounded-2xl border border-slate-200/80 bg-white/90 p-3 backdrop-blur-md dark:border-white/10 dark:bg-[#14172a]/90">
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <ErrorBanner message={error} />

      <div className="space-y-5">
        {quiz.questions.map((q, i) => (
          <Card key={q.id} className="fade-up">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-brand-600 dark:text-brand-300">
                Question {i + 1} · {q.qtype === "mcq" ? "Multiple choice" : "Short answer"}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-300">
                {q.topic}
              </span>
            </div>
            <p className="mb-4 text-base font-bold leading-snug text-ink dark:text-white">{q.question}</p>
            {q.qtype === "mcq" ? (
              <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup">
                {q.options.map((o, oi) => {
                  const selected = answers[q.id] === o;
                  return (
                    <button
                      key={o}
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setAnswers({ ...answers, [q.id]: o })}
                      className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition ${
                        selected
                          ? "border-brand-500 bg-brand-50 font-semibold text-brand-800 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-500/20 dark:text-white"
                          : "border-slate-200 bg-white hover:border-brand-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.07]"
                      }`}
                    >
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-extrabold transition ${
                          selected
                            ? "bg-brand-600 text-white"
                            : "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300"
                        }`}
                      >
                        {LETTERS[oi] ?? oi + 1}
                      </span>
                      <span className="flex-1">{o}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <textarea
                className={inputClass}
                rows={3}
                placeholder="Type your answer in your own words..."
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
              />
            )}
          </Card>
        ))}
      </div>

      <div className="sticky bottom-4 mt-6 flex justify-end">
        <Button onClick={submit} loading={submitting} className="px-8 shadow-xl shadow-brand-600/30">
          <CheckCircle2 className="h-4 w-4" /> Submit quiz
        </Button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- results
function Results({ quiz, result, onRetake, onBack }: { quiz: QuizT; result: QuizResult; onRetake: () => void; onBack: () => void }) {
  const [filter, setFilter] = useState<"all" | "mistakes">("all");
  const pct = result.percentage;
  const tone = pct >= 80 ? "text-emerald-500" : pct >= 60 ? "text-amber-500" : "text-rose-500";
  const badge = pct >= 80 ? "Awesome job!" : pct >= 60 ? "Solid progress!" : "Keep practicing!";
  const message =
    pct >= 80
      ? "You really know this topic! Keep the streak going."
      : pct >= 60
        ? "Good effort—review the missed questions below to push past 80%."
        : "Every mistake shows what to focus on next. Check the source explanations below.";
  const mistakes = result.results.filter((r) => !r.is_correct).length;
  const shown = filter === "mistakes" ? result.results.filter((r) => !r.is_correct) : result.results;

  return (
    <>
      <button onClick={onBack} className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-slate-500 transition hover:text-ink dark:text-slate-400 dark:hover:text-white">
        <ArrowLeft className="h-4 w-4" /> All quizzes
      </button>

      <Card className="fade-up mb-7 flex flex-wrap items-center gap-6">
        <ProgressRing value={pct} size={136} stroke={12} colorClass={tone}>
          <div>
            <div className={`font-display text-3xl font-extrabold ${tone}`}>{Math.round(pct)}%</div>
            <div className="text-xs font-semibold text-slate-400">{result.score} / {result.total}</div>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
            <Trophy className="h-3.5 w-3.5" /> Quiz complete
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-ink dark:text-white sm:text-3xl">{badge}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-ink dark:text-slate-200">{quiz.title}</span> — {message}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={onRetake}><RotateCcw className="h-4 w-4" /> Retake quiz</Button>
            <Link to="/progress"><Button variant="secondary">View full progress</Button></Link>
          </div>
        </div>
      </Card>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-ink dark:text-white">Review your answers</h2>
        {mistakes > 0 && (
          <div className="flex gap-1.5">
            <button
              onClick={() => setFilter("all")}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === "all" ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:ring-white/10"
              }`}
            >
              All ({result.results.length})
            </button>
            <button
              onClick={() => setFilter("mistakes")}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === "mistakes" ? "bg-rose-600 text-white" : "bg-white text-rose-600 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30"
              }`}
            >
              Mistakes only ({mistakes})
            </button>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {shown.map((r, i) => (
          <Card key={r.question_id} className={`fade-up border-l-4 ${r.is_correct ? "border-l-emerald-500" : "border-l-rose-500"}`}>
            <div className="mb-2 flex items-start gap-2.5">
              {r.is_correct ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
              )}
              <p className="font-bold leading-snug text-ink dark:text-white">
                <span className="mr-1.5 text-slate-400">{i + 1}.</span>
                {r.question}
              </p>
            </div>
            <div className="ml-7 space-y-2 text-sm">
              <p>
                <span className="text-slate-500 dark:text-slate-400">Your answer: </span>
                <span className={r.is_correct ? "font-bold text-emerald-600 dark:text-emerald-400" : "font-bold text-rose-600 dark:text-rose-400"}>
                  {r.your_answer || "(no answer)"}
                </span>
              </p>
              {!r.is_correct && (
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Correct answer: </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{r.correct_answer}</span>
                </p>
              )}
              <p className="rounded-xl bg-slate-50 p-3 text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">
                <FileText className="mr-1.5 inline h-3.5 w-3.5 text-slate-400" />
                {r.explanation}
              </p>
              <p className="text-xs font-medium text-slate-400">Topic: {r.topic}</p>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
