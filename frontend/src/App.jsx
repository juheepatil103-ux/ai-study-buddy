import { useState } from "react";

function App() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);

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

  return (
    <div style={{ maxWidth: 700, margin: "40px auto", padding: 20 }}>
      <h1>AI Study Buddy</h1>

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
    </div>
  );
}

export default App;