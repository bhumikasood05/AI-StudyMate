import { BookOpen, Brain, CheckCircle2, FileUp, Layers, MessageSquare, Sparkles, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Doc } from "../api";
import { Button, Card, ErrorBanner, PageHeader } from "../components/ui";
import { useStudy } from "../context/StudyContext";

const STEPS = [
  { num: "1", title: "Extract text", desc: "Reads every page while keeping exact page numbers." },
  { num: "2", title: "Smart chunking", desc: "Splits your notes into searchable study passages." },
  { num: "3", title: "Ready to learn", desc: "Chat, generate notes, quizzes & flashcards instantly." },
];

export default function Upload() {
  const input = useRef<HTMLInputElement>(null);
  const { recordStudyAction, toast } = useStudy();
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploaded, setUploaded] = useState<Doc[]>([]);

  async function handle(files: FileList | File[]) {
    setError("");
    setBusy(true);
    for (const file of Array.from(files)) {
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        setError(`"${file.name}" is not a PDF. Only .pdf files are supported.`);
        continue;
      }
      try {
        const doc = await api.upload(file);
        setUploaded((u) => [doc, ...u]);
        recordStudyAction("upload");
        toast(`Indexed "${doc.filename}" (${doc.page_count} pages)!`, "success");
      } catch (e) {
        const msg = `${file.name}: ${(e as Error).message}`;
        setError(msg);
        toast(msg, "error");
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <>
      <PageHeader
        eyebrow="Add study material"
        title="Upload PDF"
        subtitle="Drop in your textbook chapters, slides, or handwritten-turned-text notes to build your personal AI tutor."
      />
      <ErrorBanner message={error} />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handle(e.dataTransfer.files);
        }}
        className={`fade-up relative overflow-hidden rounded-3xl border-2 border-dashed p-10 text-center transition sm:p-16 ${
          dragging
            ? "scale-[1.01] border-brand-500 bg-brand-50 shadow-xl shadow-brand-500/15 dark:bg-brand-500/10"
            : "border-slate-300/90 bg-white hover:border-brand-400/70 dark:border-white/15 dark:bg-[#14172a]"
        }`}
      >
        <div className="float-slow mx-auto mb-5 grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-lg shadow-brand-600/30">
          <UploadCloud className="h-9 w-9" />
        </div>
        <h2 className="text-xl font-extrabold text-ink dark:text-white sm:text-2xl">
          {busy ? "Reading & indexing your PDF..." : "Drag & drop your PDF here"}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          Supports text-based PDFs up to 25 MB. Multiple files can be uploaded at once.
        </p>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => e.target.files && handle(e.target.files)}
        />
        <Button className="mt-7 px-6" loading={busy} onClick={() => input.current?.click()}>
          <FileUp className="h-4 w-4" /> Choose PDF files
        </Button>
      </div>

      {/* How it works strip */}
      <div className="mt-7 grid gap-4 sm:grid-cols-3">
        {STEPS.map((s) => (
          <Card key={s.num} className="flex items-start gap-3 !p-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 font-display text-sm font-extrabold text-brand-600 dark:bg-brand-500/20 dark:text-brand-300">
              {s.num}
            </span>
            <div>
              <div className="text-sm font-bold text-ink dark:text-white">{s.title}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{s.desc}</p>
            </div>
          </Card>
        ))}
      </div>

      {uploaded.length > 0 && (
        <div className="mt-8 space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink dark:text-white">
            <Sparkles className="h-5 w-5 text-emerald-500" /> Ready to study
          </h2>
          {uploaded.map((d) => (
            <Card key={d.id} className="fade-up flex flex-wrap items-center gap-4 border-emerald-200/80 dark:border-emerald-500/30">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-extrabold text-ink dark:text-white">{d.filename}</div>
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  {d.page_count} pages · {d.chunk_count} passages · {d.word_count.toLocaleString()} words
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={`/chat?doc=${d.id}`}>
                  <Button><MessageSquare className="h-4 w-4" /> Ask AI</Button>
                </Link>
                <Link to="/learn">
                  <Button variant="secondary"><BookOpen className="h-4 w-4" /> Notes</Button>
                </Link>
                <Link to="/quiz">
                  <Button variant="secondary"><Brain className="h-4 w-4" /> Quiz</Button>
                </Link>
                <Link to="/flashcards">
                  <Button variant="secondary"><Layers className="h-4 w-4" /> Cards</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
