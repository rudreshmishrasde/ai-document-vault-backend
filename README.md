# AI Document Vault (Backend)

A simple, local-first backend for managing documents with AI-powered summaries and Markdown conversion. Built with Node.js, Express, SQLite, and Google Gemini.

## Setup & Run

### 1. Prerequisites
- Node.js (v18+)
- A Google Cloud API Key for Gemini (Get one [here](https://aistudio.google.com/app/apikey))

### 2. Installation
```bash
# Navigate to backend directory
cd Backend

# Install dependencies
npm install
```

### 3. Configuration
Create a `.env` file in the root directory:
```bash
PORT=4000
GOOGLE_GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-1.5-flash-latest
```

### 4. Start Server
```bash
# Development mode (auto-restart)
npm run dev

# Production start
npm start
```
Server runs at `http://localhost:4000`.

### 5. API Endpoints
- `GET /api/documents` - List all documents
- `POST /api/documents/upload` - Upload file(s) (processes with AI)
- `GET /api/documents/:id` - Get document details (summary + markdown)
- `GET /api/documents/:id/file` - Download/View original file
- `DELETE /api/documents/:id` - Delete document

---

## Architecture & Design Choices

### 1. Tech Stack
- **Express.js**: Lightweight, unopinionated framework for fast API development.
- **SQLite (`better-sqlite3`)**: Serverless, zero-config database ideal for local prototypes. Fast and synchronous.
- **Google Gemini**: Cost-effective, high-performance LLM for summarization and formatting.
- **Multer**: Robust middleware for handling multipart/form-data (file uploads).

### 2. Key Design Decisions
- **Local Storage**: Files are stored on the local filesystem (`storage/uploads/`) rather than cloud storage (S3) to keep the prototype self-contained and easy to run without external infrastructure dependencies.
- **On-Upload Processing**: AI processing happens immediately upon upload. While this increases upload latency, it ensures summaries are available instantly for the user. For production, this would move to a background queue.
- **PDF Text Extraction**: Uses `pdf-parse` to extract raw text from PDFs before sending to Gemini, ensuring the model receives actual content rather than binary data.
- **Single-File Database**: SQLite simplifies data persistence (no Docker/Postgres setup required). The database file lives in `storage/documents.db`.

### 3. Data Flow
1. **Upload**: User uploads file → Multer saves to disk.
2. **Extract**: Backend detects file type (PDF/Text) → Extracts raw text.
3. **Enrich**: Raw text sent to Gemini → Returns Summary & Markdown.
4. **Persist**: File path + AI metadata saved to SQLite.
5. **Serve**: Frontend retrieves structured JSON or streams binary file content.
