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
  trigger,
}: {
  lesson: Lesson;
  student: string;
  transcript: boolean;
  tasks: Task[];
  trigger?: (preview: () => void, state: string) => React.ReactNode;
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
  const title = (transcript ? lesson.transcriptTitle : lesson.summary_label) || date + " " + student + " - " + kind;
  async function preview() {
    setState("Preparing…");
    try {
      if (!transcript) {
        try {
          const { summaryPdf } = await import("./summaryPdf");
          setFile(await summaryPdf(student, lesson, tasks));
          setState("");
          return;
        } catch {
          // Fall through to the embedded Unicode font for unsupported glyphs.
        }
      }
      const pdf = (await import("pdfmake/build/pdfmake")).default;
      pdf.addVirtualFileSystem(
        (await import("pdfmake/build/vfs_fonts")).default,
      );
      const content: Content[] = [
        {
          text: transcript || lesson.summary_label
            ? title
            : student +
              " — Lesson Summary — " +
              new Date(lesson.taught_on + "T12:00:00").toLocaleDateString(
                "en-US",
                { month: "long", day: "numeric", year: "numeric" },
              ),
          bold: true,
          fontSize: 18,
          margin: [0, 0, 0, 14],
        },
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
            stack: items.map((text) => ({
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
            pageMargins: transcript ? 46 : 61,
            defaultStyle: { fontSize: transcript ? 11 : 10 },
            content,
            footer: !transcript
              ? undefined
              : (p, total) => ({
                  text:
                    date +
                    "    /    " +
                    student +
                    "    /    " +
                    p +
                    " of " +
                    total,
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
      {trigger ? trigger(preview, state) : (
      <button
        className={transcript ? "" : "primary fullSummary"}
        disabled={state === "Preparing…"}
        onClick={preview}
      >
        <FileText />
        {state || (transcript ? "View transcript PDF" : "View full summary")}
      </button>)}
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
