import {
  Check, ChevronLeft, ChevronRight, Layers, RefreshCw, RotateCw, Shuffle, Sparkles, Trophy,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Flashcard } from "../api";
import DocumentSelect from "../components/DocumentSelect";
import { Button, Card, EmptyState, ErrorBanner, Field, Kbd, PageHeader, PageSkeleton, inputClass } from "../components/ui";
import { useStudy } from "../context/StudyContext";
import { useLoad } from "../hooks";

type Filter = "all" | "new" | "revise" | "learned";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "revise", label: "Needs revision" },
  { id: "learned", label: "Learned" },
];

export default function Flashcards() {
  const { recordStudyAction, toast } = useStudy();
  const { data: docs } = useLoad(api.documents);
  const { data: cards, loading, error, reload, setData } = useLoad(() => api.flashcards());
  const [docId, setDocId] = useState<number | undefined>();
  const [topicQuery, setTopicQuery] = useState("");
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [topic, setTopic] = useState("");
  const [order, setOrder] = useState<number[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const all = cards ?? [];
  const topics = useMemo(() => Array.from(new Set(all.map((c) => c.topic))), [all]);
  const visible = useMemo(() => {
    let list = all.filter((c) => (filter === "all" || c.status === filter) && (!topic || c.topic === topic));
    if (order) list = [...list].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return list;
  }, [all, filter, topic, order]);
  const card: Flashcard | undefined = visible[Math.min(index, Math.max(0, visible.length - 1))];

  useEffect(() => {
    setIndex(0);
    setFlipped(false);
  }, [filter, topic]);

  const go = (d: number) => {
    setFlipped(false);
    setIndex((i) => Math.max(0, Math.min(visible.length - 1, i + d)));
  };

  async function generate() {
    setBusy(true);
    setErr("");
    try {
      const created = await api.generateFlashcards({ document_id: docId, topic: topicQuery.trim() || undefined, count });
      setFilter("all");
      setTopic("");
      setOrder(null);
      toast(`Created ${created.length} new flashcards!`, "success");
      reload();
    } catch (e) {
      setErr((e as Error).message);
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function mark(status: Flashcard["status"]) {
    if (!card) return;
    try {
      const updated = await api.setCardStatus(card.id, status);
      setData((list) => (list ?? []).map((c) => (c.id === updated.id ? updated : c)));
      recordStudyAction("flashcard");
      toast(status === "learned" ? "Marked as learned!" : "Added to revision queue", status === "learned" ? "success" : "info");
      if (filter === "all") go(1);
      else setFlipped(false);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement).tagName)) return;
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key.toLowerCase() === "l" && card) mark("learned");
      else if (e.key.toLowerCase() === "r" && card) mark("revise");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const stats = {
    learned: all.filter((c) => c.status === "learned").length,
    revise: all.filter((c) => c.status === "revise").length,
  };
  const masteryPct = all.length ? Math.round((stats.learned / all.length) * 100) : 0;

  if (loading) return <PageSkeleton cards={2} />;

  if (docs && docs.length === 0) {
    return (
      <>
        <PageHeader eyebrow="Spaced recall" title="Flashcards" subtitle="Flip, recall, and master your notes." />
        <EmptyState
          icon={Layers}
          title="No documents yet"
          text="Upload a PDF to turn key definitions and facts into interactive flashcards."
          action={<Link to="/upload"><Button>Upload PDF</Button></Link>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Spaced recall"
        title="Flashcards"
        subtitle="Test your memory before flipping. Mark each card learned or save it for another round."
      />
      <ErrorBanner message={err || error} onRetry={error ? reload : undefined} />

      <Card className="mb-6">
        <div className="grid items-end gap-4 md:grid-cols-[1fr_1fr_110px_auto]">
          <Field label="Document"><DocumentSelect docs={docs ?? []} value={docId} onChange={setDocId} /></Field>
          <Field label="Topic (optional)">
            <input className={inputClass} placeholder="e.g. cellular respiration" value={topicQuery} onChange={(e) => setTopicQuery(e.target.value)} />
          </Field>
          <Field label="Cards">
            <input type="number" min={1} max={30} className={inputClass} value={count} onChange={(e) => setCount(Math.max(1, Math.min(30, Number(e.target.value))))} />
          </Field>
          <Button onClick={generate} loading={busy}>
            <Sparkles className="h-4 w-4" /> Generate
          </Button>
        </div>
      </Card>

      {all.length === 0 ? (
        <EmptyState icon={Layers} title="No flashcards yet" text="Generate a starter deck from your uploaded PDFs using the form above." />
      ) : (
        <>
          {/* Filter + shuffle bar */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => {
              const cnt = f.id === "all" ? all.length : all.filter((c) => c.status === f.id).length;
              return (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    filter === f.id
                      ? "bg-brand-600 text-white shadow-sm"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/[0.05] dark:text-slate-300 dark:ring-white/10"
                  }`}
                >
                  {f.label} <span className="opacity-70">({cnt})</span>
                </button>
              );
            })}
            <select className={`${inputClass} !w-auto !py-1.5 !text-xs`} value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Filter by topic">
              <option value="">All topics</option>
              {topics.map((t) => <option key={t}>{t}</option>)}
            </select>
            <Button
              variant="ghost"
              className="!py-1.5 !text-xs"
              onClick={() => {
                setOrder([...visible].map((c) => c.id).sort(() => Math.random() - 0.5));
                setIndex(0);
                setFlipped(false);
                toast("Deck shuffled!", "info");
              }}
            >
              <Shuffle className="h-3.5 w-3.5" /> Shuffle
            </Button>
          </div>

          {/* Mastery bar */}
          <div className="mb-7 flex items-center gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-500"
                style={{ width: `${masteryPct}%` }}
              />
            </div>
            <span className="whitespace-nowrap">
              {stats.learned}/{all.length} learned ({masteryPct}%) · {stats.revise} to revise
            </span>
          </div>

          {!card ? (
            <EmptyState
              icon={filter === "revise" ? Trophy : Check}
              title={filter === "revise" ? "All caught up!" : "Nothing in this filter"}
              text={filter === "revise" ? "You have zero cards waiting for revision right now. Nice work!" : "Try picking a different filter above."}
              action={<Button variant="secondary" onClick={() => { setFilter("all"); setTopic(""); }}>Show all cards</Button>}
            />
          ) : (
            <div className="mx-auto max-w-2xl">
              <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Card {Math.min(index, visible.length - 1) + 1} of {visible.length}</span>
                <span className={`rounded-full px-2.5 py-0.5 font-bold ${
                  card.status === "learned"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : card.status === "revise"
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                      : "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300"
                }`}>
                  {card.status === "revise" ? "needs revision" : card.status}
                </span>
              </div>

              <div className="flip-scene">
                <div
                  key={card.id}
                  className={`flip-card pop-in relative h-72 cursor-pointer sm:h-80 ${flipped ? "is-flipped" : ""}`}
                  onClick={() => setFlipped(!flipped)}
                  role="button"
                  tabIndex={0}
                  aria-label={flipped ? "Showing answer. Click to see question" : "Showing question. Click to see answer"}
                  onKeyDown={(e) => e.key === "Enter" && setFlipped(!flipped)}
                >
                  <div className="flip-face absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xl shadow-brand-600/10 dark:border-white/10 dark:bg-[#161a30]">
                    <span className="mb-4 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
                      {card.topic}
                    </span>
                    <p className="font-display text-xl font-extrabold leading-snug text-ink dark:text-white sm:text-2xl">
                      {card.front}
                    </p>
                    <span className="absolute bottom-5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                      <RotateCw className="h-3.5 w-3.5" /> Tap or press Space to reveal
                    </span>
                  </div>
                  <div className="flip-face flip-back hero-mesh absolute inset-0 flex flex-col items-center justify-center rounded-3xl p-8 text-center text-white shadow-xl shadow-brand-600/30">
                    <span className="mb-3 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                      Answer
                    </span>
                    <p className="text-lg font-semibold leading-relaxed sm:text-xl">{card.back}</p>
                    <span className="absolute bottom-5 text-xs text-white/75">
                      {card.source_filename} · page {card.source_page}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between gap-2">
                <Button variant="secondary" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous card">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="flex flex-1 justify-center gap-2.5">
                  <Button variant="danger" onClick={() => mark("revise")}>
                    <RefreshCw className="h-4 w-4" /> Needs revision
                  </Button>
                  <Button
                    onClick={() => mark("learned")}
                    className="!bg-emerald-600 !bg-none hover:!bg-emerald-700"
                  >
                    <Check className="h-4 w-4" /> Learned
                  </Button>
                </div>
                <Button variant="secondary" onClick={() => go(1)} disabled={index >= visible.length - 1} aria-label="Next card">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-400">
                <span className="flex items-center gap-1"><Kbd>Space</Kbd> Flip</span>
                <span className="flex items-center gap-1"><Kbd>←</Kbd><Kbd>→</Kbd> Move</span>
                <span className="flex items-center gap-1"><Kbd>L</Kbd> Learned</span>
                <span className="flex items-center gap-1"><Kbd>R</Kbd> Revise</span>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
