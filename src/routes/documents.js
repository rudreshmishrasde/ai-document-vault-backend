import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { config } from "../config.js";
import {
  createDocument,
  listDocuments,
  getDocumentById,
  deleteDocumentById,
  getAllStoredPaths
} from "../db.js";
import { processDocumentWithAI } from "../services/ai.js";

const router = express.Router();

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    // Physical storage: unique folder per upload batch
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

// List ROOT documents (folder_id is NULL)
router.get("/", (req, res) => {
  // If query param ?folderId=null or missing, return root docs
  const docs = listDocuments(null);
  res.json(docs);
});

router.get("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const doc = getDocumentById(id);
  if (!doc) return res.status(404).json({ error: "Not found" });
  res.json(doc);
});

router.get("/:id/file", (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const doc = getDocumentById(id);
  if (!doc) return res.status(404).json({ error: "Not found" });
  return res.sendFile(path.resolve(doc.stored_path));
});

router.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const doc = getDocumentById(id);
  if (!doc) return res.status(404).json({ error: "Not found" });

  try {
    if (doc.stored_path) {
      await fs.unlink(path.resolve(doc.stored_path)).catch(() => {});
      // Attempt to clean up parent dir if empty
      const dirPath = path.dirname(path.resolve(doc.stored_path));
      if (dirPath.startsWith(path.resolve(config.uploadDir)) && dirPath !== path.resolve(config.uploadDir)) {
        await fs.rmdir(dirPath).catch(() => {}); 
      }
    }
    deleteDocumentById(id);
    
    // Determine which list to return. Since we don't know the folderId easily here (unless we fetched doc first),
    // and this route is generic, we'll return the list from where the doc came.
    // doc.folder_id tells us where it was.
    const remaining = listDocuments(doc.folder_id); // Return list for the same context
    return res.json({ success: true, documents: remaining });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
});

// Upload to ROOT
router.post("/upload", upload.array("files"), async (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: "No files" });

  const results = [];
  for (const file of files) {
    try {
      const { path: storedPath, originalname, mimetype, size } = file;
      const { summary, markdown } = await processDocumentWithAI(storedPath, originalname);

      const doc = createDocument({
        folderId: null, // Root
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
      console.error(err);
      results.push({ error: true, message: err.message });
    }
  }

  // Return updated ROOT list
  const currentDocs = listDocuments(null);
  res.status(201).json({ uploaded: results, documents: currentDocs });
});

// Cleanup endpoints - must be before /:id route
router.delete("/cleanup/orphaned", async (req, res) => {
  try {
    const files = await fs.readdir(config.uploadDir, { withFileTypes: true });
    const dbPaths = getAllStoredPaths();
    const dbPathSet = new Set(dbPaths.map((p) => path.resolve(p)));

    const deletedFiles = [];
    const errors = [];

    // Helper to process directories recursively could be added, but for now 
    // we handle the flat structure or single-level folders we just introduced.
    
    // We'll iterate strictly over the new folder structure (session_ids)
    for (const dirent of files) {
      const fullPath = path.join(config.uploadDir, dirent.name);
      
      if (dirent.isDirectory()) {
         // Check files inside directory
         const innerFiles = await fs.readdir(fullPath);
         for (const innerFile of innerFiles) {
           const innerPath = path.join(fullPath, innerFile);
           if (!dbPathSet.has(path.resolve(innerPath))) {
              try {
                await fs.unlink(innerPath);
                deletedFiles.push(path.join(dirent.name, innerFile));
              } catch (err) {
                errors.push({ file: innerPath, error: err.message });
              }
           }
         }
         // Try to cleanup empty dir
         await fs.rmdir(fullPath).catch(() => {});
      } else {
        // Handle legacy flat files
        if (!dbPathSet.has(path.resolve(fullPath))) {
          try {
            await fs.unlink(fullPath);
            deletedFiles.push(dirent.name);
          } catch (err) {
            errors.push({ file: fullPath, error: err.message });
          }
        }
      }
    }

    return res.json({
      success: true,
      deletedCount: deletedFiles.length,
      deletedFiles,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Error cleaning up orphaned files", err);
    return res.status(500).json({ error: "Failed to clean up orphaned files" });
  }
});

export default router;
