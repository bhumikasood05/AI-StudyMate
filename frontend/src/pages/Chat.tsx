import { AlertTriangle, Bot, Check, Copy, Eraser, Send, Sparkles, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type ChatMessage } from "../api";
import { renderWithCitations } from "../components/CitationText";
import DocumentSelect from "../components/DocumentSelect";
import SourceList from "../components/SourceList";
import { Button, EmptyState, ErrorBanner, PageHeader, SkeletonBlock, inputClass } from "../components/ui";
import { useStudy } from "../context/StudyContext";
import { useLoad } from "../hooks";

const SUGGESTIONS = [
  "What are the main ideas in this document?",
  "Define the most important key terms.",
  "Give me 5 quick revision points for an exam.",
  "Explain the core concept in simple words.",
];

export default function Chat() {
  const [params] = useSearchParams();
  const { recordStudyAction, toast } = useStudy();
  const { data: docs } = useLoad(api.documents);
  const { data: history, loading, setData: setHistory } = useLoad(api.chatHistory);
  const [docId, setDocId] = useState<number | undefined>(params.get("doc") ? Number(params.get("doc")) : undefined);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [activeSources, setActiveSources] = useState<Record<number, number | null>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, sending]);

  async function send(text: string) {
    const q = text.trim();
    if (q.length < 2 || sending) return;
    setError("");
    setQuestion("");
    setSending(true);
    const temp: ChatMessage = { id: -Date.now(), role: "user", content: q, sources: [], answerable: true };
    setHistory((h) => [...(h ?? []), temp]);
    try {
      const res = await api.ask(q, docId ? [docId] : undefined);
      setHistory((h) => [
        ...(h ?? []),
        { id: -Date.now() - 1, role: "assistant", content: res.answer, sources: res.sources, answerable: res.answerable },
      ]);
      recordStudyAction("chat");
    } catch (e) {
      setError((e as Error).message);
      toast((e as Error).message, "error");
    } finally {
      setSending(false);
    }
  }

  async function clear() {
    if (!confirm("Clear your chat history?")) return;
    await api.clearChat().catch((e) => setError(e.message));
    setHistory([]);
    setActiveSources({});
    toast("Chat history cleared", "info");
  }

  function copyAnswer(id: number, content: string) {
    navigator.clipboard?.writeText(content).then(() => {
      setCopiedId(id);
      toast("Answer copied to clipboard", "success");
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    });
  }

  const messages = history ?? [];

  return (
    <div className="flex h-[calc(100vh-7.5rem)] min-h-[540px] flex-col lg:h-[calc(100vh-4.5rem)]">
      <PageHeader
        eyebrow="Grounded Q&A"
        title="AI Document Chat"
        subtitle="Ask doubts naturally. Click any [1] badge to inspect the exact passage from your PDF."
        action={
          <div className="flex w-full gap-2 sm:w-auto">
            <div className="min-w-0 flex-1 sm:w-60">
              <DocumentSelect docs={docs ?? []} value={docId} onChange={setDocId} />
            </div>
            {messages.length > 0 && (
              <Button variant="ghost" onClick={clear} aria-label="Clear chat">
                <Eraser className="h-4 w-4" />
              </Button>
            )}
          </div>
        }
      />
      <ErrorBanner message={error} />

      <div className="flex-1 space-y-5 overflow-y-auto rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-white/[0.08] dark:bg-[#14172a] sm:p-6">
        {loading ? (
          <div className="space-y-4 py-4">
            <SkeletonBlock className="ml-auto h-12 w-2/5 rounded-2xl" />
            <SkeletonBlock className="h-24 w-3/4 rounded-2xl" />
          </div>
        ) : messages.length === 0 ? (
          docs && docs.length === 0 ? (
            <div className="grid h-full place-items-center">
              <EmptyState
                icon={Bot}
                title="Upload a PDF first"
                text="Once you add your study notes, you can chat with them here and get page-level citations."
                action={<Link to="/upload"><Button>Upload PDF</Button></Link>}
              />
            </div>
          ) : (
            <div className="grid h-full place-items-center py-6">
              <div className="max-w-lg text-center">
                <div className="float-slow mx-auto mb-4 grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-lg shadow-brand-600/25">
                  <Sparkles className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-extrabold text-ink dark:text-white">What would you like to understand?</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Every answer comes strictly from your uploaded PDFs—no guessing.
                </p>
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="cursor-pointer rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:-translate-y-0.5 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-brand-400/50 dark:hover:bg-brand-500/15"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`fade-up flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <div
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl shadow-sm ${
                  m.role === "user"
                    ? "bg-ink text-white dark:bg-white dark:text-ink"
                    : "bg-gradient-to-br from-brand-500 to-violet-600 text-white"
                }`}
              >
                {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "rounded-tr-sm bg-gradient-to-r from-brand-600 to-violet-600 text-white shadow-sm shadow-brand-600/20"
                    : m.answerable
                      ? "rounded-tl-sm border border-slate-200/70 bg-slate-50/80 text-ink dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
                      : "rounded-tl-sm border border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"
                }`}
              >
                {!m.answerable && m.role === "assistant" && (
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" /> Not found in your material
                  </div>
                )}

                <div className="whitespace-pre-wrap">
                  {m.role === "assistant" && m.sources.length > 0
                    ? renderWithCitations(m.content, m.sources.length, (idx) =>
                        setActiveSources((prev) => ({ ...prev, [m.id]: idx })),
                      )
                    : m.content}
                </div>

                {m.role === "assistant" && m.answerable && (
                  <div className="mt-2.5 flex justify-end">
                    <button
                      onClick={() => copyAnswer(m.id, m.content)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-400 transition hover:bg-white hover:text-ink dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      {copiedId === m.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId === m.id ? "Copied" : "Copy"}
                    </button>
                  </div>
                )}

                {m.role === "assistant" && (
                  <SourceList
                    sources={m.sources}
                    activeIndex={activeSources[m.id] ?? null}
                    onSelect={(idx) => setActiveSources((prev) => ({ ...prev, [m.id]: idx }))}
                  />
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="fade-up flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-violet-600 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div className="w-64 space-y-2 rounded-2xl rounded-tl-sm border border-slate-200/70 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.04]">
              <div className="text-xs font-semibold text-brand-600 dark:text-brand-300">Reading your notes...</div>
              <SkeletonBlock className="h-3 w-full" />
              <SkeletonBlock className="h-3 w-4/5" />
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(question);
        }}
        className="mt-3 flex gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm dark:border-white/10 dark:bg-[#14172a]"
      >
        <input
          className={`${inputClass} !border-0 !bg-transparent !shadow-none !ring-0`}
          placeholder="Ask a doubt about your notes..."
          value={question}
          maxLength={1000}
          onChange={(e) => setQuestion(e.target.value)}
          aria-label="Your question"
        />
        <Button type="submit" disabled={question.trim().length < 2} loading={sending} className="shrink-0">
          <Send className="h-4 w-4" /> <span className="hidden sm:inline">Ask</span>
        </Button>
      </form>
    </div>
  );
}
