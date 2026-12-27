import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { Student } from "./data";

const choices = [
  "Drums", "Piano", "Guitar", "Bass", "Saxophone", "Trumpet",
  "Trombone", "Voice", "Percussion", "Flute", "Clarinet", "Violin",
];

export function instruments(student: Student) {
  return [student.instrument, ...(student.additional_instruments || [])]
    .filter(x => x && x !== "Instrument unspecified");
}

export function instrumentLabel(student: Student) {
  return instruments(student).join(" · ") || "Instrument unspecified";
}

function unique(values: string[]) {
  const seen = new Set<string>();
  return values.flatMap(v => v.split(","))
    .map(v => v.trim().replace(/\s+/g, " "))
    .filter(v => {
      const key = v.toLowerCase();
      if (!key || key === "instrument unspecified" || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function readInstruments(form: FormData) {
  const [instrument, ...additional_instruments] = unique(form.getAll("instrument").map(String));
  if ([instrument,...additional_instruments].some(x => x?.toLowerCase() === "ensemble"))
    throw Error("Use the Ensembles tab to create a group.");
  if (!instrument) throw Error("Choose or type at least one instrument.");
  if (additional_instruments.join(",").length > 2000) throw Error("Please shorten the list of instruments.");
  return { instrument, additional_instruments };
}

export function Instruments({ student }: { student?: Student }) {
  const [selected, setSelected] = useState(() => student ? instruments(student) : []);
  const [custom, setCustom] = useState("");
  function add() {
    setSelected(unique([...selected, custom]));
    setCustom("");
  }
  return (
    <fieldset className="instruments">
      <legend>Instruments</legend>
      <small>Choose one or more, or add your own.</small>
      <div className="instrumentChoices">
        {selected.map(item => (
          <span key={item}>
            <input type="hidden" name="instrument" value={item} />
            <button type="button" aria-label={"Remove " + item}
              onClick={() => setSelected(selected.filter(x => x !== item))}>
              {item} <X />
            </button>
          </span>
        ))}
        {choices.filter(item => !selected.some(x => x.toLowerCase() === item.toLowerCase())).map(item => (
          <button key={item} type="button" onClick={() => setSelected([...selected, item])}>
            {item}
          </button>
        ))}
      </div>
      <div className="customInstrument">
        <input name="instrument" aria-label="Custom instrument" placeholder="Other instrument"
          maxLength={60} value={custom} onChange={e => setCustom(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }} />
        <button type="button" disabled={!custom.trim()} onClick={add} aria-label="Add instrument">
          <Plus /> Add
        </button>
      </div>
    </fieldset>
  );
}
