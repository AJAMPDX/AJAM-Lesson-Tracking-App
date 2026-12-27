import { lessonContent } from "./summary";
import { useState } from "react";
import { FileText, ChevronRight } from "lucide-react";
import { Archive } from "./Archive";
import PdfViewer from "./PdfViewer";
import type { Lesson, Task, Student } from "./data";
import { fullDate } from "./StudentHistory";

export function Assignments({
  student,
  lessons,
  tasks,
  originals,
  open,
}: {
  student: Student;
  lessons: Lesson[];
  tasks: Task[];
  originals: boolean;
  open: (lesson: Lesson) => void;
}) {
  const [preview, setPreview] = useState<{ file: Blob; name: string } | null>(
    null,
  );
  const [busy, setBusy] = useState("");
  const [error, fail] = useState(false);
  const groups = lessons
    .filter((l) => l.student_id === student.id)
    .map((l) => {
      const assigned = tasks.filter((t) => t.lesson_id === l.id);
      return {
        l,
        items: [
          ...lessonContent(l.summary, assigned).extra,
          ...assigned.map((t) => t.instruction),
        ],
      };
    })
    .filter((g) => g.items.length);
  async function view(l: Lesson, items: string[]) {
    setBusy(l.id);
    fail(false);
    try {
      const pdf = (await import("pdfmake/build/pdfmake")).default;
      pdf.addVirtualFileSystem(
        (await import("pdfmake/build/vfs_fonts")).default,
      );
      const title = student.name + " — Assignments — " + fullDate(l);
      const file = await pdf
        .createPdf({
          pageSize: "LETTER",
          pageMargins: 48,
          info: { title },
          content: [
            { text: title, fontSize: 18, bold: true, margin: [0, 0, 0, 16] },
            { text: l.title, fontSize: 14, bold: true, margin: [0, 0, 0, 12] },
            {
              ol: items.map((t) => ({
                text: t,
                lineHeight: 1.35,
                margin: [4, 0, 0, 10] as [number, number, number, number],
              })),
            },
          ],
        })
        .getBlob();
      setPreview({ file, name: title + ".pdf" });
    } catch {
      fail(true);
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      {preview && (
        <PdfViewer
          name={preview.name}
          objectName={preview.file}
          size={preview.file.size}
          close={() => setPreview(null)}
        />
      )}
      {originals && <Archive student={student.id} />}
      <h2>By lesson</h2>
      {error && (
        <p role="alert">
          Could not create the PDF. Open the lesson to read the assignments.
        </p>
      )}
      <div className="card">
        {groups.map(({ l, items }) => (
          <div key={l.id} className="assignmentRow">
            <button
              className="row"
              disabled={!!busy}
              onClick={() => view(l, items)}
            >
              <FileText />
              <span>
                {fullDate(l)}
                {!l.published ? " · Draft" : ""}
                <small>
                  {busy === l.id
                    ? "Preparing PDF…"
                    : "View PDF · " +
                      items.length +
                      (items.length === 1 ? " task" : " tasks")}
                </small>
              </span>
            </button>
            <button onClick={() => open(l)}>
              Lesson <ChevronRight />
            </button>
          </div>
        ))}
        {!groups.length && <p>No lesson assignments yet.</p>}
      </div>
    </>
  );
}
