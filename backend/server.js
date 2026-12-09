require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");

const app = express();
app.use(cors());
app.use(express.json());

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash";

app.get("/", (req, res) => {
  res.json({ message: "Study Buddy backend is running" });
});

app.get("/ask", async (req, res) => {
  try {
    const question = req.query.question;
    if (!question) {
      return res.status(400).json({ error: "Please provide a question" });
    }
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: question,
    });
    res.json({ answer: response.text });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.listen(5000, () => console.log("Server running on port 5000"));