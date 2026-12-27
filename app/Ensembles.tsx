import { useState } from "react";
import { Check, Search, X } from "lucide-react";
import { db, type Student } from "./data";

export function memberName(id: string, people: Student[]) {
  return people.find(x => x.id === id)?.name || (id.startsWith("legacy:") ? id.slice(7) : "Former student");
}
export function rosterLabel(group: Student, people: Student[]) {
  return group.ensemble?.members.map(id => memberName(id, people)).join(", ") || "No members selected";
}

export function Members({ people, group, ids, change }: {
  people: Student[]; group?: Student; ids: string[]; change: (ids: string[]) => void;
}) {
  const [query, search] = useState("");
  const saved = group?.ensemble?.members || [];
  const choices = [...new Set([...saved, ...people.filter(x => !x.archived && !x.ensemble).map(x => x.id)])];
  function toggle(id: string) {
    change(ids.includes(id) ? ids.filter(x => x !== id) : [...ids,id]);
  }
  const shown = choices.filter(id => memberName(id, people).toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="members">
    <div className="between"><b>Choose students</b><small aria-live="polite">{ids.length} selected</small></div>
    {!!ids.length && <div className="picked">{ids.map(id =>
      <button type="button" key={id} onClick={() => toggle(id)} aria-label={"Remove " + memberName(id,people)}>
        {memberName(id,people)} <X size={14}/>
      </button>)}</div>}
    <label className="search"><Search size={18}/><input type="search" placeholder="Find a student" aria-label="Find a student" value={query} onChange={e=>search(e.target.value)}/></label>
    <div className="memberList" role="group" aria-label="Students">
      {shown.map(id => {
        const person = people.find(x => x.id === id);
        return <button key={id} type="button" aria-pressed={ids.includes(id)} onClick={() => toggle(id)}>
          <span>{memberName(id, people)}<small>{person?.archived ? "Archived" : person?.instrument || "Original roster"}</small></span>
          <span className="memberCheck">{ids.includes(id) && <Check size={16}/>}</span>
        </button>;
      })}
      {!shown.length && <p>No students found.</p>}
    </div>
  </div>;
}

export function EnsembleEditor({ people, group, saved, cancel }: {
  people: Student[]; group?: Student; saved: (student: Student) => void; cancel: () => void;
}) {
  const [ids, change] = useState(group?.ensemble?.members || []);
  const [target] = useState(() => group?.id || crypto.randomUUID());
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  async function save() {
    if (busy || ids.length < 2) return;
    lock(true);
    try {
      const result = await db.rpc("save_studio_ensemble", { target, roster: ids, creating: !group }).single();
      if (result.error || !result.data) throw Error();
      const ensemble = result.data as { number: number; members: string[] };
      saved({ ...(group || {id:target, name:"Ensemble " + ensemble.number, instrument:"Ensemble"}), ensemble });
    } catch {
      fail("Couldn’t save the ensemble. Refresh your roster and try again.");
    } finally { lock(false); }
  }
  return <div className="ensembleEditor">
    <h2>{group ? "Edit members" : "New ensemble"}</h2>
    <p>{group ? group.name : "Choose at least two students. AJAM will assign the next ensemble number."}</p>
    <fieldset disabled={busy}><Members people={people} group={group} ids={ids} change={change}/></fieldset>
    {error && <p role="alert">{error}</p>}
    <div className="between"><button type="button" onClick={cancel} disabled={busy}>Cancel</button>
      <button type="button" className="primary" onClick={save} disabled={busy || ids.length<2}>
        {busy ? "Saving…" : group ? "Save members" : "Create ensemble"}
      </button>
    </div>
  </div>;
}
