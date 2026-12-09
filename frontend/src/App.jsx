import { useState } from "react";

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
    <div style={{ maxWidth: 700, margin: "40px auto", padding: 20 }}>
      <h1>AI Study Buddy</h1>

      <h3>1. Upload your notes (PDF)</h3>
      <input type="file" accept="application/pdf" onChange={uploadPdf} />
      <p style={{ whiteSpace: "pre-wrap" }}>{uploadInfo}</p>

      <h3>2. Ask a question</h3>
      <input
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="Ask a question..."
        style={{ width: "70%", padding: 10, fontSize: 16 }}
      />
      <button
        onClick={askQuestion}
        style={{ padding: 10, marginLeft: 8, fontSize: 16 }}
      >
        Ask
      </button>
      {loading && <p>Thinking...</p>}
      <p style={{ whiteSpace: "pre-wrap", textAlign: "left" }}>{answer}</p>

      <h3>3. Test yourself</h3>
      <input
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        placeholder="Topic (optional)"
        style={{ width: "70%", padding: 10, fontSize: 16 }}
      />
      <button
        onClick={makeQuiz}
        style={{ padding: 10, marginLeft: 8, fontSize: 16 }}
      >
        Make quiz
      </button>
      {quizLoading && <p>Creating your quiz...</p>}
      {quizError && <p>{quizError}</p>}

      {quiz.map((q, qi) => (
        <div
          key={qi}
          style={{
            border: "1px solid #ccc",
            borderRadius: 8,
            padding: 14,
            marginTop: 16,
            textAlign: "left",
          }}
        >
          <p>
            <b>
              {qi + 1}. {q.question}
            </b>
          </p>
          {q.options.map((opt, oi) => {
            const isPicked = picked[qi] === oi;
            const isCorrect = q.answerIndex === oi;
            const done = picked[qi] !== undefined;
            let bg = "white";
            if (done && isCorrect) bg = "#c8f7c5";
            else if (done && isPicked) bg = "#f7c5c5";
            return (
              <button
                key={oi}
                onClick={() => pick(qi, oi)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: 10,
                  marginTop: 6,
                  fontSize: 15,
                  background: bg,
                  color: "black",
                  border: "1px solid #aaa",
                  borderRadius: 6,
                  cursor: done ? "default" : "pointer",
                }}
              >
                {opt}
              </button>
            );
          })}
          {picked[qi] !== undefined && (
            <p style={{ marginTop: 10 }}>
              <i>{q.explanation}</i>
            </p>
          )}
        </div>
      ))}

      {quiz.length > 0 && (
        <h3>
          Score: {score} / {quiz.length}
          {answered < quiz.length ? " (" + answered + " answered)" : ""}
        </h3>
      )}

      <h3>4. Flashcards</h3>
      <input
        value={cardTopic}
        onChange={(e) => setCardTopic(e.target.value)}
        placeholder="Topic (optional)"
        style={{ width: "70%", padding: 10, fontSize: 16 }}
      />
      <button
        onClick={makeCards}
        style={{ padding: 10, marginLeft: 8, fontSize: 16 }}
      >
        Make flashcards
      </button>
      {cardsLoading && <p>Creating your flashcards...</p>}
      {cardsError && <p>{cardsError}</p>}
      {cards.length > 0 && <p>Click a card to flip it.</p>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: 12,
          marginTop: 12,
        }}
      >
        {cards.map((c, i) => (
          <div
            key={i}
            onClick={() => flip(i)}
            style={{
              minHeight: 130,
              padding: 16,
              borderRadius: 10,
              border: "1px solid #aaa",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              background: flipped[i] ? "#e6e1ff" : "#ffffff",
              color: "black",
              fontWeight: flipped[i] ? 400 : 600,
            }}
          >
            {flipped[i] ? c.back : c.front}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;