import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { config } from "./config.js";
import documentsRouter from "./routes/documents.js";
import foldersRouter from "./routes/folders.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/documents", documentsRouter);
app.use("/api/folders", foldersRouter);

// Optional: serve uploaded files statically under /files
app.use(
  "/files",
  express.static(path.join(config.uploadDir), {
    fallthrough: true
  })
);

const port = config.port;

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`AI Document Vault backend listening on http://localhost:${port}`);
});


