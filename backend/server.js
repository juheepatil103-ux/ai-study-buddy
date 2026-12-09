require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");
const multer = require("multer");
const pdfParse = require("pdf-parse");

const upload = multer({ storage: multer.memoryStorage() });
let documentText = "";
let chunks = [];

function chunkText(text, size = 1000, overlap = 200) {
  const result = [];
  let start = 0;
  while (start < text.length) {
    result.push(text.slice(start, start + size));
    start += size - overlap;
  }
  return result;
}

function chunkText(text, size = 1000, overlap = 200) {
  const result = [];
  let start = 0;
  while (start < text.length) {
    result.push(text.slice(start, start + size));
    start += size - overlap;
  }
  return result;
}

const EMBED_MODEL = "gemini-embedding-001";
let chunkEmbeddings = [];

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

const app = express();
app.use(cors());
app.use(express.json());

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash";

app.get("/", (req, res) => {
  res.json({ message: "Study Buddy backend is running" });
});

function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

app.get("/ask", async (req, res) => {
  try {
    const question = req.query.question;
    if (!question) {
      return res.status(400).json({ error: "Please provide a question" });
    }
    if (chunks.length === 0) {
      return res.json({ answer: "Please upload a PDF first." });
    }

    const [queryEmbedding] = await embedTexts([question], "RETRIEVAL_QUERY");

    const scored = chunks.map((text, i) => ({
      text: text,
      score: cosineSimilarity(queryEmbedding, chunkEmbeddings[i]),
    }));
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 4);

    const context = top
      .map((c, i) => "[Part " + (i + 1) + "]\n" + c.text)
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

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    const data = await pdfParse(req.file.buffer);
    documentText = data.text;
        
    chunks = chunkText(documentText);
    console.log("Created " + chunks.length + " chunks");
        chunkEmbeddings = await embedTexts(chunks, "RETRIEVAL_DOCUMENT");
    console.log(
      "Embedded " + chunkEmbeddings.length + " chunks, " +
      chunkEmbeddings[0].length + " numbers each"
    );
    res.json({
      message: "PDF read successfully",
      pages: data.numpages,
      characters: data.text.length,
      preview: data.text.slice(0, 300),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not read the PDF" });
  }
});
async function getTopChunks(query, k) {
  const [queryEmbedding] = await embedTexts([query], "RETRIEVAL_QUERY");
  return chunks
    .map((text, i) => ({
      text: text,
      score: cosineSimilarity(queryEmbedding, chunkEmbeddings[i]),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((c) => c.text);
}

app.get("/quiz", async (req, res) => {
  try {
    if (chunks.length === 0) {
      return res.json({ error: "Please upload a PDF first." });
    }

    const topic = req.query.topic;
    let selected;
    if (topic && topic.trim()) {
      selected = await getTopChunks(topic, 5);
    } else {
      const step = Math.max(1, Math.floor(chunks.length / 6));
      selected = chunks.filter((_, i) => i % step === 0).slice(0, 6);
    }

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

    const quiz = JSON.parse(response.text);
    res.json({ quiz: quiz });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not generate the quiz" });
  }
});
app.get("/flashcards", async (req, res) => {
  try {
    if (chunks.length === 0) {
      return res.json({ error: "Please upload a PDF first." });
    }

    const topic = req.query.topic;
    let selected;
    if (topic && topic.trim()) {
      selected = await getTopChunks(topic, 5);
    } else {
      const step = Math.max(1, Math.floor(chunks.length / 6));
      selected = chunks.filter((_, i) => i % step === 0).slice(0, 6);
    }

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

    const cards = JSON.parse(response.text);
    res.json({ cards: cards });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not generate flashcards" });
  }
});
app.listen(5000, () => console.log("Server running on port 5000"));