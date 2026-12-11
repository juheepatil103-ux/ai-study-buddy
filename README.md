# AI Study Buddy

An AI study assistant that answers questions from your own PDF notes instead of from general knowledge. Upload a PDF, ask a question, and get an answer based only on what your notes say.

**Live demo:** https://ai-study-buddy-app.onrender.com

> The backend runs on a free plan and sleeps when idle, so the first request
> after a quiet period can take about a minute. The AI also uses a free daily
> quota, so it may occasionally say the daily limit has been reached.

![AI Study Buddy screenshot](docs/screenshot.png)

## How it works (RAG)

1. **Upload:** a PDF is sent to the backend and its text is extracted.
2. **Chunk:** the text is split into overlapping pieces of about 1000 characters.
3. **Embed:** each chunk is turned into an embedding (a list of numbers that captures its meaning) using the Gemini embedding model.
4. **Retrieve:** when you ask a question, it is embedded too, and the 4 most similar chunks are found using cosine similarity.
5. **Answer:** those chunks and your question are sent to Gemini, which is told to answer only from them.

## Tech stack

- **Frontend:** React (Vite)
- **Backend:** Node.js, Express, Multer, pdf-parse
- **AI:** Google Gemini API (text generation and embeddings)
- **Database:** MongoDB Atlas
- **Hosting:** Render (backend web service and static frontend)

## Run it locally

You need Node.js and a Gemini API key from Google AI Studio.

```bash
git clone https://github.com/juheepatil103-ux/ai-study-buddy.git
cd ai-study-buddy
```

**Backend**

```bash
cd backend
npm install
```

Create a file named `.env` inside `backend` with this line:

```
GEMINI_API_KEY=your_key_here
```

Then start the server:

```bash
node server.js
```

**Frontend** (in a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

## Roadmap

- [x] PDF upload and text extraction
- [x] Chunking, embeddings and retrieval
- [x] Question answering from your notes
- [x] Quiz and flashcard generation
- [x] Clean card-based UI with tabs, flip flashcards and dark mode toggle
- [x] Confetti on a perfect quiz score
- [x] Saved documents in MongoDB with a document picker
- [x] Private documents per visitor (browser ID)
- [x] Request limits per visitor and friendly daily-limit message
- [x] Deployed online