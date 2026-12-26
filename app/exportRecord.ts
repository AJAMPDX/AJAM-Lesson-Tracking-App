export type Entry = { date: string; heading: string; note: string };
export async function exportRecord(
  format: "pdf" | "docx",
  name: string,
  entries: Entry[],
) {
  const title = "Continuing Lesson Record";
  const file =
    [entries.at(-1)?.date, name, "- " + title]
      .join(" ")
      .replace(/[\\/:*?"<>|]/g, "-") +
    "." +
    format;
  const label = "AJAM   /   " + title;
  let blob: Blob;
  if (format === "pdf") {
    const pdf = (await import("pdfmake/build/pdfmake")).default;
    const fonts = (await import("pdfmake/build/vfs_fonts")).default;
    pdf.addVirtualFileSystem(fonts);
    blob = await pdf
      .createPdf({
        pageSize: "LETTER",
        pageMargins: [50, 58, 50, 56],
        info: { title: name + " - " + title },
        footer: (page, total) => ({
          text: name + "   /   " + page + " of " + total,
          fontSize: 9,
          color: "#626262",
          margin: [50, 16],
        }),
        content: [
          { text: label, bold: true, fontSize: 12, color: "#457015" },
          { text: name, bold: true, fontSize: 23, margin: [0, 6, 0, 10] },
          ...entries.map((e) => ({
            unbreakable: true,
            stack: [
              {
                text: e.date + "    " + e.heading,
                fontSize: 13,
                bold: true,
                color: "#453781",
                margin: [0, 15, 0, 5] as [number, number, number, number],
              },
              { text: e.note, fontSize: 11, lineHeight: 1.32 },
            ],
          })),
        ],
      })
      .getBlob();
  } else {
    const { Document, Paragraph, TextRun, Packer } = await import("docx");
    const line = (text: string, size: number, color: string, bold = true) =>
      new Paragraph({
        keepNext: bold,
        keepLines: true,
        spacing: { before: bold ? 180 : 40, after: 80, line: 300 },
        children: [new TextRun({ text, bold, color, size, font: "Arial" })],
      });
    blob = await Packer.toBlob(
      new Document({
        title,
        sections: [
          {
            children: [
              line(label, 24, "457015"),
              line(name, 40, "222222"),
              ...entries.flatMap((e) => [
                line(e.date + "    " + e.heading, 26, "453781"),
                line(e.note, 23, "222222", false),
              ]),
            ],
          },
        ],
      }),
    );
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
