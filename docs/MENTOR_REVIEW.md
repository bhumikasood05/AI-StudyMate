# Mentor Review Report: AI StudyMate

**Intern project:** DevNest Gen AI Internship · **Topic:** Document Q&A + Learning Companion (RAG)

## 1. Problem and goal
Students have lots of PDF notes but no quick way to ask questions, check understanding or see what to revise.
AI StudyMate turns a student's *own* documents into a question-answering, quizzing and revision tool, and tracks progress.

## 2. Plan and what was delivered

| Phase | Planned | Status |
|---|---|---|
| 1. Planning | Plan, architecture diagram, status file | Done (`docs/ARCHITECTURE.md`, `PROJECT_STATUS.md`) |
| 2. Backend | FastAPI, PDF pipeline, chunking, embeddings, FAISS, Q&A, learning tools, quiz, flashcards, progress, DB | Done |
| 3. Frontend | React + Vite + Tailwind, 8 pages, charts, loading/empty/error states, responsive | Done |
| 4. AI integration | Configurable provider, keys in env vars, demo mode, grounded answers, validated quizzes | Done (Gemini/Groq code written; see limits) |
| 5. Testing | pytest, API, PDF, citations, unsupported questions, scoring, persistence | 49 tests passing; frontend builds cleanly |

## 3. How RAG works here (talking points)
1. **Ingest:** PDF → text per page → chunks (≤900 characters, 150 overlap) → vectors stored in SQLite.
2. **Retrieve:** the question is embedded and FAISS returns the most similar chunks.
3. **Generate:** the AI sees only those chunks and must cite them.
4. **Verify:** low relevance → refuse; answer not supported by the chunks → refuse; citations always point to real retrieved rows.

## 4. Testing summary
- Page extraction and exact page numbers; bad files (empty, fake PDF, corrupted, blank/scanned, wrong extension, duplicates)
- Citations: filename, page and excerpt match the stored passage; each topic cites its own page
- Unsupported questions ("capital of Mars") are refused with no sources
- Simulated AI that hallucinates is blocked; fake citation numbers are ignored
- Quiz validation drops unsupported questions; scoring (perfect, wrong, blank); short-answer grading
- Progress persists in the database; weak topics and recommendations

Run: `cd backend && pytest -q`

## 5. Honest limitations (good to mention to a mentor)
- **Demo mode answers are extractive:** they quote the best sentences from the PDF rather than writing fluent prose. A real model (Gemini/Groq) gives natural answers.
- **Gemini/Groq integration was not run against the live services** during development (no API keys available). The calls, the parsing and the safety checks around them are unit-tested with a simulated provider; test with your own key before demoing.
- **Sentence-Transformers is optional.** The default offline search matches shared vocabulary rather than deep meaning, so paraphrased questions retrieve less reliably than with the real model.
- **Scanned PDFs (images)** are rejected; OCR is not included.
- **Single user:** there is no login; all data belongs to one local student profile.
- The frontend was verified by a clean TypeScript build and by exercising every API it calls, but was not click-tested in a browser by the developer assistant.

## 6. Possible next steps
Login and multi-user support, OCR for scanned PDFs, a saved FAISS index for large libraries, spaced-repetition scheduling
for flashcards, exporting quizzes, and streaming answers.
