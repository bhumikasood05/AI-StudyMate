<div align="center">

<img src="docs/cover.png" width="100%" alt="AI-StudyMate — RAG Document Q&A and Learning Companion"/>

<br/>

<p>
  <a href="https://github.com/bhumikasood05/AI-StudyMate/actions/workflows/ci.yml"><img src="https://github.com/bhumikasood05/AI-StudyMate/actions/workflows/ci.yml/badge.svg" alt="CI Status"/></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-1E293B?style=flat-square" alt="MIT License"/></a>
  <img src="https://img.shields.io/badge/Demo_Mode-Offline_Ready-0F172A?style=flat-square&color=8B5CF6" alt="Offline Demo Mode"/>
</p>

</div>

# AI StudyMate: Document Q&A + Learning Companion

An AI-powered study assistant. Upload your own PDF notes or textbooks, then ask questions (with page citations),
get simple explanations, take auto-generated quizzes, revise with flashcards and track your progress.

## Problem Statement

Students studying from dense lecture PDFs often lose time searching for specific definitions or verifying whether an AI chatbot actually pulled its answer from their syllabus. **AI-StudyMate** grounds every answer, quiz question, and flashcard directly in the uploaded document with page-level citations and strict relevance checks.

## System Architecture

```mermaid
graph LR
    UI["React 19 + TypeScript\n(Vite 7 · Tailwind v4)"] -->|REST JSON| API["FastAPI Backend"]
    API --> DB[("SQLite via SQLAlchemy")]
    API --> PDF["pypdf Extractor\n(optional PyMuPDF)"]
    PDF --> Chunk["Sentence-Aware Chunker"]
    Chunk --> Search["NumPy Cosine Search\n(optional FAISS)"]
    Search --> Gate["Relevance & Grounding Checks"]
    Gate --> Gen["Offline Extractive Mock\nOR Gemini / Groq LLM"]
```

Built for the **DevNest Gen AI Internship**.

## Features

| Module | What it does |
|---|---|
| **PDF processing** | Upload PDFs, extract text page by page, split into passages, embed and index them. Empty, scanned, corrupted, password-protected and non-PDF files give friendly errors. |
| **Document Q&A (RAG)** | Semantic search finds the right passages; answers are built only from them and show **file name, page number and the exact excerpt**. If your material doesn't contain the answer, it says so instead of guessing. |
| **Learning companion** | Simple explanations with examples, summaries, key definitions, quick revision notes and exam points for any topic. |
| **Quiz center** | Multiple-choice and short-answer questions with explanations, scoring, mistake tracking and topic labels. Every question is validated against its source passage. |
| **Flashcards** | Generated Q&A cards with a flip animation; mark each as *learned* or *needs revision*. |
| **Learning progress** | Persistent score history, topic-wise accuracy charts, weak-topic detection and practice recommendations. |

## Tech stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS, Recharts
- **Backend:** Python, FastAPI, SQLAlchemy, SQLite
- **AI / RAG:** pypdf (pure Python; optional PyMuPDF), exact NumPy search (optional FAISS), sentence-transformers (optional), Gemini or Groq (optional)
- **Tests:** pytest (`backend/tests/`, 44 test functions including parametrized cases)

## Quick start (Windows)

You need **Python 3.10+** and **Node.js 18+**.

**Easiest way:** double-click `run-backend.bat`, then `run-frontend.bat`. Open http://localhost:5173.

**Manual way (PowerShell — works even if `.bat` or `.ps1` scripts are blocked)**

```powershell
# Terminal 1: backend
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
# Use SQLAlchemy's pure-Python wheel so Windows 11 Smart App Control doesn't block _util_cy.pyd:
.\venv\Scripts\python.exe -m pip download --no-deps --platform any --only-binary=:all: --dest "$env:TEMP\studymate_wheels" "sqlalchemy>=2.0"
.\venv\Scripts\python.exe -m pip install --no-deps --force-reinstall "$env:TEMP\studymate_wheels\sqlalchemy-*-py3-none-any.whl"
Copy-Item .env.example .env
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2: frontend (use npm.cmd in PowerShell if npm.ps1 is disabled)
cd frontend
npm.cmd install
npm.cmd run dev
```

API docs (auto-generated): http://127.0.0.1:8000/docs

### Demo mode vs real AI

