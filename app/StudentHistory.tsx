import { excerpt } from "./summary";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Folder,
  ArrowRight,
} from "lucide-react";
import type { Lesson } from "./data";

export const folders = [
  "Transcripts",
  "Lesson summaries",
  "Continuing lesson record",
  "Assignments",
] as const;
export type FolderName = (typeof folders)[number];
export function fullDate(x: Lesson) {
  return new Date(x.taught_on + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
type Props = {
  children: React.ReactNode;
  lessons: Lesson[];
  selected: string;
  select: (id: string) => void;
  folder: FolderName | null;
  browse: (name: FolderName | null) => void;
  open: (lesson: Lesson, transcript: boolean) => void;
};
export function StudentHistory({
  children,
  lessons,
  selected,
  select,
  folder,
  browse,
  open,
}: Props) {
  const chronological = [...lessons].reverse();
  const last = lessons.length - 1;
  const index = chronological.findIndex((x) => x.id === selected);
  const position = index < 0 ? last : index;
  const active = chronological[position];
  const jump = (i: number) => select(chronological[i].id);
  const progress = last > 0 ? (100 * position) / last : 100;
  const transcript = folder === folders[0],
    record = folder === folders[2];
  const entries = record ? chronological : lessons;
  return (
    <>
      <div className="timeline card">
        <div className="between">
          <h2>Lesson timeline</h2>
          {active && (
            <small>
              Lesson {position + 1} of {last + 1}
            </small>
          )}
        </div>
        {active ? (
          <>
            {last > 0 && (
              <>
                <div className="between ends">
                  <button onClick={() => jump(0)}>
                    First lesson<small>{fullDate(chronological[0])}</small>
                  </button>
                  <button onClick={() => jump(last)}>
                    Latest lesson<small>{fullDate(chronological[last])}</small>
                  </button>
                </div>
                <div className="track">
                  <div
                    className="rail"
                    style={{
                      background:
                        "linear-gradient(to right,#8cc63f " +
                        progress +
                        "%,#ddd " +
                        progress +
                        "%)",
                    }}
                  >
                    {last <= 30 &&
                      chronological.map((x, i) => (
                        <i
                          key={x.id}
                          style={{
                            left: (100 * i) / last + "%",
                            background: i <= position ? "#6da422" : "#ccc",
                          }}
                        />
                      ))}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={last}
                    step={1}
                    value={position}
                    aria-label="Choose a lesson"
                    aria-valuetext={fullDate(active) + " " + active.title}
                    onChange={(e) => jump(Number(e.target.value))}
                  />
                </div>
              </>
            )}
            <div className="between marker">
              {last > 0 && (
                <button
                  aria-label="Previous lesson"
                  disabled={!position}
                  onClick={() => jump(position - 1)}
                >
                  <ChevronLeft />
                </button>
              )}
              <div aria-live="polite">
                <small>
                  {fullDate(active)}
                  {!active.published ? " · Draft" : ""}
                </small>
                <b>{active.title}</b>
              </div>
              {last > 0 && (
                <button
                  aria-label="Next lesson"
                  disabled={position === last}
                  onClick={() => jump(position + 1)}
                >
                  <ChevronRight />
                </button>
              )}
            </div>
            <p>{excerpt(active.summary) || "No summary added yet."}</p>
            <button onClick={() => open(active, transcript)}>
              {transcript ? "Open transcript" : "Open summary"} <ArrowRight />
            </button>
          </>
        ) : (
          <p>Lessons will appear here in date order.</p>
        )}
      </div>
      {!folder ? (
        <div className="folders">
          {folders.map((name, i) => (
            <button
              key={name}
              className="card row"
              onClick={() => browse(name)}
            >
              <Folder fill="currentColor" />
              <span>
                {name}
                <small>
                  {
                    [
                      lessons.filter((x) => x.transcript.trim()).length +
                        " of " +
                        lessons.length +
                        " available",
                      "By date · Includes assignments",
                      "All lessons · Oldest first",
                      "View PDFs",
                    ][i]
                  }
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      ) : (
        <>
          <button className="folderBack" onClick={() => browse(null)}>
            <ArrowLeft />
            All folders
          </button>
          <h2 className="folderTitle">{folder}</h2>
          {folder === "Assignments" ? (
            children
          ) : (
            <div className="card">
              {entries.map((x) => (
                <div
                  key={x.id}
                  className={"entry " + (record ? "recordEntry" : "")}
                >
                  <button className="row" onClick={() => open(x, transcript)}>
                    <span>
                      <small>
                        {fullDate(x)}
                        {!x.published ? " · Draft" : ""}
                      </small>
                      {x.title}
                      {transcript && !x.transcript.trim() && (
                        <small>Transcript pending</small>
                      )}
                    </span>
                    <ChevronRight />
                  </button>
                  {record && (
                    <p>{excerpt(x.summary) || "No summary added yet."}</p>
                  )}
                </div>
              ))}
              {!entries.length && <p>No lessons yet.</p>}
            </div>
          )}
        </>
      )}
    </>
  );
}
