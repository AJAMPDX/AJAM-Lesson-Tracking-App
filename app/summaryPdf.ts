import { PDFDocument, StandardFonts, PDFFont } from "pdf-lib";
import { lessonContent } from "./summary";
import type { Lesson, Task } from "./data";

function lines(font: PDFFont, size: number, text: string) {
  const out: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const candidate = line ? line + " " + word : word;
    if (font.widthOfTextAtSize(candidate, size) <= 490) {
      line = candidate;
      continue;
    }
    if (line) out.push(line);
    line = "";
    for (const ch of word) {
      if (font.widthOfTextAtSize(line + ch, size) > 490) {
        out.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) out.push(line);
  return out;
}

export async function summaryPdf(
  student: string,
  lesson: Lesson,
  tasks: Task[],
) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const date = new Date(lesson.taught_on + "T12:00:00").toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric", day: "numeric" },
  );
  const title = lesson.summary_label || student + " — Lesson Summary — " + date;
  doc.setTitle(title);
  const { sections, extra } = lessonContent(lesson.summary, tasks);
  const groups = sections.map((s) => ({
    heading: s.heading,
    body: s.blocks.map(
      (b) => (b.list ? "•  " : "") + b.text.replace(/\*\*/g, ""),
    ),
  }));
  groups.push({
    heading: "Assignments",
    body: [...tasks.map((t) => t.instruction), ...extra],
  });
  if (!groups.at(-1)!.body.length)
    groups.at(-1)!.body.push("No assignment was recorded for this lesson.");
  const titleLines = lesson.summary_label ? lines(bold,18,title) :
    bold.widthOfTextAtSize(title, 18) <= 490
      ? [title]
      : [...lines(bold, 18, student + " — Lesson Summary"), date];
  const blocks = groups.flatMap((g) => [
    { heading: true, rows: lines(bold, 14, g.heading) },
    ...g.body.map((p) => ({ heading: false, rows: lines(regular, 10, p) })),
  ]);
  // Keep the template's type sizes and line spacing. Tighten only the gaps
  // if that brings a nearly complete page onto a single sheet.
  const first = 76 + 22 * (titleLines.length - 1);
  const total = blocks.reduce(
    (n, b, i) =>
      n +
      (b.heading ? (i ? 37 : 51) : blocks[i - 1].heading ? 20 : 27) +
      (b.rows.length - 1) * (b.heading ? 17 : 12),
    first,
  );
  const spacing =
    total <= 735 || total > 820
      ? 1
      : 1 -
        (total - 735) /
          (total - 12 * blocks.reduce((n, b) => n + b.rows.length, 0) - first);
  let page = doc.addPage([612, 792]),
    y = 76;
  for (const line of titleLines) {
    page.drawText(line, { x: 62, y: 792 - y, size: 18, font: bold });
    y += 22;
  }
  y -= 22;
  for (const [i, b] of blocks.entries()) {
    const lead = b.heading ? 17 : 12;
    const gap = b.heading ? (i ? 37 : 51) : blocks[i - 1]?.heading ? 20 : 27;
    y += lead + (gap - lead) * spacing;
    const keep = b.heading
      ? Math.min(6, blocks[i + 1]?.rows.length || 0) * 12 + 8
      : 0;
    if (y + Math.min(7, b.rows.length - 1) * lead + keep > 738) {
      page = doc.addPage([612, 792]);
      y = 68;
    }
    for (const line of b.rows) {
      if (y > 738) {
        page = doc.addPage([612, 792]);
        y = 68;
      }
      page.drawText(line, {
        x: 61,
        y: 792 - y,
        font: b.heading ? bold : regular,
        size: b.heading ? 14 : 10,
      });
      y += lead;
    }
    y -= lead;
  }
  return new Blob([new Uint8Array(await doc.save())], {
    type: "application/pdf",
  });
}
