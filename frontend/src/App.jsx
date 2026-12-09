import { useState } from "react";

function App() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState("");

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
          data.characters + " characters.\n\nPreview:\n" + data.preview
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

  return (
    <div style={{ maxWidth: 700, margin: "40px auto", padding: 20 }}>
      <h1>AI Study Buddy</h1>

      <h3>1. Upload your notes (PDF)</h3>
      <input type="file" accept="application/pdf" onChange={uploadPdf} />
      <p style={{ whiteSpace: "pre-wrap", textAlign: "left" }}>{uploadInfo}</p>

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
    </div>
  );
}

export default App;