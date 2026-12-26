import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  Search,
  Pencil,
  FileText,
  FileDown,
} from "lucide-react";
import { db, Lesson, Student } from "./data";
import { exportRecord } from "./exportRecord";
const stamp = (s: string) =>
  s.slice(5, 7) + "." + s.slice(8, 10) + "." + s.slice(2, 4);
function brief(l: Lesson) {
  const text = l.summary.trim();
  const sentences = Array.from(
    new Intl.Segmenter("en", { granularity: "sentence" }).segment(text),
    (x) => x.segment.trim(),
  ).filter(Boolean);
  return (
    l.brief?.note ||
    sentences.slice(0, 3).join(" ") ||
    "No summary recorded yet."
  );
}
type Props = {
  student: Student;
  lessons: Lesson[];
  demo: boolean;
  back: () => void;
  open: (x: Lesson) => void;
  save: (x: Lesson) => void;
  focusId: string;
  query: string;
  search: (s: string) => void;
};
export function Continuing({
  student,
  lessons,
  demo,
  back,
  open,
  save,
  focusId,
  query,
  search,
}: Props) {
  const list = useRef<HTMLDivElement>(null);
  const [edit, setEdit] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const entries = lessons
    .slice()
    .reverse()
    .map((l) => ({
      l,
      date: stamp(l.taught_on),
      heading: l.brief?.heading || l.title,
      note: brief(l),
    }));
  const shown = entries.filter((x) =>
    [x.date, x.heading, x.note, x.l.title, x.l.summary, x.l.transcript]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function jump(last: boolean) {
    const el = list.current!;
    el.scrollTop = last ? el.scrollHeight : 0;
  }
  useLayoutEffect(() => {
    const el = list.current!;
    const item = Array.from(el.children).find((x) => x.id === focusId);
    if (item) el.scrollTop = (item as HTMLElement).offsetTop;
    else jump(!query);
  }, [focusId, query]);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    fail("");
    try {
      await task();
    } catch (e) {
      fail((e as Error).message || "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="continuing">
      <div className="between">
        <button onClick={back}>
          <ArrowLeft />
          Profile
        </button>
        <div className="exports">
          {(["pdf", "docx"] as const).map((type) => (
            <button
              key={type}
              disabled={busy || !entries.length}
              title="Export complete record"
              onClick={() =>
                run(() => exportRecord(type, student.name, entries))
              }
            >
              {type === "pdf" ? (
                <>
                  <FileDown />
                  PDF
                </>
              ) : (
                <>
                  <FileText />
                  Word
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="recordName">
        Continuing lesson record · Instructor only
      </div>
      <h1>{student.name}</h1>
      <div className="between recordTools">
        <label className="search">
          <Search />
          <input
            aria-label="Search lesson history"
            type="search"
            placeholder="Search lesson history"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button disabled={!shown.length} onClick={() => jump(false)}>
          <ArrowUp />
          First
        </button>
        <button disabled={!shown.length} onClick={() => jump(true)}>
          <ArrowDown />
          Latest
        </button>
      </div>
      <small>
        {query ? shown.length + " of " : ""}
        {entries.length} {entries.length === 1 ? "lesson" : "lessons"} · Oldest
        first
      </small>
      {error && !edit && <p role="alert">{error}</p>}
      <div
        ref={list}
        className="recordList card"
        tabIndex={0}
        aria-label="Chronological lesson record"
      >
        {!shown.length && (
          <p>
            {entries.length
              ? "No matching lessons."
              : "Your first lesson will appear here."}
          </p>
        )}
        {shown.map(({ l, date, heading, note }) => (
          <div key={l.id} id={l.id} className="day">
            <button className="dayOpen" onClick={() => open(l)}>
              <time dateTime={l.taught_on}>
                {date}
                {l === lessons[0] && <span>Latest</span>}
              </time>
              <b>{heading}</b>
              <span>{note}</span>
              <ChevronRight />
            </button>
            <button
              className="editEntry"
              aria-label={"Edit entry " + date}
              onClick={() => {
                fail("");
                setEdit(l.id);
              }}
            >
              <Pencil />
              Edit
            </button>
            {edit === l.id && (
              <div className="overlay">
                <form
                  role="dialog"
                  aria-label="Edit record entry"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fields = new FormData(event.currentTarget);
                    const row = {
                      lesson_id: l.id,
                      heading: String(fields.get("heading")).trim(),
                      note: String(fields.get("note")).trim(),
                    };
                    run(async () => {
                      if (!row.heading || !row.note)
                        throw Error("Enter a title and a short summary.");
                      if (!demo) {
                        const result = await db
                          .from("continuing_notes")
                          .upsert(row)
                          .select("lesson_id")
                          .single();
                        if (result.error) throw result.error;
                      }
                      save({ ...l, brief: row });
                      setEdit("");
                    });
                  }}
                >
                  <h2>Edit entry · {date}</h2>
                  <small>
                    Only the instructor sees changes to this record.
                  </small>
                  <label>
                    Title
                    <input
                      name="heading"
                      required
                      maxLength={120}
                      defaultValue={heading}
                    />
                  </label>
                  <label>
                    Summary · 2–3 sentences
                    <textarea
                      name="note"
                      rows={6}
                      required
                      maxLength={2400}
                      defaultValue={note}
                    />
                  </label>
                  {error && <p role="alert">{error}</p>}
                  <button className="primary" disabled={busy}>
                    Save entry
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEdit("");
                      fail("");
                    }}
                  >
                    Cancel
                  </button>
                </form>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
