import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
console.log("__dirname" , __dirname, __filename)
const ROOT_DIR = path.resolve(__dirname, "..");
const STORAGE_DIR = path.join(ROOT_DIR, "storage");
const UPLOAD_DIR = path.join(STORAGE_DIR, "uploads");
const DB_PATH = path.join(STORAGE_DIR, "documents.db");

// Ensure storage directories exist
for (const dir of [STORAGE_DIR, UPLOAD_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export const config = {
  port: process.env.PORT || 4000,
  geminiApiKey: process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-1.5-flash-latest",
  storageDir: STORAGE_DIR,
  uploadDir: UPLOAD_DIR,
  dbPath: DB_PATH
};

if (!config.geminiApiKey) {
  // eslint-disable-next-line no-console
  console.warn(
    "[WARN] GOOGLE_GEMINI_API_KEY (or GEMINI_API_KEY) is not set. AI processing will fail until this is configured."
  );
}


