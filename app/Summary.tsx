import { lessonContent } from "./summary";

type Sections = ReturnType<typeof lessonContent>["sections"];

// Use only the student-visible lesson text. Prefer one complete sentence
// per topic and keep the original wording when choosing the highlights.
export function highlights(sections: Sections, practice: string[] = []) {
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  function sentences(text: string) {
    const plain = text.replace(/\*+/g, "").replace(/\s+/g, " ").trim();
    return Array.from(segmenter.segment(plain), ({ segment }) => segment.trim())
      .filter(
        (s) =>
          /[a-zA-Z]{3}/.test(s) &&
          !/^(?:page \d|student:|lesson date|instructor:|teacher:|recording:|source:|duration:|date:)/i.test(
            s,
          ),
      )
      .map((s) =>
        /[.!?…]["'’”)]?$/.test(s) ? s : s.replace(/[:;,]$/, "") + ".",
      );
  }
  const topics = sections.map(({ blocks }) =>
    blocks.flatMap((b) => sentences(b.text)),
  );
  const result: string[] = [];
  const seen = new Set<string>();
  function add(choices: string[], limit: number) {
    const found = choices.find(
      (s) => s.length <= limit && !seen.has(s.toLowerCase()),
    );
    if (found && result.length < 3) {
      seen.add(found.toLowerCase());
      result.push(found);
    }
  }
  const clear = topics.map((group) =>
    group.filter(
      (s) =>
        s.length >= 30 &&
        !/^(?:It|This|That|These|Those|He|She|They|Then|Instead|There|For example)\b|^(?:page |student:|lesson date|instructor:|teacher:|recording:|source:|duration:)/i.test(
          s,
        ),
    ),
  );
  for (const [i, group] of clear.entries()) {
    const n = result.length;
    add(group, 135);
    if (result.length === n)
      add(
        topics[i].filter((s) => s.length >= 25),
        135,
      );
  }
  for (const group of topics)
    add(
      group.filter((s) => s.length >= 25),
      155,
    );
  const all = topics.flat();
  for (let n = 0; n < 3; n++) add(all, 165);
  if (result.length < 3) {
    const next = practice.flatMap(sentences);
    for (let n = 0; n < 3; n++) add([...all, ...next], Infinity);
  }
  return result;
}

export function Summary({
  sections,
  practice,
}: {
  sections: Sections;
  practice: string[];
}) {
  const points = highlights(sections, practice);
  return points.length ? (
    <ul className="lessonHighlights" aria-label="Lesson highlights">
      {points.map((point) => (
        <li key={point}>{point}</li>
      ))}
    </ul>
  ) : (
    <p>No summary added yet.</p>
  );
}