With no API key the app runs in **demo mode** (`AI_PROVIDER=mock`). It works fully offline: answers, notes, quizzes and
flashcards are assembled directly from sentences in your PDF, so nothing can be invented.

For fluent, natural-language answers, add a free key to `backend/.env`:

```
AI_PROVIDER=gemini        # or groq
GEMINI_API_KEY=your_key   # https://aistudio.google.com/apikey
```

For better semantic search, install the optional model (large download):

```bash
pip install sentence-transformers
```

## How it avoids hallucinations

1. **Retrieval first:** only the top matching passages are ever shown to the AI.
2. **Strict prompt:** the AI may use only those passages and must cite them as `[1]`, `[2]`.
3. **Relevance threshold:** if nothing relevant is found, the AI is never called and the app says it doesn't know.
4. **Grounding check:** the finished answer is rejected if most of its words don't appear in the retrieved text.
5. **Real citations only:** sources are taken from the retrieved database rows (file, page, excerpt); a citation number the AI invents is ignored.
6. **Quiz validation:** each question must include evidence copied from the source page, a correct answer backed by that text, and (for MCQs) exactly four distinct options containing the answer.

## Project structure

```
AI-StudyMate/
├── backend/
│   ├── app/
│   │   ├── main.py              FastAPI app
│   │   ├── models.py            Database tables
│   │   ├── routers/             REST endpoints
│   │   └── services/
│   │       ├── pdf_processor.py pypdf extraction (optional PyMuPDF)
│   │       ├── chunker.py       Sentence-aware chunking
│   │       ├── embeddings.py    Hashing fallback (optional Sentence-Transformers)
│   │       ├── vector_store.py  Exact NumPy cosine search (optional FAISS)
│   │       ├── rag.py           Grounded Q&A + citations
│   │       ├── generation.py    Mock + LLM generators
│   │       ├── study.py         Learning tools, quizzes, flashcards
│   │       ├── progress.py      Scores and weak topics
│   │       └── llm/             Gemini and Groq providers
│   └── tests/                   pytest suite
├── frontend/src/                React app (pages, components, api.ts)
├── docs/                        Architecture + mentor review
└── PROJECT_STATUS.md
```

## Running the tests

```bash
cd backend
pytest -q
cd ../frontend
npm run build
```

## Adding another AI provider

Create a class with a `complete(system, prompt, json_mode)` method in `backend/app/services/llm/providers.py`, then
register it in `get_generator()` in `generation.py`. No other code changes.

## Troubleshooting

- **Windows 11 Smart App Control / Application Control blocks a `.pyd` or `.dll`:** This project uses pure-Python `sqlalchemy` (`py3-none-any` wheel), pure-Python `pypdf`, and exact NumPy search by default so it avoids blocked unsigned DLLs from `pymupdf`, `faiss-cpu`, and SQLAlchemy's compiled Cython extensions. If you reinstalled dependencies with plain `pip install -r requirements.txt` and see `DLL load failed while importing _util_cy`, reinstall SQLAlchemy's pure-Python wheel using the two `pip download` / `pip install` commands above.
- **Windows blocks `run-backend.bat` or `npm.ps1`:** Use the manual PowerShell commands above (`.\venv\Scripts\python.exe -m uvicorn ...` and `npm.cmd run dev`) instead of `.bat` launchers or `npm`.
- **Frontend `rolldown-binding.win32-x64-msvc.node` blocked:** The frontend uses Vite 7 + `@vitejs/plugin-react` 5 instead of Vite 8 so it avoids Vite 8's unsigned native Rolldown addon.
- **`faiss-cpu` or `pymupdf` fails to install or load:** Both are optional. The app automatically falls back to exact NumPy search and pure-Python `pypdf`.
- **"Cannot reach the server":** make sure the backend is running on port 8000 (`http://127.0.0.1:8000/api/health`).
- **"No readable text was found":** the PDF is probably a scan. Use a PDF with selectable text.

## Limitations & Future Improvements

- Scanned/image-only PDFs are not OCR-parsed.
- Default offline embeddings use deterministic hashing rather than a dense neural model unless `sentence-transformers` is installed.
- Demo mode is extractive (grounded directly in source sentences) and less fluent than Gemini/Groq mode.
- Adding UI screenshots, live deployment, and browser end-to-end checks are planned next steps.

## License

MIT License — see [LICENSE](LICENSE).
