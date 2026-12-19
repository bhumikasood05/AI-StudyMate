# Architecture

## System overview

```mermaid
flowchart LR
    subgraph Browser["React + Vite frontend (port 5173)"]
        UI["8 pages: Dashboard, Library, Upload,<br/>Chat, Learn, Quiz, Flashcards, Progress"]
    end

    subgraph API["FastAPI backend (port 8000)"]
        R["Routers<br/>documents, chat, study, progress"]
        S["Services<br/>rag, study, progress"]
        G["Generator<br/>(swappable)"]
    end

    subgraph Data["Storage"]
        DB[("SQLite<br/>documents, chunks + embeddings,<br/>quizzes, attempts, flashcards")]
        FS[/"Uploaded PDFs"/]
    end

    UI -- "REST / JSON" --> R --> S
    S --> G
    G -- "mock (offline)" --> M["Extractive generator"]
    G -- "gemini / groq" --> L["LLM provider"]
    S <--> DB
    R --> FS
```

## Upload pipeline

```mermaid
flowchart LR
    A[PDF upload] --> B{Valid PDF?<br/>size, header,<br/>password, text}
    B -- no --> X[Friendly error]
    B -- yes --> C[PyMuPDF: text per page]
    C --> D[Chunker: sentence-aware,<br/>never crosses a page]
    D --> E[Embeddings]
    E --> F[(SQLite: text, page,<br/>topic, vector)]
```

## Question answering (RAG)

```mermaid
flowchart TD
    Q[Student question] --> E[Embed question]
    E --> S[FAISS: top-k similar chunks]
    S --> T{Score above<br/>threshold?}
    T -- no --> N[Say: not enough information]
    T -- yes --> P[Build prompt from numbered passages only]
    P --> L[Generator]
    L --> V{Grounding check:<br/>answer words found<br/>in passages?}
    V -- no --> N
    V -- yes --> C[Attach citations from<br/>really retrieved chunks:<br/>file + page + excerpt]
    C --> A[Answer shown to student]
```

## Key design decisions (in simple English)

| Decision | Why |
|---|---|
| Separate React frontend and FastAPI backend | Matches the brief, and each part can be developed and tested on its own. |
| Chunks never cross page boundaries | Every citation has one exact, correct page number. |
| `Generator` interface with `mock` and `LLM` versions | The AI provider can be swapped (or removed for demos) without touching the rest of the app. |
| Two embedding backends | Sentence-Transformers gives the best meaning-based search, but needs a large download. The built-in hashing embedder works anywhere, so the app and tests never depend on it. |
| Embeddings stored in SQLite, FAISS index built per query | Simple and persistent for study-sized collections (hundreds of passages). A saved FAISS index would be the next step for very large libraries. |
| Quiz answers hidden until submit | The API never sends correct answers to the browser before the student submits. |
| Validation layer on all generated content | Anything an AI produces must be backed by the source text or it is dropped. |

## Database tables

`documents` → `chunks` (text, page, topic, embedding) · `quizzes` → `quiz_questions` · `quiz_attempts` → `attempt_answers` ·
`flashcards` · `chat_messages`

## API summary

| Area | Endpoints |
|---|---|
| Documents | `POST/GET /api/documents`, `GET/DELETE /api/documents/{id}` |
| Chat | `POST /api/chat`, `GET/DELETE /api/chat/history` |
| Learning | `GET /api/topics`, `POST /api/learn` |
| Quizzes | `POST /api/quizzes/generate`, `GET /api/quizzes`, `GET /api/quizzes/{id}`, `POST /api/quizzes/{id}/submit`, `DELETE /api/quizzes/{id}` |
| Flashcards | `POST /api/flashcards/generate`, `GET /api/flashcards`, `PATCH/DELETE /api/flashcards/{id}` |
| Progress | `GET /api/progress`, `GET /api/dashboard`, `GET /api/health` |
