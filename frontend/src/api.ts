// All communication with the FastAPI backend lives in this one file.

const BASE = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, options);
  } catch {
    throw new ApiError("Cannot reach the server. Is the backend running on port 8000?");
  }
  if (!res.ok) {
    let message = `Something went wrong (${res.status}).`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") message = body.detail;
      else if (Array.isArray(body.detail)) message = body.detail.map((d: { msg: string }) => d.msg).join(" ");
    } catch {
      /* keep default message */
    }
    throw new ApiError(message);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// ---------- types
export interface Doc {
  id: number;
  filename: string;
  page_count: number;
  chunk_count: number;
  word_count: number;
  size_bytes: number;
  uploaded_at: string;
}
export interface Source {
  chunk_id: number;
  document_id: number;
  filename: string;
  page: number;
  topic: string;
  excerpt: string;
  score: number;
}
export interface ChatAnswer {
  answer: string;
  sources: Source[];
  answerable: boolean;
}
export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  answerable: boolean;
}
export type LearnMode = "explain" | "summary" | "definitions" | "revision" | "exam";
export interface LearnResult {
  content: string;
  sources: Source[];
  answerable: boolean;
}
export interface Topic {
  topic: string;
  chunks: number;
}
export interface QuizQuestion {
  id: number;
  qtype: "mcq" | "short";
  question: string;
  options: string[];
  topic: string;
}
export interface Quiz {
  id: number;
  title: string;
  topic: string | null;
  document_id: number | null;
  created_at: string;
  question_count: number;
  attempts: number;
  best_score: number | null;
  questions: QuizQuestion[];
}
export interface QuestionResult {
  question_id: number;
  question: string;
  qtype: "mcq" | "short";
  topic: string;
  your_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
  source: { filename: string; page: number; excerpt: string };
}
export interface QuizResult {
  attempt_id: number;
  quiz_id: number;
  score: number;
  total: number;
  percentage: number;
  results: QuestionResult[];
}
export interface Flashcard {
  id: number;
  document_id: number | null;
  topic: string;
  front: string;
  back: string;
  source_filename: string;
  source_page: number;
  status: "new" | "learned" | "revise";
}
export interface TopicStat {
  topic: string;
  correct: number;
  total: number;
  accuracy: number;
  status: "weak" | "improving" | "strong";
}
export interface HistoryItem {
  attempt_id: number;
  quiz_id: number;
  quiz_title: string;
  score: number;
  total: number;
  percentage: number;
  date: string;
}
export interface FlashStats {
  new: number;
  learned: number;
  revise: number;
  total: number;
}
export interface Progress {
  quizzes_taken: number;
  average_score: number;
  best_score: number;
  latest_score: number | null;
  history: HistoryItem[];
  topics: TopicStat[];
  weak_topics: TopicStat[];
  recent_mistakes: { question: string; your_answer: string; correct_answer: string; topic: string }[];
  flashcards: FlashStats;
  recommendations: string[];
}
export interface Dashboard {
  documents: number;
  pages: number;
  quizzes_taken: number;
  average_score: number;
  flashcards: FlashStats;
  weak_topics: TopicStat[];
  recommendations: string[];
  history: HistoryItem[];
  recent_documents: { id: number; filename: string; page_count: number; uploaded_at: string }[];
}
export interface Health {
  status: string;
  ai_provider: string;
  demo_mode: boolean;
  embeddings: string;
}

// ---------- endpoints
export const api = {
  health: () => request<Health>("/api/health"),
  dashboard: () => request<Dashboard>("/api/dashboard"),
  progress: () => request<Progress>("/api/progress"),

  documents: () => request<Doc[]>("/api/documents"),
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<Doc>("/api/documents", { method: "POST", body: form });
  },
  deleteDocument: (id: number) => request<void>(`/api/documents/${id}`, { method: "DELETE" }),

  chatHistory: () => request<ChatMessage[]>("/api/chat/history"),
  ask: (question: string, documentIds?: number[]) =>
    request<ChatAnswer>("/api/chat", json("POST", { question, document_ids: documentIds })),
  clearChat: () => request<void>("/api/chat/history", { method: "DELETE" }),

  topics: (documentId?: number) => request<Topic[]>(`/api/topics${documentId ? `?document_id=${documentId}` : ""}`),
  learn: (mode: LearnMode, topic: string, documentId?: number) =>
    request<LearnResult>("/api/learn", json("POST", { mode, topic, document_id: documentId })),

  quizzes: () => request<Omit<Quiz, "questions">[]>("/api/quizzes"),
  generateQuiz: (body: { document_id?: number; topic?: string; mcq_count: number; short_count: number }) =>
    request<Quiz>("/api/quizzes/generate", json("POST", body)),
  quiz: (id: number) => request<Quiz>(`/api/quizzes/${id}`),
  submitQuiz: (id: number, answers: Record<number, string>) =>
    request<QuizResult>(`/api/quizzes/${id}/submit`, json("POST", { answers })),
  deleteQuiz: (id: number) => request<void>(`/api/quizzes/${id}`, { method: "DELETE" }),

  flashcards: (status?: string) => request<Flashcard[]>(`/api/flashcards${status ? `?status=${status}` : ""}`),
  generateFlashcards: (body: { document_id?: number; topic?: string; count: number }) =>
    request<Flashcard[]>("/api/flashcards/generate", json("POST", body)),
  setCardStatus: (id: number, status: Flashcard["status"]) =>
    request<Flashcard>(`/api/flashcards/${id}`, json("PATCH", { status })),
  deleteCard: (id: number) => request<void>(`/api/flashcards/${id}`, { method: "DELETE" }),
};
