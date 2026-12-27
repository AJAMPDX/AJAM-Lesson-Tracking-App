import { useState } from "react";
import type { Content } from "pdfmake/interfaces";
import { FileText } from "lucide-react";
import type { Lesson, Task } from "./data";
import { lessonContent } from "./summary";
import PdfViewer from "./PdfViewer";

export function LessonDocument({
  lesson,
  student,
  transcript,
  tasks,
}: {
  lesson: Lesson;
  student: string;
  transcript: boolean;
  tasks: Task[];
}) {
  const [file, setFile] = useState<Blob | null>(null);
  const [state, setState] = useState("");
  const date =
    lesson.taught_on.slice(5, 7) +
    "." +
    lesson.taught_on.slice(8) +
    "." +
    lesson.taught_on.slice(2, 4);
  const kind = transcript ? "Full Lesson Transcript" : "Lesson Summary";
  const title = date + " " + student + " - " + kind;
  async function preview() {
    setState("Preparing…");
    try {
      const pdf = (await import("pdfmake/build/pdfmake")).default;
      pdf.addVirtualFileSystem(
        (await import("pdfmake/build/vfs_fonts")).default,
      );
      const content: Content[] = [
        { text: title, bold: true, fontSize: 17, margin: [0, 0, 0, 14] },
      ];
      const heading = (text: string) =>
        content.push({ text, fontSize: 14, bold: true, margin: [0, 10, 0, 6] });
      if (transcript)
        content.push({ text: lesson.transcript, lineHeight: 1.25 });
      else {
        const { sections, extra } = lessonContent(lesson.summary, tasks);
        for (const s of sections) {
          heading(s.heading);
          for (const b of s.blocks)
            content.push({
              text: (b.list ? "•  " : "") + b.text.replace(/\*\*/g, ""),
              margin: [0, 0, 0, 7],
              lineHeight: 1.2,
            });
        }
        const items = [...extra, ...tasks.map((t) => t.instruction)];
        if (items.length) {
          heading("Assignments");
          content.push({
            ul: items.map((text) => ({
              text,
              margin: [0, 0, 0, 7] as [number, number, number, number],
            })),
          });
        }
      }
      setFile(
        await pdf
          .createPdf({
            pageSize: "LETTER",
            pageMargins: 46,
            defaultStyle: { fontSize: 11 },
            content,
            footer: (p, total) => ({
              text:
                date + "    /    " + student + "    /    " + p + " of " + total,
              margin: [46, 10],
              fontSize: 9,
            }),
          })
          .getBlob(),
      );
      setState("");
    } catch {
      setState("Retry PDF");
    }
  }
  if (!(transcript ? lesson.transcript : lesson.summary)) return null;
  return (
    <>
      <button disabled={state === "Preparing…"} onClick={preview}>
        <FileText />
        {state || "View " + (transcript ? "transcript" : "summary") + " PDF"}
      </button>
      {file && (
        <PdfViewer
          objectName={file}
          size={file.size}
          name={title + ".pdf"}
          close={() => setFile(null)}
        />
      )}
    </>
  );
}
