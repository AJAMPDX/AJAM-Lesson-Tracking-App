import type { RenameItem } from "./Rename";
import { excerpt } from "./summary";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Folder,
  ArrowRight,
} from "lucide-react";
import { LessonDocument } from "./LessonDocument";
import type { Lesson, Task } from "./data";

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
  rename: RenameItem;
  teacher: boolean;
  children: React.ReactNode;
  lessons: Lesson[];
  tasks: Task[];
  student: string;
  selected: string;
  select: (id: string) => void;
  folder: FolderName | null;
  browse: (name: FolderName | null) => void;
  open: (lesson: Lesson, transcript: boolean) => void;
};
export function StudentHistory({
  rename,
  teacher,
  children,
  lessons,
  tasks,
  student,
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
  const transcript = teacher && folder === folders[0],
    record = folder === folders[2];
  const entries = record ? chronological : lessons;
  const byLesson = new Map<string, Task[]>();
  if (folder === folders[1]) {
    for (const task of tasks) {
      const list = byLesson.get(task.lesson_id) || [];
      list.push(task);
      byLesson.set(task.lesson_id, list);
    }
  }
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
              <div aria-live="polite" key={active.id}>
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
      {!folder || (!teacher && folder === folders[0]) ? (
        <div className="folders">
          {folders.map((name, i) => !teacher && i === 0 ? null : (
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
                      lessons.filter((x) => x.transcript?.trim()).length +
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
                  <div className="renameLine">
                  {folder === folders[1] ? (
                    x.summary.trim() ? (
                      <LessonDocument
                        lesson={x}
                        student={student}
                        transcript={false}
                        tasks={byLesson.get(x.id) || []}
                        trigger={(preview, state) => (
                          <button className="row" onClick={preview} disabled={state === "Preparing…"}>
                            <span>
                              <small>{fullDate(x)}{!x.published ? " · Draft" : ""}</small>
                              {x.title}
                              {state && <small role="status">{state}</small>}
                            </span>
                            <ChevronRight />
                          </button>
                        )}
                      />
                    ) : (
                      <button className="row" disabled>
                        <span><small>{fullDate(x)}</small>{x.title}<small>Summary pending</small></span>
                      </button>
                    )
                  ) : (
                  <button className="row" onClick={() => open(x, transcript)}>
                    <span>
                      <small>
                        {fullDate(x)}
                        {!x.published ? " · Draft" : ""}
                      </small>
                      {transcript ? x.transcriptTitle || x.title : x.title}
                      {transcript && !x.transcript.trim() && (
                        <small>Transcript pending</small>
                      )}
                    </span>
                    <ChevronRight />
                  </button>
                  )}
                  {!record && rename(transcript ? "transcript" : "summary",x.id,transcript ? x.transcriptTitle || x.title : x.title)}
                  </div>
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
