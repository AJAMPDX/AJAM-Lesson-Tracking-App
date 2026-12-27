import { useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { db, type Student } from "./data";

export type RenameItem = (kind: "profile" | "summary" | "transcript", id: string, name: string) => React.ReactNode;

export function Rename({ kind, id, name, saved, disabled }: {
  kind: Parameters<RenameItem>[0]; id: string; name: string;
  saved: (value: string) => void; disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const label = "Rename " + kind;
  return <>
    <button type="button" className="renameAction" title={label} aria-label={label + " " + name}
      disabled={disabled} onClick={() => {
        setError("");
        input.current!.value = name;
        dialog.current!.showModal();
        input.current!.select();
      }}><Pencil size={17} aria-hidden /></button>
    <dialog ref={dialog} className="renameDialog" aria-label={label} onCancel={e => { if (busy) e.preventDefault(); }}>
      <form onSubmit={async e => {
        e.preventDefault();
        if (busy || disabled) return;
        const value = input.current!.value.trim().replace(/\s+/g, " ");
        if (!value || value.length > 180) return setError("Enter a name of 1–180 characters.");
        if (value === name) return dialog.current!.close();
        setBusy(true);
        try {
          const result = await db.rpc("ajam_rename", { kind, target: id, label: value });
          if (result.error || !result.data) throw Error();
          dialog.current?.close();
          saved(result.data);
        } catch {
          setError("Couldn’t save the name. Please try again.");
        } finally { setBusy(false); }
      }}>
        <h2>{label}</h2>
        <label>{kind === "profile" ? "Display name" : "Title"}
          <input ref={input} required maxLength={180} disabled={busy} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="between">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </dialog>
  </>;
}

export function EnsembleNumber({ id, current, people, disabled, saved }: {
  id: string; current: number; people: Student[]; disabled: boolean;
  saved: (changes: Map<string, number>) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(String(current));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const next = Number(value);
  const other = people.find(x => x.id !== id && x.ensemble?.number === next);
  return <>
    <button type="button" disabled={disabled} onClick={() => {
      setValue(String(current));
      setError("");
      dialog.current!.showModal();
      dialog.current!.querySelector("input")!.select();
    }}><Pencil aria-hidden /> Edit number</button>
    <dialog ref={dialog} className="renameDialog" aria-label="Edit ensemble number"
      onCancel={e => { if (busy) e.preventDefault(); }}>
      <form onSubmit={async e => {
        e.preventDefault();
        if (busy || disabled || next === current) return;
        if (!/^[0-9]{1,6}$/.test(value) || next < 1) return setError("Choose a number from 1 to 999999.");
        if (other && !window.confirm("Swap numbers? " + other.name + " will move from #" + next + " to #" + current + ".")) return;
        setBusy(true);
        try {
          const result = await db.rpc("renumber_ensemble", {
            target: id, previous_number: current, new_number: next, swap_with: other?.id ?? null
          });
          if (result.error || !result.data) throw Error();
          const changes = new Map([[id, next]]);
          if (other) changes.set(other.id, current);
          dialog.current?.close();
          saved(changes);
        } catch {
          setError("Couldn’t save. Refresh to check the latest numbers and try again.");
        } finally { setBusy(false); }
      }}>
        <h2>Edit ensemble number</h2>
        <label>Ensemble number
          <input inputMode="numeric" required maxLength={6} disabled={busy} value={value}
            onChange={e => { setValue(e.target.value); setError(""); }} />
        </label>
        {other && <p role="status">#{next} belongs to {other.name}{other.archived ? " (archived)" : ""}. Swapping will give it #{current}.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="between">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary" disabled={busy || next === current}>{busy ? "Saving…" : other ? "Swap numbers" : "Save"}</button>
        </div>
      </form>
    </dialog>
  </>;
}
