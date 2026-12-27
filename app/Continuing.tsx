import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  Search,
  FileText,
  FileDown,
} from "lucide-react";
import { Lesson, Student } from "./data";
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
  back: () => void;
  open: (x: Lesson) => void;
  focusId: string;
  query: string;
  search: (s: string) => void;
};
export function Continuing({
  student,
  lessons,
  back,
  open,
  focusId,
  query,
  search,
}: Props) {
  const list = useRef<HTMLDivElement>(null);
  const [error, fail] = useState(""),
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
      {error && <p role="alert">{error}</p>}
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
          </div>
        ))}
      </div>
    </div>
  );
}
