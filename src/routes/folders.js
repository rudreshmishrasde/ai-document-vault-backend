import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { config } from "../config.js";
import {
  createDocument,
  listDocuments,
  createFolder,
  listFolders,
  getFolderById,
  deleteFolderById
} from "../db.js";
import { processDocumentWithAI } from "../services/ai.js";

const router = express.Router();

// Multer Setup
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    // Physical storage strategy: unique folder per upload batch to avoid collisions
    if (!req.uploadBatchId) {
      req.uploadBatchId = Date.now().toString();
    }
    const uploadPath = path.join(config.uploadDir, req.uploadBatchId);
    
    try {
      await fs.mkdir(uploadPath, { recursive: true });
      cb(null, uploadPath);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^\w.\-]+/g, "_");
    cb(null, safeName);
  }
});

const upload = multer({ storage });

// --- Folder Management ---

// List all folders
router.get("/", (req, res) => {
  const folders = listFolders();
  res.json(folders);
});

// Create a new folder
router.post("/", (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Folder name is required" });
  
  try {
    const folder = createFolder(name);
    res.status(201).json(folder);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ error: "Failed to create folder" });
  }
});

// Delete a folder (and contents)
router.delete("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid folder id" });
  
  try {
    // 1. Find docs in this folder to physically delete them
    const docs = listDocuments(id);
    docs.forEach(d => {
       if (d.stored_path) {
         fs.unlink(path.resolve(d.stored_path)).catch(() => {});
         // Ideally remove parent dir if empty, but batch folders make this tricky.
         // Keeping it simple: delete file.
       }
    });
    
    // 2. Delete DB record (cascade handles docs)
    deleteFolderById(id);
    
    // 3. Return remaining folders so FE can update
    const remainingFolders = listFolders();
    res.json({ success: true, folders: remainingFolders });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ error: "Failed to delete folder" });
  }
});

// --- Folder Content ---

// List documents in a specific folder
router.get("/:id/documents", (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid folder id" });
  
  const docs = listDocuments(id);
  res.json(docs);
});

// Upload documents TO a specific folder
router.post("/:id/upload", upload.array("files"), async (req, res) => {
  const folderId = Number(req.params.id);
  if (Number.isNaN(folderId)) return res.status(400).json({ error: "Invalid folder id" });
  
  const folder = getFolderById(folderId);
  if (!folder) return res.status(404).json({ error: "Folder not found" });

  const files = req.files || [];
  if (!files.length) {
    return res.status(400).json({ error: "No files uploaded" });
  }

  const results = [];
  for (const file of files) {
    try {
      const { path: storedPath, originalname, mimetype, size } = file;
      const { summary, markdown } = await processDocumentWithAI(storedPath, originalname);

      const doc = createDocument({
        folderId,
        originalFilename: originalname,
        storedPath,
        mimeType: mimetype,
        sizeBytes: size,
        summary,
        markdown,
      });

      results.push(doc);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Error processing upload", err);
      results.push({ error: true, message: "Processing failed", details: err.message });
    }
  }

  // Return updated list for this folder
  const currentDocs = listDocuments(folderId);
  res.status(201).json({ uploaded: results, documents: currentDocs });
});

export default router;

