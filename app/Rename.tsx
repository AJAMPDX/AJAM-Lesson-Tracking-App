import { useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { db } from "./data";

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
