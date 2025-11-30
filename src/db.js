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
    CREATE TABLE IF NOT EXISTS folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      folder_id INTEGER,
      original_filename TEXT NOT NULL,
      stored_path TEXT NOT NULL,
      mime_type TEXT,
      size_bytes INTEGER,
      summary TEXT,
      markdown TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(folder_id) REFERENCES folders(id) ON DELETE CASCADE
    );
  `);
}

// --- Folder Operations ---

export function createFolder(name) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO folders (name, created_at)
    VALUES (@name, @createdAt)
  `);
  const createdAt = new Date().toISOString();
  const info = stmt.run({ name, createdAt });
  return getFolderById(info.lastInsertRowid);
}

export function listFolders() {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT * FROM folders ORDER BY created_at DESC
  `);
  return stmt.all();
}

export function getFolderById(id) {
  const db = getDb();
  const stmt = db.prepare(`SELECT * FROM folders WHERE id = ?`);
  return stmt.get(id);
}

export function deleteFolderById(id) {
  const db = getDb();
  const stmt = db.prepare(`DELETE FROM folders WHERE id = ?`);
  const result = stmt.run(id);
  return result.changes > 0;
}

// --- Document Operations ---

export function createDocument({
  folderId,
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
      (folder_id, original_filename, stored_path, mime_type, size_bytes, summary, markdown, created_at)
    VALUES
      (@folderId, @originalFilename, @storedPath, @mimeType, @sizeBytes, @summary, @markdown, @createdAt)
  `);
  const createdAt = new Date().toISOString();
  const info = stmt.run({
    folderId: folderId || null,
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

export function listDocuments(folderId = undefined) {
  const db = getDb();
  let sql = `
    SELECT id, folder_id, original_filename, created_at, summary
    FROM documents
  `;
  
  if (folderId !== undefined) {
    if (folderId === null) {
       sql += ` WHERE folder_id IS NULL`;
    } else {
       sql += ` WHERE folder_id = ?`;
    }
  }
  
  sql += ` ORDER BY created_at DESC`;
  
  const stmt = db.prepare(sql);
  return (folderId !== undefined && folderId !== null) ? stmt.all(folderId) : stmt.all();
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
