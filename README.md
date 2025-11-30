# AI Document Vault (Backend)

A local-first backend for managing documents with folder organization, AI-powered summaries, and Markdown conversion. Built with Node.js, Express, SQLite, and Google Gemini.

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

---

## API Endpoints

### 📁 Folder Management
*   `GET /api/folders` - List all folders.
*   `POST /api/folders` - Create a new folder.
    *   Body: `{ "name": "New Folder Name" }`
*   `DELETE /api/folders/:id` - Delete a folder and all its contents.
*   `GET /api/folders/:id/documents` - List files inside a specific folder.
*   `POST /api/folders/:id/upload` - Upload files to a specific folder.

### 📄 Document Management (Root & General)
*   `GET /api/documents` - List root-level documents (files not in any folder).
*   `POST /api/documents/upload` - Upload files to the root level.
*   `GET /api/documents/:id` - Get document details (summary + markdown).
*   `GET /api/documents/:id/file` - Download/View original file.
*   `DELETE /api/documents/:id` - Delete document (returns updated list for its location).

---

## Architecture & Design Choices

### 1. Tech Stack
- **Express.js**: Lightweight framework for fast API development.
- **SQLite (`better-sqlite3`)**: Serverless, local database.
- **Google Gemini**: AI model for text summarization.
- **Multer**: Handling multipart file uploads.

### 2. Folder Structure Design
- **Logical Folders**: Folders are virtual entities stored in the `folders` table.
- **Physical Storage**: All uploaded files are stored physically in `storage/uploads/{unique_batch_id}/` to prevent filename collisions. The database maps these physical paths to the logical user folders.
- **Root vs. Nested**: Documents with `folder_id = NULL` are considered "Root" files.

### 3. AI Processing
- **PDF Parsing**: Uses `pdf-parse` to extract raw text from uploaded PDFs.
- **Summarization**: Extracted text is sent to Gemini to generate a comprehensive summary and Markdown formatted version.
- **Storage**: The AI output is stored in the database alongside file metadata, available instantly upon retrieval.
