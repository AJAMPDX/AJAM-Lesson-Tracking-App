import { useState, useEffect } from "react";
import {
  Folder,
  FileText,
  ArrowLeft,
  FileAudio,
  ChevronRight,
} from "lucide-react";
import FileViewer, { previewLabel } from "./FileViewer";
import PdfViewer from "./PdfViewer";
import { db } from "./data";

type Entry = {
  id: string;
  path: string;
  kind: string;
  size: number;
  object_name: string | null;
  archive_offset: number;
  packed_size: number;
  codec: number;
  crc: string;
};
const isPdf = (x: Entry) => !!x.object_name && /\.pdf\s*$/i.test(x.path);
const basename = (entry: Entry) =>
  entry.path.replace(/\/$/, "").split("/").pop()!;
const parent = (path: string) => path.replace(/[^/]+\/?$/, "");
const table = Array.from({ length: 256 }, (_, n) => {
  for (let j = 0; j < 8; j++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
async function readAudio(zip: File, entry: Entry) {
  const part = zip.slice(
    entry.archive_offset,
    entry.archive_offset + entry.packed_size,
  );
  const blob =
    entry.codec === 8
      ? await new Response(
          part.stream().pipeThrough(new DecompressionStream("deflate-raw")),
        ).blob()
      : part;
  if (blob.size !== entry.size) throw Error();
  let crc = -1;
  for (const byte of new Uint8Array(await blob.arrayBuffer()))
    crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
  if (String(~crc >>> 0) !== entry.crc) throw Error();
  return blob;
}
export function Archive({ student }: { student: string | null }) {
  const [preview, setPreview] = useState<Entry | null>(null);
  const [rows, setRows] = useState<Entry[]>([]),
    [dir, change] = useState<string | null>(null);
  const [zip, attach] = useState<File | null>(null),
    [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    const query = db
      .from("archive_entries")
      .select(
        "id,path,kind,size,object_name,archive_offset,packed_size,codec,crc",
      )
      .order("path");
    (student
      ? query.eq("student_id", student)
      : query.is("student_id", null)
    ).then(({ data, error }) => {
      if (!live) return;
      if (error) fail("Could not load original files. Refresh to retry.");
      else setRows(data || []);
    });
    return () => {
      live = false;
    };
  }, [student]);
  const root = student
    ? rows.find((r) => r.kind === "folder" && parent(r.path) === "")?.path || ""
    : "";
  const visible = rows
    .filter((x) => parent(x.path) === dir)
    .sort(
      (a, b) =>
        Number(b.kind === "folder") - Number(a.kind === "folder") ||
        a.path.localeCompare(b.path, undefined, { numeric: true }),
    );
  const audio = visible.some((x) => x.kind === "media");
  function enter(path: string | null) {
    change(path);
    fail("");
  }
  if (!rows.length) return error ? <p role="alert">{error}</p> : null;
  return (
    <div className="archive">
      {preview &&
        (isPdf(preview) ? (
          <PdfViewer
            objectName={preview.object_name!}
            name={basename(preview)}
            size={preview.size}
            close={() => setPreview(null)}
          />
        ) : (
          <FileViewer
            name={basename(preview)}
            source={preview.object_name}
            size={preview.size}
            close={() => setPreview(null)}
            localAudio={
              preview.kind === "media" && zip
                ? () => readAudio(zip, preview)
                : undefined
            }
          />
        ))}
      {dir === null ? (
        <button className="card row" onClick={() => enter(root)}>
          <Folder />
          <span>
            {student ? "Original Dropbox files" : "Unfiled Dropbox files"}
            <small>
              {rows.filter((x) => x.kind !== "folder").length} files · Teacher
              only
            </small>
          </span>
          <ChevronRight />
        </button>
      ) : (
        <>
          <button onClick={() => enter(dir === root ? null : parent(dir))}>
            <ArrowLeft />
            {dir === root ? "Close files" : "Back"}
          </button>
          <h2>{dir || "Unfiled Dropbox files"}</h2>
          {audio && (
            <div className="card pad">
              <b>Audio from Dropbox</b>
              <p>
                Select the original Archive.zip in Files to open audio. It stays
                on this device.
              </p>
              <input
                type="file"
                accept=".zip"
                aria-label="Select original Archive.zip"
                onChange={(e) => {
                  attach(e.target.files?.[0] || null);
                  fail("");
                }}
              />
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="card">
            {visible.map((x) => (
              <button
                className="row"
                key={x.id}
                disabled={x.kind === "media" && !zip}
                onClick={() =>
                  x.kind === "folder" ? enter(x.path) : setPreview(x)
                }
              >
                {x.kind === "folder" ? (
                  <Folder />
                ) : x.kind === "media" ? (
                  <FileAudio />
                ) : (
                  <FileText />
                )}
                <span>
                  {basename(x)}
                  {x.kind === "file" && <small>{previewLabel(x.path)}</small>}
                  {x.kind === "media" && <small>From Archive.zip</small>}
                </span>
                {x.kind === "folder" && <ChevronRight />}
              </button>
            ))}
            {!visible.length && <p>Empty folder</p>}
          </div>
        </>
      )}
    </div>
  );
}
