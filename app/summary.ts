import type { Task } from "./data";
type Part = { heading: string; blocks: { text: string; list: string }[] };
const homework =
  /^(?:(?:homework |continuing |practice |additional |specific analysis |follow-up \/ |next lesson \/ |explicit new )?assignments?(?: (?:and |for |\/ ).*)?|homework|next steps|daily practice|practice directions|practice plan)$/i;
const marker = /^(?:([●•▪◦]|[-+*](?=\s|$))|(\d{1,2}[.)])(?=\s|$))\s*/;
const end = /[.!?…]["'”’)]?$/;
export function parseSummary(raw: string) {
  const sections: Part[] = [];
  let section: Part = { heading: "Lesson overview", blocks: [] };
  let gap = true,
    pending = "";
  const lines = raw.split(/\r?\n/).map((x) => x.trim());
  const imported = lines
    .slice(0, 6)
    .some((x) => /lesson summary|^page 1$/i.test(x));
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (!line) {
      gap = true;
      continue;
    }
    if (
      imported &&
      (/^Page \d+(?: of \d+)?$|lesson summary$|lesson summary\s*[|(—-]|lesson records$|^AJAM$|^.{0,32}[|·•] AJAM\b/i.test(
        line,
      ) ||
        /^(?:Instructor|Teacher|Student|Lesson date|Date|Duration|Recording began|Approximate start)(?:\s*:\s*| (?=[A-Z])).*/.test(
          line,
        ) ||
        (i < 6 &&
          /^(?:\d{1,2}\.\d{1,2}\.\d{2,4}\b|.{1,40}\| \d{2}\.\d{2}\.\d{2}$)/.test(
            line,
          )))
    )
      continue;
    const bullet = line.match(marker);
    if (bullet) {
      pending = bullet[2] ? "ol" : "ul";
      line = line.slice(bullet[0].length);
      if (!line) continue;
    }
    const prev = section.blocks.at(-1);
    const label = line.match(
      /^(Primary focus|Focus|Lesson focus|Assignments|Homework|Overview):\s*(.*)$/i,
    );
    const explicit = /^#{1,4} |^\*\*[^*]+\*\*:?$/.test(line);
    const next = lines[i + 1] || "";
    const title = line.replace(/^#{1,4}\s+|\*\*|:$/g, "");
    const heading =
      !pending &&
      (explicit ||
        label ||
        homework.test(title) ||
        (/^[A-Z0-9]/.test(line) &&
          line.length <= 65 &&
          !/[,.!?”;]$/.test(line) &&
          (gap || !prev || end.test(prev.text) || marker.test(next)) &&
          (imported || line.endsWith(":") || (!next && lines[i + 2]))));
    if (heading) {
      if (section.blocks.length) sections.push(section);
      else if (section.heading !== "Lesson overview") sections.push(section);
      section = { heading: label ? label[1] : title, blocks: [] };
      gap = true;
      if (!label?.[2]) continue;
      line = label[2];
    }
    if (
      !heading &&
      prev &&
      !pending &&
      !gap &&
      (!end.test(prev.text) || (prev.list && imported))
    )
      prev.text += " " + line;
    else section.blocks.push({ text: line, list: pending });
    pending = "";
    gap = false;
  }
  if (section.blocks.length) sections.push(section);
  return sections;
}
const key = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function lessonContent(raw: string, tasks: Task[]) {
  const sections = parseSummary(raw);
  const body: Part[] = [];
  const instructions: string[] = [];
  let nested = false;
  for (const part of sections) {
    if (homework.test(part.heading)) {
      nested = !part.blocks.length;
      instructions.push(...part.blocks.map((x) => x.text));
    } else if (
      nested &&
      part.blocks[0]?.list &&
      !/^(longer|suggested|next |review|continuing thread)/i.test(part.heading)
    ) {
      instructions.push(...part.blocks.map((x) => x.text));
    } else {
      nested = false;
      body.push(part);
    }
  }
  const existing = tasks.map((t) => key(t.instruction)).join("");
  const extra = instructions.filter((t) => !existing.includes(key(t)));
  return { sections: body, extra };
}
export function excerpt(raw: string) {
  return parseSummary(raw)
    .flatMap((s) => s.blocks)
    .slice(0, 2)
    .map((x) => x.text)
    .join(" ")
    .replace(/\*\*/g, "");
}
