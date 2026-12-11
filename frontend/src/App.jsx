import { useState, useEffect } from "react";
import "./App.css";
import confetti from "canvas-confetti";
import { apiFetch } from "./api";

function App() {
  const [mode, setMode] = useState("");
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem("theme");
    if (saved) return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  });

  const [docs, setDocs] = useState([]);
  const [docId, setDocId] = useState("");
    const [open, setOpen] = useState(false);
  const [uploadInfo, setUploadInfo] = useState("");

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);

  const [topic, setTopic] = useState("");
  const [quiz, setQuiz] = useState([]);
  const [picked, setPicked] = useState({});
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState("");

  const [cardTopic, setCardTopic] = useState("");
  const [cards, setCards] = useState([]);
  const [current, setCurrent] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [cardsLoading, setCardsLoading] = useState(false);
  const [cardsError, setCardsError] = useState("");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

   useEffect(() => {
    loadDocs();
    if (!sessionStorage.getItem("visited")) {
      sessionStorage.setItem("visited", "1");
      apiFetch("/visit", { method: "POST" }).catch(() => {});
    }
  }, []);

  async function loadDocs(selectId) {
    try {
      const res = await apiFetch("/documents");
      const data = await res.json();
      const list = data.documents || [];
      setDocs(list);
      if (selectId) {
        setDocId(selectId);
      } else {
        setDocId((prev) =>
          prev && list.some((d) => d.id === prev)
            ? prev
            : list.length > 0
            ? list[0].id
            : ""
        );
      }
    } catch (err) {
      setUploadInfo("Could not reach the server. Is the backend running?");
    }
  }

  function clearWork() {
    setAnswer("");
    setQuiz([]);
    setPicked({});
    setQuizError("");
    setCards([]);
    setCurrent(0);
    setShowBack(false);
    setCardsError("");
  }

    function selectDoc(id) {
    setOpen(false);
    if (id === docId) return;
    setDocId(id);
    clearWork();
  }

  async function deleteDoc(id) {
    if (!window.confirm("Delete this document?")) return;
    try {
      await apiFetch("/documents/" + id, {
        method: "DELETE",
      });
      if (id === docId) {
        setDocId("");
        clearWork();
      }
      await loadDocs();
    } catch (err) {
      setUploadInfo("Could not delete the document.");
    }
  }

  async function uploadPdf(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploadInfo("Uploading and saving... this can take a little while.");
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await apiFetch("/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.error) {
        setUploadInfo(data.error);
      } else {
        setUploadInfo(data.message + " — " + data.name + " (" + data.pages + " pages)");
        clearWork();
        await loadDocs(data.id);
      }
    } catch (err) {
      setUploadInfo("Could not reach the server. Is the backend running?");
    }
    e.target.value = "";
  }

  async function askQuestion() {
    if (!question.trim() || !docId) return;
    setLoading(true);
    setAnswer("");
    try {
      const res = await apiFetch(
        "/ask?question=" +
          encodeURIComponent(question) +
          "&docId=" + docId
      );
      const data = await res.json();
      setAnswer(data.answer || data.error);
    } catch (err) {
      setAnswer("Could not reach the server. Is the backend running?");
    }
    setLoading(false);
  }

  async function makeQuiz() {
    if (!docId) return;
    setQuizLoading(true);
    setQuiz([]);
    setPicked({});
    setQuizError("");
    try {
      const res = await apiFetch(
        "/quiz?topic=" +
          encodeURIComponent(topic) +
          "&docId=" + docId
      );
      const data = await res.json();
      if (data.error) {
        setQuizError(data.error);
      } else {
        setQuiz(data.quiz);
      }
    } catch (err) {
      setQuizError("Could not reach the server. Is the backend running?");
    }
    setQuizLoading(false);
  }

  function pick(qIndex, optIndex) {
    if (picked[qIndex] !== undefined) return;
    setPicked({ ...picked, [qIndex]: optIndex });
  }

  async function makeCards() {
    if (!docId) return;
    setCardsLoading(true);
    setCards([]);
    setCurrent(0);
    setShowBack(false);
    setCardsError("");
    try {
      const res = await apiFetch(
        "/flashcards?topic=" +
          encodeURIComponent(cardTopic) +
          "&docId=" + docId
      );
      const data = await res.json();
      if (data.error) {
        setCardsError(data.error);
      } else {
        setCards(data.cards);
      }
    } catch (err) {
      setCardsError("Could not reach the server. Is the backend running?");
    }
    setCardsLoading(false);
  }

  function goTo(n) {
    setCurrent(n);
    setShowBack(false);
  }

  const answered = Object.keys(picked).length;
  const score = quiz.filter((q, i) => picked[i] === q.answerIndex).length;

  useEffect(() => {
    if (quiz.length > 0 && answered === quiz.length && score === quiz.length) {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        confetti({ particleCount: 160, spread: 90, origin: { y: 0.6 } });
      }
    }
  }, [answered, score, quiz.length]);

  return (
    <div className="app">
      <div className="header">
        <button
          className="theme-toggle"
          title="Switch theme"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? "☀️" : "🌙"}
        </button>
        <h1>AI Study Buddy</h1>
        <p>Upload your notes, then ask, quiz and revise from them.</p>
      </div>

      <div className="card">
        <h2>Your documents</h2>
        <p className="hint">
          Upload a PDF with real text. Saved documents stay here after you close the app.
        </p>
        <input type="file" accept="application/pdf" onChange={uploadPdf} />
                        <p className="hint" style={{ marginTop: 10 }}>
          Your notes are stored on the server and sent to Google's Gemini API to
          answer your questions. Please don't upload anything private. Anonymous
          visit counts are kept.
        </p>
        {uploadInfo && <p className="status">{uploadInfo}</p>}

                {docs.length > 0 && (
          <div className="dropdown">
            <button className="dropdown-btn" onClick={() => setOpen(!open)}>
              <span className="doc-name">
                {docs.find((d) => d.id === docId)?.name || "Choose a document"}
              </span>
              <span className="doc-meta">
                {docs.length} saved {open ? "▲" : "▼"}
              </span>
            </button>

            {open && (
              <div className="dropdown-menu">
                {docs.map((d) => (
                  <div
                    key={d.id}
                    className={d.id === docId ? "doc selected" : "doc"}
                    onClick={() => selectDoc(d.id)}
                  >
                    <span className="doc-name">{d.name}</span>
                    <span className="doc-meta">{d.pages} pages</span>
                    <button
                      className="icon-btn"
                      title="Delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteDoc(d.id);
                      }}
                    >
                      🗑️
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="tabs">
        <button
          className={mode === "ask" ? "tab active" : "tab"}
          onClick={() => setMode("ask")}
        >
          Ask a question
        </button>
        <button
          className={mode === "quiz" ? "tab active" : "tab"}
          onClick={() => setMode("quiz")}
        >
          Quiz
        </button>
        <button
          className={mode === "cards" ? "tab active" : "tab"}
          onClick={() => setMode("cards")}
        >
          Flashcards
        </button>
      </div>

      {!docId && (
        <p className="status" style={{ textAlign: "center" }}>
          Upload a PDF or choose a saved document to begin.
        </p>
      )}

      {docId && mode === "" && (
        <p className="status" style={{ textAlign: "center" }}>
          Pick what you want to do above.
        </p>
      )}

      {docId && mode === "ask" && (
        <div className="card">
          <h2>Ask a question</h2>
          <p className="hint">Answers come only from the selected document.</p>
          <div className="row">
            <input
              className="input"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && askQuestion()}
              placeholder="Ask a question..."
            />
            <button className="btn" onClick={askQuestion}>
              Ask
            </button>
          </div>
          {loading && <p className="status">Thinking...</p>}
          {answer && <div className="answer">{answer}</div>}
        </div>
      )}

      {docId && mode === "quiz" && (
        <div className="card">
          <h2>Test yourself</h2>
          <p className="hint">Leave the topic empty to cover the whole document.</p>
          <div className="row">
            <input
              className="input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && makeQuiz()}
              placeholder="Topic (optional)"
            />
            <button className="btn" onClick={makeQuiz}>
              Make quiz
            </button>
          </div>
          {quizLoading && <p className="status">Creating your quiz...</p>}
          {quizError && <p className="status">{quizError}</p>}

          {quiz.map((q, qi) => (
            <div className="question" key={qi}>
              <p>
                {qi + 1}. {q.question}
              </p>
              {q.options.map((opt, oi) => {
                const done = picked[qi] !== undefined;
                let cls = "option";
                if (done && q.answerIndex === oi) cls += " correct";
                else if (done && picked[qi] === oi) cls += " wrong";
                return (
                  <button
                    key={oi}
                    className={cls}
                    disabled={done}
                    onClick={() => pick(qi, oi)}
                  >
                    {opt}
                  </button>
                );
              })}
              {picked[qi] !== undefined && (
                <p className="explain">{q.explanation}</p>
              )}
            </div>
          ))}

          {quiz.length > 0 && (
            <p className="score">
              Score: {score} / {quiz.length}
              {answered < quiz.length ? " (" + answered + " answered)" : ""}
              {answered === quiz.length && score === quiz.length
                ? " 🎉 Perfect score!"
                : ""}
            </p>
          )}
        </div>
      )}

      {docId && mode === "cards" && (
        <div className="card">
          <h2>Flashcards</h2>
          <p className="hint">Click a card to flip it.</p>
          <div className="row">
            <input
              className="input"
              value={cardTopic}
              onChange={(e) => setCardTopic(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && makeCards()}
              placeholder="Topic (optional)"
            />
            <button className="btn" onClick={makeCards}>
              Make flashcards
            </button>
          </div>
          {cardsLoading && (
            <p className="status">Creating your flashcards...</p>
          )}
          {cardsError && <p className="status">{cardsError}</p>}

          {cards.length > 0 && (
            <div className="viewer">
              <p className="counter">
                Card {current + 1} of {cards.length}
              </p>
              <div
                className={showBack ? "flip flipped" : "flip"}
                onClick={() => setShowBack(!showBack)}
              >
                <div className="flip-inner">
                  <div className="face front">{cards[current].front}</div>
                  <div className="face back-face">{cards[current].back}</div>
                </div>
              </div>
              <div className="row nav">
                <button
                  className="btn secondary"
                  disabled={current === 0}
                  onClick={() => goTo(current - 1)}
                >
                  Previous
                </button>
                <button
                  className="btn"
                  disabled={current === cards.length - 1}
                  onClick={() => goTo(current + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;