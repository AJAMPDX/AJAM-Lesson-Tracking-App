import { db, type Student } from "./data";
export type Capture = {
  id: string;
  student_id: string;
  student_name: string;
  taught_on: string;
  started_at: string;
  filename: string;
  mime: string;
  finished: boolean;
  previousId?: string; // Local recovery only. Never sent to the server.
  ensemble_attendees?: string[];
};
export function captureInfo(
  student: Student,
  mime: string,
  now = new Date(),
  previous?: Capture,
): Capture {
  const stamp = now
    .toLocaleDateString("en-US", {
      month: "2-digit",
      day: "2-digit",
      year: "2-digit",
    })
    .replaceAll("/", ".");
  const name = (student.canonicalName || student.name).replace(/[\\/\x00-\x1f:*?"<>|]/g, "-");
  const extension = mime.includes("mp4")
    ? "m4a"
    : mime.includes("ogg")
      ? "ogg"
      : "webm";
  const part = Number(previous?.filename.match(/ lesson (\d+)\.[^.]+$/)?.[1] || 1) + 1;
  const day = previous?.filename.slice(0, 8) || stamp;
  return {
    id: crypto.randomUUID(),
    student_id: student.id,
    student_name: student.canonicalName || student.name,
    taught_on: previous?.taught_on || now.toLocaleDateString("sv-SE"),
    started_at: now.toISOString(),
    previousId: previous?.id,
    filename: day + " " + name + " lesson" + (previous ? " " + part : "") + "." + extension,
    mime,
    finished: false,
  };
}

// ArrayBuffers work in Safari versions that cannot store Blobs in IndexedDB.
async function local<T>(
  action: (sessions: IDBObjectStore, chunks: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("ajam-lesson-audio", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("sessions", { keyPath: "id" });
      open.result.createObjectStore("chunks");
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(["sessions", "chunks"], "readwrite");
      tx.onabort = () => reject(tx.error);
      const req = action(tx.objectStore("sessions"), tx.objectStore("chunks"));
      tx.oncomplete = () => resolve(req.result);
    });
  } finally {
    database.close();
  }
}
function range(id: string) {
  return IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
}
export const saveCapture = (s: Capture) => local((a) => a.put(s));
export const saveChunk = async (id: string, n: number, b: Blob) => {
  const data = await b.arrayBuffer();
  await local((_, c) => c.put(data, [id, n]));
};
export const unfinished = async (students: Student[]) =>
  ((await local((a) => a.getAll())) as Capture[]).filter((x) =>
    students.some((s) => s.id === x.student_id),
  );
export const forget = (id: string) =>
  local((a, c) => {
    c.delete(range(id));
    return a.delete(id);
  });
export async function restore(s: Capture) {
  return new Blob(await local((_, c) => c.getAll(range(s.id))), {
    type: s.mime,
  });
}

const block = 4194304;
const bucket = () => db.storage.from("lesson-audio");
const names = (id: string, bytes: number) =>
  Array.from(
    { length: Math.ceil(bytes / block) },
    (_, i) => id + "/" + String(i).padStart(6, "0"),
  );
export async function fingerprint(audio: Blob) {
  const hashes = new Uint8Array(Math.ceil(audio.size / block) * 32);
  for (let i = 0; i < audio.size; i += block) {
    const data = await audio.slice(i, i + block).arrayBuffer();
    hashes.set(
      new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
      (i / block) * 32,
    );
  }
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", hashes)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
async function sign(id: string, bytes: number) {
  const paths = names(id, bytes);
  const result = await bucket().createSignedUrls(paths, 3 * 86400);
  if (result.error || !result.data) throw Error();
  const links = paths.map(
    (p) => result.data.find((item) => item.path === p)?.signedUrl,
  );
  if (links.some((x) => !x)) throw Error();
  const update = await db
    .from("lesson_audio")
    .update({
      links,
      status: "queued",
      expires_at: new Date(Date.now() + 3 * 86400000).toISOString(),
    })
    .eq("id", id)
    .in("status", ["queued", "uploading"])
    .select("id")
    .single();
  if (update.error) throw update.error;
}
export async function queueAudio(
  s: Capture,
  audio: Blob,
  progress: (n: number) => void,
) {
  if (!audio.size) throw Error();
  const { id, student_id, student_name, taught_on, started_at, filename } = s;
  const content_hash = await fingerprint(audio);
  const prior = await db
    .from("lesson_audio")
    .select("id,status,content_hash,student_id")
    .eq("id", id)
    .maybeSingle();
  if (prior.error) throw prior.error;
  if (prior.data) {
    if (
      prior.data.content_hash !== content_hash ||
      student_id !== prior.data.student_id
    )
      throw Error();
    if (prior.data.status !== "uploading") return;
  } else {
    const row = await db
      .from("lesson_audio")
      .insert({
        id,
        student_id,
        student_name,
        ensemble_attendees: s.ensemble_attendees,
        taught_on,
        started_at,
        filename,
        content_hash,
        bytes: audio.size,
      });
    if (row.error) throw row.error;
  }
  const paths = names(id, audio.size);
  const existing = await bucket().list(id, { limit: 1000 });
  if (existing.error) throw existing.error;
  for (const [i, path] of paths.entries()) {
    const part = audio.slice(i * block, (i + 1) * block);
    if (
      !existing.data.some(
        (x) =>
          id + "/" + x.name === path && Number(x.metadata?.size) === part.size,
      )
    ) {
      const up = await bucket().upload(path, part, {
        contentType: "application/octet-stream",
        upsert: false,
      });
      if (up.error) throw up.error;
    }
    progress(Math.round(((i + 1) / paths.length) * 99));
  }
  await sign(id, audio.size);
  progress(100);
}
export type Transfer = Pick<
  Capture,
  "id" | "filename" | "student_id" | "started_at"
> & {
  status: string;
  bytes: number;
  expires_at: string;
  transferred_at: string;
  cleared_at: string;
};
export async function transfers() {
  const { data, error } = await db
    .from("lesson_audio")
    .select(
      "id,filename,student_id,started_at,status,bytes,expires_at,transferred_at,cleared_at",
    )
    .order("started_at", { ascending: false });
  if (error) throw error;
  for (const row of data as Transfer[]) {
    if (
      row.status === "queued" &&
      Date.parse(row.expires_at) < Date.now() + 86400000
    )
      await sign(row.id, row.bytes).catch(() => {});
    // Keep the private staging copy until the automation verifies Dropbox's content hash.
    if (
      !row.cleared_at &&
      row.transferred_at &&
      ["delivered", "filed"].includes(row.status)
    ) {
      const result = await bucket().remove(names(row.id, row.bytes));
      if (!result.error)
        await db
          .from("lesson_audio")
          .update({ cleared_at: new Date().toISOString() })
          .eq("id", row.id)
          .is("cleared_at", null);
    }
  }
  return data as Transfer[];
}
