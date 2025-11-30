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
  destination: (req, file, cb) => {
    cb(null, config.uploadDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeName = file.originalname.replace(/[^\w.\-]+/g, "_");
    cb(null, `${timestamp}-${safeName}`);
  }
});

const upload = multer({ storage });

router.get("/", (req, res) => {
  const docs = listDocuments();
  res.json(docs);
});

// Cleanup endpoints - must be before /:id route
router.delete("/cleanup/orphaned", async (req, res) => {
  try {
    const files = await fs.readdir(config.uploadDir);
    const dbPaths = getAllStoredPaths();
    const dbPathSet = new Set(dbPaths.map((p) => path.basename(p)));

    const deletedFiles = [];
    const errors = [];

    for (const file of files) {
      const filePath = path.join(config.uploadDir, file);
      const stats = await fs.stat(filePath);
      if (stats.isFile() && !dbPathSet.has(file)) {
        try {
          await fs.unlink(filePath);
          deletedFiles.push(file);
        } catch (err) {
          errors.push({ file, error: err.message });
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

router.get("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: "Invalid document id" });
  }
  const doc = getDocumentById(id);
  if (!doc) {
    return res.status(404).json({ error: "Document not found" });
  }
  res.json(doc);
});

router.get("/:id/file", (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: "Invalid document id" });
  }
  const doc = getDocumentById(id);
  if (!doc) {
    return res.status(404).json({ error: "Document not found" });
  }
  return res.sendFile(path.resolve(doc.stored_path));
});

router.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: "Invalid document id" });
  }
  const doc = getDocumentById(id);
  if (!doc) {
    return res.status(404).json({ error: "Document not found" });
  }

  try {
    if (doc.stored_path) {
      await fs.unlink(path.resolve(doc.stored_path)).catch(() => {});
    }
    const deleted = deleteDocumentById(id);
    if (!deleted) {
      return res.status(500).json({ error: "Failed to delete document record" });
    }
    const remaining = listDocuments();
    return res.json({ success: true, documents: remaining });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Error deleting document", err);
    return res.status(500).json({ error: "Failed to delete document" });
  }
});

router.post("/upload", upload.array("files"), async (req, res) => {
  const files = req.files || [];
  if (!files.length) {
    return res.status(400).json({ error: "No files uploaded" });
  }

  const results = [];
  for (const file of files) {
    try {
      const { path: storedPath, originalname, mimetype, size } = file;

      const { summary, markdown } = await processDocumentWithAI(
        storedPath,
        originalname
      );

      const doc = createDocument({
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
      results.push({
        error: true,
        message: "Failed to process one of the files",
        details: err.message
      });
    }
  }

  const allDocuments = listDocuments();
  res.status(201).json({ uploaded: results, documents: allDocuments });
});

export default router;


