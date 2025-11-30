import { GoogleGenerativeAI } from "@google/generative-ai";
import fs from "fs/promises";
import path from "path";
import { createRequire } from "module";
import { config } from "../config.js";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

const genAI = config.geminiApiKey ? new GoogleGenerativeAI(config.geminiApiKey) : null;
const model = genAI ? genAI.getGenerativeModel({ model: config.geminiModel }) : null;

async function extractTextFromFile(filePath, ext) {
  if (ext === ".pdf") {
    const buffer = await fs.readFile(filePath);
    const data = await pdfParse(buffer);
    return data.text || "";
  }
  
  // For text files, read as UTF-8
  try {
    return await fs.readFile(filePath, "utf8");
  } catch {
    // Fallback: try to read as binary and coerce to UTF-8-ish string
    const buffer = await fs.readFile(filePath);
    return buffer.toString("utf8");
  }
}

export async function processDocumentWithAI(filePath, originalFilename) {
  if (!model) {
    throw new Error("Google Gemini API key is not configured");
  }

  const ext = path.extname(originalFilename || "").toLowerCase();
  const raw = await extractTextFromFile(filePath, ext);

  const prompt = buildPrompt(raw, originalFilename, ext);

  let generation;
  try {
    generation = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 4000
      }
    });
  } catch (err) {
    const modelHint =
      err?.message && err.message.includes("not found")
        ? `Model "${config.geminiModel}" is unavailable for this API key/version. Set GEMINI_MODEL to a supported option (e.g. gemini-1.5-flash-latest or gemini-1.0-pro) and restart.`
        : "";
    throw new Error(
      `Gemini generateContent failed: ${err?.message || err}${modelHint ? ` | ${modelHint}` : ""}`
    );
  }

  const textPart = generation?.response?.text?.() || "";

  const { summary, markdown } = extractSummaryAndMarkdown(textPart);
  return { summary, markdown };
}

function buildPrompt(text, filename, ext) {
  return `
You are helping build an AI-powered document management system.

The user has uploaded a document${filename ? ` named "${filename}"` : ""}${
    ext ? ` (extension: ${ext})` : ""
  }.

Document content:
----------------
${text.slice(0, 50000)}
----------------

Tasks:
1. Produce a comprehensive, detailed summary of the document. The summary should:
   - Cover all major topics, sections, and key points discussed in the document
   - Include important details, concepts, and findings
   - Be thorough enough that someone reading the summary gets a complete understanding of the document's content
   - Be well-structured and organized
   - Aim for 10-20 sentences or more if the document is substantial

2. Produce a cleaned-up Markdown version of the document, preserving key structure with headings, bullet points, and emphasis where appropriate.

Output format:
Return ONLY valid JSON, with no surrounding backticks or explanation, in the following shape:
{
  "summary": "comprehensive detailed summary here covering all major points",
  "markdown": "# Title..."
}
`;
}

function extractSummaryAndMarkdown(rawText) {
  let summary = "";
  let markdown = "";

  const trimmed = rawText.trim();

  try {
    const jsonStart = trimmed.indexOf("{");
    const jsonEnd = trimmed.lastIndexOf("}");
    const jsonString =
      jsonStart !== -1 && jsonEnd !== -1
        ? trimmed.slice(jsonStart, jsonEnd + 1)
        : trimmed;

    const parsed = JSON.parse(jsonString);
    summary = typeof parsed.summary === "string" ? parsed.summary : "";
    markdown = typeof parsed.markdown === "string" ? parsed.markdown : "";
  } catch {
    // Fallback: treat entire text as both summary and markdown
    summary = trimmed.slice(0, 600);
    markdown = trimmed;
  }

  return {
    summary: summary || "Summary not available.",
    markdown: markdown || "Markdown rendering not available."
  };
}


