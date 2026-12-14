import { useEffect, useState } from "react";
import { api } from "../api.ts";

export function AddBook({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [line, setLine] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !jobId) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, jobId]);

  useEffect(() => {
    if (!jobId) return;
    const timer = setInterval(() => {
      api
        .bookJob(jobId)
        .then((job) => {
          setLine(job.log[job.log.length - 1] ?? "");
          if (job.status === "done")
            window.location.search = `?corpus=${job.corpus}`;
          if (job.status === "failed") {
            setError(
              `Reading stopped: ${job.log[job.log.length - 1] ?? "see the terminal"}`,
            );
            setJobId(null);
          }
        })
        .catch(() => undefined);
    }, 2500);
    return () => clearInterval(timer);
  }, [jobId]);

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    if (!title)
      setTitle(file.name.replace(/\.txt$/i, "").replace(/[-_]+/g, " "));
    void file.text().then(setText);
  };

  const submit = () => {
    setError(null);
    api
      .addBook(title, text)
      .then((result) => setJobId(result.id))
      .catch((reason: unknown) =>
        setError(
          reason instanceof Error ? reason.message : "Could not add the book.",
        ),
      );
  };

  return (
    <div
      className="details-backdrop add-book-backdrop"
      onClick={jobId ? undefined : onClose}
    >
      <form
        className="add-book"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-book-title"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="details-head">
          <h2 id="add-book-title">Add a book</h2>
          {!jobId && (
            <button
              type="button"
              className="text-button"
              onClick={onClose}
              aria-label="Close"
            >
              ×
            </button>
          )}
        </div>
        {jobId ? (
          <div className="add-book-progress" aria-live="polite">
            <span className="add-book-pulse" aria-hidden="true" />
            <p>
              Savant is reading the whole book and noting when each person,
              relationship and clue first appears. This takes a few minutes. The
              book opens when it is ready.
            </p>
            {line && <code>{line}</code>}
          </div>
        ) : (
          <>
            <p className="add-book-note">
              Use a plain text file you have permission to share. Savant reads
              it once, in order. That uses your SubQ credits.
            </p>
            <label className="add-book-label" htmlFor="book-file">
              Text file
            </label>
            <label className="add-book-file">
              <input
                id="book-file"
                type="file"
                accept=".txt,text/plain"
                onChange={(event) => pickFile(event.target.files?.[0])}
              />
              <span>{fileName ?? "Choose a .txt file"}</span>
            </label>
            <label className="add-book-label" htmlFor="book-title-input">
              Title
            </label>
            <input
              id="book-title-input"
              className="add-book-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Pride and Prejudice"
            />
            {error && <p className="add-book-error">{error}</p>}
            <button
              className="primary-button"
              type="submit"
              disabled={!title.trim() || text.length < 2000}
            >
              Read this book
            </button>
          </>
        )}
      </form>
    </div>
  );
}
