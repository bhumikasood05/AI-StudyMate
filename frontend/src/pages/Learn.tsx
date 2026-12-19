import { BookOpen, Check, Clock, Copy, Lightbulb, ListChecks, NotebookPen, Sparkles, Target } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Link } from "react-router-dom";
import { api, type LearnMode, type LearnResult } from "../api";
import DocumentSelect from "../components/DocumentSelect";
import SourceList from "../components/SourceList";
import { Button, Card, EmptyState, ErrorBanner, Field, PageHeader, SkeletonBlock, inputClass } from "../components/ui";
import { useStudy } from "../context/StudyContext";
import { useLoad } from "../hooks";

const MODES: { id: LearnMode; label: string; icon: typeof BookOpen; hint: string; color: string }[] = [
  { id: "explain", label: "Explain simply", icon: Lightbulb, hint: "Plain language + examples", color: "text-amber-500 bg-amber-50 dark:bg-amber-500/15" },
  { id: "summary", label: "Summary", icon: BookOpen, hint: "The big picture in bullets", color: "text-indigo-500 bg-indigo-50 dark:bg-indigo-500/15" },
  { id: "definitions", label: "Key definitions", icon: ListChecks, hint: "Important terms to know", color: "text-emerald-500 bg-emerald-50 dark:bg-emerald-500/15" },
  { id: "revision", label: "Revision notes", icon: NotebookPen, hint: "Fast last-minute sheet", color: "text-violet-500 bg-violet-50 dark:bg-violet-500/15" },
  { id: "exam", label: "Exam points", icon: Target, hint: "High-yield takeaways", color: "text-rose-500 bg-rose-50 dark:bg-rose-500/15" },
];

export default function Learn() {
  const { recordStudyAction, toast } = useStudy();
  const { data: docs } = useLoad(api.documents);
  const [docId, setDocId] = useState<number | undefined>();
  const { data: topics } = useLoad(() => api.topics(docId), [docId]);
  const [topic, setTopic] = useState("");
  const [mode, setMode] = useState<LearnMode>("explain");
  const [result, setResult] = useState<LearnResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function run(nextMode = mode, nextTopic = topic) {
    setMode(nextMode);
    setTopic(nextTopic);
    setLoading(true);
    setError("");
    try {
      const res = await api.learn(nextMode, nextTopic, docId);
      setResult(res);
      if (res.answerable) recordStudyAction("learn");
    } catch (e) {
      setError((e as Error).message);
      toast((e as Error).message, "error");
    } finally {
      setLoading(false);
    }
  }

  function copyNotes() {
    if (!result) return;
    navigator.clipboard?.writeText(result.content).then(() => {
      setCopied(true);
      toast("Study notes copied!", "success");
      setTimeout(() => setCopied(false), 1800);
    });
  }

  const readMins = result ? Math.max(1, Math.round(result.content.split(/\s+/).length / 180)) : 0;

  if (docs && docs.length === 0) {
    return (
      <>
        <PageHeader eyebrow="Learning companion" title="Study Notes" subtitle="Simple explanations, summaries, and revision notes from your own material." />
        <EmptyState
          icon={BookOpen}
          title="Nothing to study yet"
          text="Upload a PDF first and come back to generate easy explanations and exam notes."
          action={<Link to="/upload"><Button>Upload PDF</Button></Link>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Learning companion"
        title="Study Notes"
        subtitle="Pick a topic and learning style. Every line stays grounded in your uploaded PDFs."
      />
      <ErrorBanner message={error} />

      <div className="grid gap-6 lg:grid-cols-[350px_1fr]">
        <Card className="h-fit space-y-5">
          <Field label="Document">
            <DocumentSelect docs={docs ?? []} value={docId} onChange={setDocId} />
          </Field>

          <Field label="Topic (leave blank for full doc)">
            <input
              className={inputClass}
              placeholder="e.g. normalization, photosynthesis..."
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && run()}
            />
          </Field>

          {topics && topics.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Detected topics</div>
              <div className="flex flex-wrap gap-1.5">
                {topics.slice(0, 12).map((t) => (
                  <button
                    key={t.topic}
                    onClick={() => setTopic(t.topic)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                      topic === t.topic
                        ? "bg-brand-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-brand-500/20"
                    }`}
                  >
                    {t.topic}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Study style</div>
            <div className="space-y-1.5">
              {MODES.map(({ id, label, icon: Icon, hint, color }) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition ${
                    mode === id
                      ? "border-brand-500 bg-brand-50/80 ring-2 ring-brand-500/15 dark:border-brand-400 dark:bg-brand-500/15"
                      : "border-slate-200/80 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span>
                    <span className="block text-sm font-bold text-ink dark:text-white">{label}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Button className="w-full" onClick={() => run()} loading={loading}>
            <Sparkles className="h-4 w-4" /> Generate study guide
          </Button>
        </Card>

        <Card className="min-h-[420px]">
          {loading ? (
            <div className="space-y-4 p-2">
              <SkeletonBlock className="h-7 w-1/2" />
              <SkeletonBlock className="h-4 w-full" />
              <SkeletonBlock className="h-4 w-11/12" />
              <SkeletonBlock className="h-4 w-4/5" />
              <SkeletonBlock className="h-24 w-full" />
            </div>
          ) : !result ? (
            <div className="grid h-full min-h-[360px] place-items-center text-center">
              <div className="max-w-sm">
                <div className="float-slow mx-auto mb-4 grid h-16 w-16 place-items-center rounded-3xl bg-amber-50 text-amber-500 dark:bg-amber-500/15 dark:text-amber-300">
                  <Lightbulb className="h-8 w-8" />
                </div>
                <h3 className="text-lg font-extrabold text-ink dark:text-white">Ready to simplify your notes</h3>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Choose a detected topic (or leave blank for the whole PDF) and press <b>Generate study guide</b>.
                </p>
              </div>
            </div>
          ) : !result.answerable ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              {result.content}
            </div>
          ) : (
            <div className="fade-up">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-white/10">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                  <Clock className="h-3.5 w-3.5" /> {readMins} min read
                </span>
                <Button variant="secondary" className="!px-3 !py-1.5 !text-xs" onClick={copyNotes}>
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy notes"}
                </Button>
              </div>
              <div className="prose-study text-sm text-ink dark:text-slate-100 sm:text-base">
                <ReactMarkdown>{result.content}</ReactMarkdown>
              </div>
              <SourceList sources={result.sources} />
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
