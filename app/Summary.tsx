import { Fragment } from "react";
import { lessonContent } from "./summary";
function inline(value: string) {
  return value
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)
    .map((x, i) =>
      x.startsWith("**") ? (
        <strong key={i}>{x.slice(2, -2)}</strong>
      ) : x.startsWith("*") ? (
        <i key={i}>{x.slice(1, -1)}</i>
      ) : (
        x
      ),
    );
}
export function Summary({
  sections,
}: Pick<ReturnType<typeof lessonContent>, "sections">) {
  return (
    <div className="summaryBody">
      {sections.map(({ heading, blocks }, i) => {
        const groups: (typeof blocks)[] = [];
        for (const block of blocks) {
          const last = groups.at(-1);
          if (last && block.list && block.list === last[0].list)
            last.push(block);
          else groups.push([block]);
        }
        return (
          <Fragment key={i}>
            <h2>{heading}</h2>
            {groups.map((group, j) => {
              const List = group[0].list === "ol" ? "ol" : "ul";
              if (group[0].list)
                return (
                  <List key={j}>
                    {group.map((b, k) => (
                      <li key={k}>{inline(b.text)}</li>
                    ))}
                  </List>
                );
              const paras: string[] = [];
              for (const sentence of group[0].text.split(
                /(?<=[.!?])\s+(?=[A-Z])/,
              )) {
                if (
                  paras.length &&
                  paras.at(-1)!.length + sentence.length < 390
                )
                  paras[paras.length - 1] += " " + sentence;
                else paras.push(sentence);
              }
              return (
                <Fragment key={j}>
                  {paras.map((p, k) => (
                    <p key={k}>{inline(p)}</p>
                  ))}
                </Fragment>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}
