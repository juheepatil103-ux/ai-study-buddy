require("dotenv").config();
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const pdfParse = require("pdf-parse");
const { GoogleGenAI } = require("@google/genai");

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash";
const EMBED_MODEL = "gemini-embedding-001";

// ---------- Saving documents on disk ----------
const DATA_DIR = path.join(__dirname, "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

function docPath(id) {
  return path.join(DATA_DIR, id + ".json");
}

function saveDoc(doc) {
  fs.writeFileSync(docPath(doc.id), JSON.stringify(doc));
}

function loadDoc(id) {
  if (!/^\d+$/.test(id || "")) return null; // ids are digits only
  const p = docPath(id);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function listDocs() {
  return fs
    .readdirSync(DATA_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const d = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf8"));
      return { id: d.id, name: d.name, pages: d.pages, createdAt: d.createdAt };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

// ---------- Chunking, embeddings, search ----------
function chunkText(text, size = 1000, overlap = 200) {
  const result = [];
  let start = 0;
  while (start < text.length) {
    result.push(text.slice(start, start + size));
    start += size - overlap;
  }
  return result;
}

async function embedTexts(texts, taskType) {
  const all = [];
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50);
    const response = await ai.models.embedContent({
      model: EMBED_MODEL,
      contents: batch,
      config: { taskType: taskType },
    });
    all.push(...response.embeddings.map((e) => e.values));
  }
  return all;
}

function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function getTopChunks(doc, query, k) {
  const [queryEmbedding] = await embedTexts([query], "RETRIEVAL_QUERY");
  return doc.chunks
    .map((text, i) => ({
      text: text,
      score: cosineSimilarity(queryEmbedding, doc.embeddings[i]),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((c) => c.text);
}

function spreadChunks(doc) {
  const step = Math.max(1, Math.floor(doc.chunks.length / 6));
  return doc.chunks.filter((_, i) => i % step === 0).slice(0, 6);
}

// ---------- Routes ----------
app.get("/", (req, res) => {
  res.json({ message: "Study Buddy backend is running" });
});

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    const data = await pdfParse(req.file.buffer);
    const chunks = chunkText(data.text);
    const embeddings = await embedTexts(chunks, "RETRIEVAL_DOCUMENT");

    const doc = {
      id: String(Date.now()),
      name: req.file.originalname,
      pages: data.numpages,
      createdAt: Date.now(),
      chunks: chunks,
      embeddings: embeddings,
    };
    saveDoc(doc);
    console.log("Saved '" + doc.name + "' with " + chunks.length + " chunks");

    res.json({
      message: "PDF saved",
      id: doc.id,
      name: doc.name,
      pages: doc.pages,
      characters: data.text.length,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not read the PDF" });
  }
});

app.get("/documents", (req, res) => {
  res.json({ documents: listDocs() });
});

app.delete("/documents/:id", (req, res) => {
  const doc = loadDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "Document not found" });
  fs.unlinkSync(docPath(doc.id));
  res.json({ message: "Deleted" });
});

app.get("/ask", async (req, res) => {
  try {
    const question = req.query.question;
    if (!question) {
      return res.status(400).json({ error: "Please provide a question" });
    }
    const doc = loadDoc(req.query.docId);
    if (!doc) {
      return res.json({ answer: "Please choose or upload a document first." });
    }

    const top = await getTopChunks(doc, question, 4);
    const context = top
      .map((c, i) => "[Part " + (i + 1) + "]\n" + c)
      .join("\n\n");

    const prompt =
      "You are a study assistant. Answer the question using ONLY the notes below. " +
      "If the answer is not in the notes, say that the notes do not cover it. " +
      "The notes were extracted from a PDF, so some words may be missing spaces; read them carefully.\n\n" +
      "NOTES:\n" + context + "\n\nQUESTION: " + question;

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
    });
    res.json({ answer: response.text });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.get("/quiz", async (req, res) => {
  try {
    const doc = loadDoc(req.query.docId);
    if (!doc) {
      return res.json({ error: "Please choose or upload a document first." });
    }

    const topic = req.query.topic;
    const selected =
      topic && topic.trim() ? await getTopChunks(doc, topic, 5) : spreadChunks(doc);

    const prompt =
      "Create 5 multiple-choice questions based ONLY on the notes below. " +
      "The notes were extracted from a PDF, so some words may be missing spaces; read them carefully. " +
      "Return a JSON array. Each item must have: " +
      '"question" (string), "options" (array of exactly 4 strings), ' +
      '"answerIndex" (number from 0 to 3, the correct option), ' +
      'and "explanation" (one short sentence).\n\nNOTES:\n' +
      selected.join("\n\n");

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });
    res.json({ quiz: JSON.parse(response.text) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not generate the quiz" });
  }
});

app.get("/flashcards", async (req, res) => {
  try {
    const doc = loadDoc(req.query.docId);
    if (!doc) {
      return res.json({ error: "Please choose or upload a document first." });
    }

    const topic = req.query.topic;
    const selected =
      topic && topic.trim() ? await getTopChunks(doc, topic, 5) : spreadChunks(doc);

    const prompt =
      "Create 8 flashcards based ONLY on the notes below. " +
      "The notes were extracted from a PDF, so some words may be missing spaces; read them carefully. " +
      "Return a JSON array. Each item must have: " +
      '"front" (a short question or key term) and ' +
      '"back" (a clear answer in 1 to 2 sentences).\n\nNOTES:\n' +
      selected.join("\n\n");

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });
    res.json({ cards: JSON.parse(response.text) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not generate flashcards" });
  }
});

app.listen(5000, () => console.log("Server running on port 5000"));