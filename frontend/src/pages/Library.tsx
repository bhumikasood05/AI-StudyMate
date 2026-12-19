import { BookOpen, Brain, FileText, MessageSquare, Search, Trash2, Upload as UploadIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Button, Card, EmptyState, ErrorBanner, PageHeader, PageSkeleton, formatDate, formatSize, inputClass } from "../components/ui";
import { useStudy } from "../context/StudyContext";
import { useLoad } from "../hooks";

const ACCENTS = [
  "from-indigo-500 to-violet-500",
  "from-sky-500 to-indigo-500",
  "from-emerald-500 to-teal-500",
  "from-rose-500 to-orange-400",
  "from-fuchsia-500 to-purple-600",
];

export default function Library() {
  const { data: docs, loading, error, reload } = useLoad(api.documents);
  const { toast } = useStudy();
  const [actionError, setActionError] = useState("");
  const [deleting, setDeleting] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const list = docs ?? [];
    const q = query.trim().toLowerCase();
    return q ? list.filter((d) => d.filename.toLowerCase().includes(q)) : list;
  }, [docs, query]);

  async function remove(id: number, name: string) {
    if (!confirm(`Delete "${name}"? Its flashcards will be removed too.`)) return;
    setDeleting(id);
    setActionError("");
    try {
      await api.deleteDocument(id);
      toast(`Removed "${name}"`, "info");
      reload();
    } catch (e) {
      setActionError((e as Error).message);
      toast((e as Error).message, "error");
    } finally {
      setDeleting(null);
    }
  }

  if (loading) return <PageSkeleton cards={3} />;

  return (
    <>
      <PageHeader
        eyebrow="Your bookshelf"
        title="Document Library"
        subtitle="Every PDF you have uploaded. Jump straight into Q&A, smart notes, or quizzes from any file."
        action={
          <Link to="/upload">
            <Button>
              <UploadIcon className="h-4 w-4" /> Upload PDF
            </Button>
          </Link>
        }
      />
      <ErrorBanner message={error || actionError} onRetry={error ? reload : undefined} />

      {(docs?.length ?? 0) > 1 && (
        <div className="relative mb-5 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className={`${inputClass} pl-10`}
            placeholder="Filter your PDFs..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}

      {!docs?.length ? (
        <EmptyState
          icon={FileText}
          title="Your bookshelf is empty"
          text="Upload your lecture notes, textbook chapters, or slides as PDFs to start asking questions and creating quizzes."
          action={
            <Link to="/upload">
              <Button>Upload your first PDF</Button>
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No matching PDFs" text={`Nothing matched “${query}”.`} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((d, idx) => (
            <Card key={d.id} className="fade-up group flex flex-col overflow-hidden !p-0 hover:-translate-y-0.5 hover:shadow-lg">
              <div className={`h-2 w-full bg-gradient-to-r ${ACCENTS[idx % ACCENTS.length]}`} />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start gap-3">
                  <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-sm ${ACCENTS[idx % ACCENTS.length]}`}>
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-extrabold text-ink dark:text-white" title={d.filename}>
                      {d.filename}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {formatDate(d.uploaded_at)} · {formatSize(d.size_bytes)}
                    </p>
                  </div>
                  <button
                    onClick={() => remove(d.id, d.filename)}
                    disabled={deleting === d.id}
                    aria-label={`Delete ${d.filename}`}
                    className="cursor-pointer rounded-xl p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Pages", d.page_count],
                    ["Passages", d.chunk_count],
                    ["Words", d.word_count.toLocaleString()],
                  ].map(([k, v]) => (
                    <div key={k as string} className="rounded-xl bg-slate-50 py-2.5 dark:bg-white/[0.04]">
                      <dd className="font-display text-lg font-extrabold text-ink dark:text-white">{v}</dd>
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</dt>
                    </div>
                  ))}
                </dl>

                <div className="mt-4 grid grid-cols-3 gap-2 pt-1">
                  <Link to={`/chat?doc=${d.id}`} className="flex items-center justify-center gap-1 rounded-xl bg-brand-50 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-600 hover:text-white dark:bg-brand-500/15 dark:text-brand-200 dark:hover:bg-brand-500 dark:hover:text-white">
                    <MessageSquare className="h-3.5 w-3.5" /> Ask
                  </Link>
                  <Link to="/learn" className="flex items-center justify-center gap-1 rounded-xl bg-violet-50 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-600 hover:text-white dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500 dark:hover:text-white">
                    <BookOpen className="h-3.5 w-3.5" /> Notes
                  </Link>
                  <Link to="/quiz" className="flex items-center justify-center gap-1 rounded-xl bg-amber-50 py-2 text-xs font-bold text-amber-700 transition hover:bg-amber-500 hover:text-white dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500 dark:hover:text-white">
                    <Brain className="h-3.5 w-3.5" /> Quiz
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
