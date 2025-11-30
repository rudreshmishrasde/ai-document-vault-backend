import Database from "better-sqlite3";
import { config } from "./config.js";

let dbInstance;

export function getDb() {
  if (!dbInstance) {
    dbInstance = new Database(config.dbPath);
    initializeSchema(dbInstance);
  }
  return dbInstance;
}

function initializeSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      original_filename TEXT NOT NULL,
      stored_path TEXT NOT NULL,
      mime_type TEXT,
      size_bytes INTEGER,
      summary TEXT,
      markdown TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

export function createDocument({
  originalFilename,
  storedPath,
  mimeType,
  sizeBytes,
  summary,
  markdown
}) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO documents
      (original_filename, stored_path, mime_type, size_bytes, summary, markdown, created_at)
    VALUES
      (@originalFilename, @storedPath, @mimeType, @sizeBytes, @summary, @markdown, @createdAt)
  `);
  const createdAt = new Date().toISOString();
  const info = stmt.run({
    originalFilename,
    storedPath,
    mimeType,
    sizeBytes,
    summary,
    markdown,
    createdAt
  });
  return getDocumentById(info.lastInsertRowid);
}

export function listDocuments() {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT id, original_filename, created_at, summary
    FROM documents
    ORDER BY created_at DESC
  `);
  return stmt.all();
}

export function getDocumentById(id) {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT *
    FROM documents
    WHERE id = ?
  `);
  return stmt.get(id);
}

export function deleteDocumentById(id) {
  const db = getDb();
  const stmt = db.prepare(`
    DELETE FROM documents
    WHERE id = ?
  `);
  const result = stmt.run(id);
  return result.changes > 0;
}

export function getAllStoredPaths() {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT stored_path
    FROM documents
  `);
  return stmt.all().map((row) => row.stored_path);
}


