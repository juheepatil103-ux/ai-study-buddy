import { useState } from "react";
import "./App.css";

function App() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState("");

  const [topic, setTopic] = useState("");
  const [quiz, setQuiz] = useState([]);
  const [picked, setPicked] = useState({});
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState("");

  const [cardTopic, setCardTopic] = useState("");
  const [cards, setCards] = useState([]);
  const [flipped, setFlipped] = useState({});
  const [cardsLoading, setCardsLoading] = useState(false);
  const [cardsError, setCardsError] = useState("");

  async function uploadPdf(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploadInfo("Uploading...");
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch("http://localhost:5000/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.error) {
        setUploadInfo(data.error);
      } else {
        setUploadInfo(
          data.message + " — " + data.pages + " pages, " +
          data.characters + " characters."
        );
      }
    } catch (err) {
      setUploadInfo("Could not reach the server. Is the backend running?");
    }
  }

  async function askQuestion() {
    if (!question.trim()) return;
    setLoading(true);
    setAnswer("");
    try {
      const res = await fetch(
        "http://localhost:5000/ask?question=" + encodeURIComponent(question)
      );
      const data = await res.json();
      setAnswer(data.answer || data.error);
    } catch (err) {
      setAnswer("Could not reach the server. Is the backend running?");
    }
    setLoading(false);
  }

  async function makeQuiz() {
    setQuizLoading(true);
    setQuiz([]);
    setPicked({});
    setQuizError("");
    try {
      const res = await fetch(
        "http://localhost:5000/quiz?topic=" + encodeURIComponent(topic)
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
    setCardsLoading(true);
    setCards([]);
    setFlipped({});
    setCardsError("");
    try {
      const res = await fetch(
        "http://localhost:5000/flashcards?topic=" + encodeURIComponent(cardTopic)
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

  function flip(i) {
    setFlipped({ ...flipped, [i]: !flipped[i] });
  }

  const answered = Object.keys(picked).length;
  const score = quiz.filter((q, i) => picked[i] === q.answerIndex).length;

  return (
    <div className="app">
      <div className="header">
        <h1>AI Study Buddy</h1>
        <p>Upload your notes, then ask, quiz and revise from them.</p>
      </div>

      <div className="card">
        <h2>1. Upload your notes</h2>
        <p className="hint">Choose a PDF that contains real text.</p>
        <input type="file" accept="application/pdf" onChange={uploadPdf} />
        {uploadInfo && <p className="status">{uploadInfo}</p>}
      </div>

      <div className="card">
        <h2>2. Ask a question</h2>
        <p className="hint">Answers come only from your uploaded notes.</p>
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

      <div className="card">
        <h2>3. Test yourself</h2>
        <p className="hint">Leave the topic empty to cover your whole PDF.</p>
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
          </p>
        )}
      </div>

      <div className="card">
        <h2>4. Flashcards</h2>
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
        {cardsLoading && <p className="status">Creating your flashcards...</p>}
        {cardsError && <p className="status">{cardsError}</p>}

        <div className="cards">
          {cards.map((c, i) => (
            <div
              key={i}
              className={flipped[i] ? "flashcard back" : "flashcard"}
              onClick={() => flip(i)}
            >
              {flipped[i] ? c.back : c.front}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default App;