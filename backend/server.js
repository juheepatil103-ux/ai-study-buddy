require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const pdfParse = require("pdf-parse");
const { MongoClient } = require("mongodb");
const { GoogleGenAI } = require("@google/genai");
const rateLimit = require("express-rate-limit");

const app = express();
const allowedOrigins = [process.env.FRONTEND_URL, "http://localhost:5173"].filter(Boolean);
app.use(cors({ origin: allowedOrigins }));app.use(express.json());
app.set("trust proxy", 1); // needed to see the real visitor address behind Render

const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please wait a few minutes and try again." },
});

const dailyLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "You've reached today's limit of 25 AI requests. Please come back tomorrow." },
});

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Upload limit reached. Please try again in a while." },
});

app.use(["/ask", "/quiz", "/flashcards"], aiLimiter, dailyLimiter);
app.use("/upload", uploadLimiter);
const visitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests." },
});
app.use("/visit", visitLimiter);

// Every request must carry a visitor id; it decides whose documents they see.
const OWNER_RE = /^[a-f0-9-]{36}$/;
app.use((req, res, next) => {
  if (req.method === "OPTIONS" || req.path === "/") return next();
  const owner = req.get("x-owner-id");
  if (!owner || !OWNER_RE.test(owner)) {
    return res.status(400).json({ error: "Missing visitor id" });
  }
  req.ownerId = owner;
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";
const EMBED_MODEL = "gemini-embedding-001";
const MAX_CHUNKS = 400; // keeps each saved document under MongoDB's size limit

// ---------- Saving documents in MongoDB ----------
const mongo = new MongoClient(process.env.MONGODB_URI);
let docsCol, visitsCol;
async function connectDb() {
  await mongo.connect();
  docsCol = mongo.db("studybuddy").collection("documents");
  await docsCol.createIndex({ ownerId: 1, id: 1 });
    visitsCol = mongo.db("studybuddy").collection("visitors");
  await visitsCol.createIndex({ ownerId: 1 }, { unique: true });
  console.log("Connected to MongoDB");
}

async function saveDoc(doc) {
  await docsCol.insertOne(doc);
}

async function loadDoc(id, ownerId) {
  if (!/^\d+$/.test(id || "")) return null; // ids are digits only
  return await docsCol.findOne(
    { id: id, ownerId: ownerId },
    { projection: { _id: 0 } }
  );
}

async function listDocs(ownerId) {
  return await docsCol
    .find(
      { ownerId: ownerId },
      { projection: { _id: 0, id: 1, name: 1, pages: 1, createdAt: 1 } }
    )
    .sort({ createdAt: -1 })
    .toArray();
}

async function deleteDoc(id, ownerId) {
  const result = await docsCol.deleteOne({ id: id, ownerId: ownerId });
  return result.deletedCount > 0;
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
    if (chunks.length === 0) {
      return res.status(400).json({ error: "This PDF has no readable text" });
    }
    if (chunks.length > MAX_CHUNKS) {
      return res.status(413).json({ error: "This PDF is too large. Try a smaller one." });
    }
    const embeddings = await embedTexts(chunks, "RETRIEVAL_DOCUMENT");

    const doc = {
      id: String(Date.now()),
      ownerId: req.ownerId,
      name: req.file.originalname,
      pages: data.numpages,
      createdAt: Date.now(),
      chunks: chunks,
      embeddings: embeddings,
    };
    await saveDoc(doc);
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

app.get("/documents", async (req, res) => {
  try {
    res.json({ documents: await listDocs(req.ownerId) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load documents" });
  }
});

app.delete("/documents/:id", async (req, res) => {
  try {
    const id = req.params.id;
    if (!/^\d+$/.test(id)) {
      return res.status(404).json({ error: "Document not found" });
    }
    const deleted = await deleteDoc(id, req.ownerId);
    if (!deleted) return res.status(404).json({ error: "Document not found" });
    res.json({ message: "Deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete the document" });
  }
});

app.get("/ask", async (req, res) => {
  try {
    const question = req.query.question;
    if (!question) {
      return res.status(400).json({ error: "Please provide a question" });
    }
    const doc = await loadDoc(req.query.docId, req.ownerId);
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
    const doc = await loadDoc(req.query.docId, req.ownerId);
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
    const doc = await loadDoc(req.query.docId, req.ownerId);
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

app.post("/visit", async (req, res) => {
  try {
    const now = Date.now();
    await visitsCol.updateOne(
      { ownerId: req.ownerId },
      {
        $setOnInsert: { firstSeen: now },
        $set: { lastSeen: now },
        $inc: { visits: 1 },
      },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not record the visit" });
  }
});

app.use((err, req, res, next) => {
  if (err && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "File too large. The limit is 10 MB." });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});
connectDb()
  .then(() => {
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => console.log("Server running on port " + PORT));  })
  .catch((error) => {
    console.error("Could not connect to MongoDB:", error.message);
    process.exit(1);
  });