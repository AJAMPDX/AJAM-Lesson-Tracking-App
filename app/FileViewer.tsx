import { useEffect, useRef, useState } from "react";
import { X, Download, Minus, Plus } from "lucide-react";
import { db } from "./data";

export function format(name: string) {
  return name.trim().split(".").pop()?.toLowerCase() || "";
}
export function previewLabel(name: string) {
  const ext = format(name);
  if (ext === "pdf") return "View PDF";
  if (ext === "docx") return "View Word document";
  if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "View image";
  if (["pages", "numbers"].includes(ext)) return "View embedded preview";
  if (ext === "zip") return "View contents";
  return "File details";
}

async function readWord(data: Blob) {
  const [word, purify, arrayBuffer] = await Promise.all([
    import("mammoth/mammoth.browser.min.js").then((m) => m.default),
    import("dompurify").then((m) => m.default),
    data.arrayBuffer(),
  ]);
  const result = await word.convertToHtml(
    { arrayBuffer },
    {
      externalFileAccess: false,
      includeEmbeddedStyleMap: false,
      convertImage: word.images.imgElement(async (image) => {
        if (!/^image\/(png|jpeg|gif|webp|bmp)$/i.test(image.contentType))
          throw Error("Unsupported image");
        return {
          src:
            "data:" +
            image.contentType +
            ";base64," +
            (await image.readAsBase64String()),
        };
      }),
    },
  );
  const html = purify.sanitize(result.value, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "del",
      "sub",
      "sup",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "ol",
      "ul",
      "li",
      "img",
      "blockquote",
      "hr",
      "pre",
      "code",
    ],
    ALLOWED_ATTR: ["src", "alt", "colspan", "rowspan"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  if (!html.trim()) throw Error();
  return { html, warning: result.messages.some((m) => m.type === "error") };
}

type Props = {
  name: string;
  size: number;
  source: string | null;
  localAudio?: () => Promise<Blob>;
  close: () => void;
};
export default function FileViewer({
  name,
  size,
  source,
  localAudio,
  close,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState(""),
    [html, setHtml] = useState(""),
    [image, setImage] = useState(""),
    [message, setMessage] = useState(""),
    [zoom, setZoom] = useState(100),
    [contents, setContents] = useState<string[]>([]);
  const ext = format(name);
  const local = useRef(localAudio);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let live = true;
    const urls: string[] = [];
    function url(blob: Blob) {
      const result = URL.createObjectURL(blob);
      urls.push(result);
      return result;
    }
    async function load() {
      const data = source
        ? (await db.storage.from("lesson-archive").download(source)).data
        : await local.current?.();
      if (!live) return;
      if (!data || data.size !== size) throw Error();
      const mime: Record<string, string> = {
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        png: "image/png",
        webp: "image/webp",
        mp3: "audio/mpeg",
        m4a: "audio/mp4",
        flac: "audio/flac",
      };
      const href = url(
        data.slice(0, size, mime[ext] || "application/octet-stream"),
      );
      setFile(href);
      if (local.current) return;
      if (ext === "docx") {
        const word = await readWord(data);
        if (!live) return;
        setHtml(word.html);
        if (word.warning) setMessage("Some embedded items could not be shown.");
      } else if (mime[ext]?.startsWith("image/")) setImage(href);
      else if (["pages", "numbers", "zip"].includes(ext)) {
        const zip = await (
          await import("jszip")
        ).default.loadAsync(await data.arrayBuffer());
        if (!live) return;
        if (ext === "zip") {
          setContents(Object.keys(zip.files).filter((k) => !zip.files[k].dir));
          setMessage("ZIP contents");
          return;
        }
        const preview = zip.file(/^preview\.jpg$/i)[0];
        if (preview) {
          const jpg = await preview.async("blob");
          if (!live) return;
          setImage(url(jpg.slice(0, jpg.size, "image/jpeg")));
          setMessage("Embedded preview only. Other pages may be missing.");
        } else setMessage("This document has no embedded preview.");
      } else setMessage("This file type does not support a preview.");
    }
    load().catch(() => {
      if (live)
        setMessage(
          urls.length
            ? "This file could not be displayed."
            : local.current
              ? "Select the original Archive.zip and try again."
              : "Could not load this file. Check your connection and try again.",
        );
    });
    return () => {
      live = false;
      el.close();
      document.body.style.overflow = before;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [source, size, ext]);
  useEffect(() => {
    const images =
      dialog.current?.querySelectorAll<HTMLImageElement>(".wordPaper img");
    images?.forEach((img) => {
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", "Enlarge embedded image");
      img.setAttribute("aria-pressed", "false");
      img.onclick = () => {
        const large = img.classList.toggle("enlarged");
        img.setAttribute("aria-pressed", String(large));
        img.setAttribute(
          "aria-label",
          large ? "Reset embedded image" : "Enlarge embedded image",
        );
      };
      img.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          img.click();
        }
      };
    });
  }, [html]);
  return (
    <dialog
      className="pdfViewer"
      aria-label={"File preview: " + name}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="pdfTop">
        <button aria-label="Close preview" onClick={close}>
          <X />
        </button>
        <b>{name}</b>
        {file && (
          <a aria-label="Download original" download={name} href={file}>
            <Download />
          </a>
        )}
      </div>
      <div className="pdfScroll">
        {message && <p role="status">{message}</p>}
        {contents.map((path) => (
          <div className="zipItem" key={path}>
            {path}
          </div>
        ))}
        {html ? (
          <div
            className="wordPaper"
            style={{ fontSize: (16 * zoom) / 100 + "px" }}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : image ? (
          <img
            className="scan"
            style={{ width: zoom + "%" }}
            alt={name}
            src={image}
            onError={() => setMessage("Unable to show the image.")}
          />
        ) : localAudio && file ? (
          <audio className="clip" controls src={file} />
        ) : (
          !message && <p role="status">Opening file…</p>
        )}
      </div>
      {(html || image) && (
        <div className="pdfBar">
          <button
            aria-label="Zoom out"
            disabled={zoom <= 100}
            onClick={() => setZoom(zoom - 25)}
          >
            <Minus />
          </button>
          <button aria-label="Reset zoom" onClick={() => setZoom(100)}>
            {zoom}%
          </button>
          <button
            aria-label="Zoom in"
            disabled={zoom >= 300}
            onClick={() => setZoom(zoom + 25)}
          >
            <Plus />
          </button>
        </div>
      )}
    </dialog>
  );
}
