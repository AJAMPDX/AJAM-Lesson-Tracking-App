import { useEffect, useRef, useState } from "react";
import { X, Download, Minus, Plus, ChevronUp, ChevronDown } from "lucide-react";
import type {
  PDFDocumentProxy,
  PDFDocumentLoadingTask,
  RenderTask,
} from "pdfjs-dist";
import { db } from "./data";

type Props = {
  name: string;
  objectName: string | Blob;
  size: number;
  close: () => void;
};

function Sheet({
  doc,
  num,
  zoom,
}: {
  doc: PDFDocumentProxy;
  num: number;
  zoom: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const host = ref.current!;
    let cancel = () => {};
    const observer = new IntersectionObserver(
      ([entry]) => {
        cancel();
        if (!entry.isIntersecting) return;
        let live = true,
          task: RenderTask | undefined;
        const canvas = document.createElement("canvas");
        cancel = () => {
          live = false;
          task?.cancel();
          canvas.remove();
          canvas.width = canvas.height = 0;
        };
        async function draw() {
          const page = await doc.getPage(num);
          if (!live) return;
          const view = page.getViewport({ scale: 1 });
          host.style.aspectRatio = view.width + "/" + view.height;
          const scale = Math.min(
            (host.clientWidth * Math.min(3, window.devicePixelRatio || 1)) /
              view.width,
            Math.sqrt(4000000 / (view.width * view.height)),
            4096 / Math.max(view.width, view.height),
          );
          const viewport = page.getViewport({ scale });
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          task = page.render({ canvas, viewport });
          await task.promise;
          if (live) {
            host.append(canvas);
            page.cleanup();
          }
        }
        setFailed(false);
        draw().catch(() => {
          if (live) setFailed(true);
        });
      },
      { root: host.parentElement, rootMargin: "220px 0px" },
    );
    observer.observe(host);
    return () => {
      observer.disconnect();
      cancel();
    };
  }, [doc, num, zoom]);
  return (
    <div
      ref={ref}
      className="pdfSheet"
      aria-label={"Page " + num}
      role="img"
      style={{ width: zoom + "%" }}
    >
      <small>
        {failed
          ? "Unable to display this page. Use Download to open the original."
          : "Page " + num}
      </small>
    </div>
  );
}

export default function PdfViewer({ name, objectName, size, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    scroll = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy>(),
    [file, setFile] = useState(""),
    [error, setError] = useState("");
  const [current, setCurrent] = useState(1),
    [zoom, setZoom] = useState(100);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let active = true,
      url = "",
      task: PDFDocumentLoadingTask | undefined;
    async function load() {
      const result =
        typeof objectName !== "string"
          ? { data: objectName, error: null }
          : await db.storage.from("lesson-archive").download(objectName);
      if (!active) return;
      if (result.error || !result.data || result.data.size !== size)
        throw Error();
      const pdf = result.data.slice(0, size, "application/pdf");
      url = URL.createObjectURL(pdf);
      setFile(url);
      const [lib, data] = await Promise.all([
        import("pdfjs-dist/legacy/build/pdf.mjs"),
        pdf.arrayBuffer(),
      ]);
      if (!active) return;
      const base = window.location.origin + "/pdfjs/";
      lib.GlobalWorkerOptions.workerSrc = base + "worker.mjs?v=" + lib.version;
      task = lib.getDocument({
        data,
        cMapUrl: base + "cmaps/",
        cMapPacked: true,
        standardFontDataUrl: base + "standard_fonts/",
        wasmUrl: base + "wasm/",
        iccUrl: base + "iccs/",
      });
      const pdfDoc = await task.promise;
      if (active) setDoc(pdfDoc);
    }
    load().catch(() => {
      if (active)
        setError(
          url
            ? "Preview unavailable. Try downloading the original PDF."
            : "Unable to load this PDF. Check your connection and try again.",
        );
    });
    return () => {
      active = false;
      el.close();
      document.body.style.overflow = previous;
      if (url) URL.revokeObjectURL(url);
      void task?.destroy();
    };
  }, [objectName, size]);
  function jump(index: number) {
    const area = scroll.current!;
    const target = area.children[index - 1] as HTMLElement;
    if (target) {
      area.scrollTop = target.offsetTop;
      setCurrent(index);
    }
  }
  function resize(value: number) {
    const area = scroll.current!;
    const target = area.children[current - 1] as HTMLElement;
    const ratio = (area.scrollTop - target.offsetTop) / target.offsetHeight;
    const horizontal =
      (area.scrollLeft + area.clientWidth / 2) / area.scrollWidth;
    setZoom(value);
    requestAnimationFrame(() => {
      area.scrollTop = target.offsetTop + ratio * target.offsetHeight;
      area.scrollLeft = horizontal * area.scrollWidth - area.clientWidth / 2;
    });
  }
  return (
    <dialog
      className="pdfViewer"
      ref={dialog}
      aria-label={"PDF preview: " + name}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="pdfTop">
        <button onClick={close} aria-label="Close PDF">
          <X />
        </button>
        <b>{name}</b>
        {file && (
          <a href={file} download={name} aria-label="Download PDF">
            <Download />
          </a>
        )}
      </div>
      {doc ? (
        <>
          <div
            className="pdfScroll"
            ref={scroll}
            onScroll={(e) => {
              const area = e.currentTarget,
                middle = area.scrollTop + area.clientHeight / 2;
              const idx = Array.from(area.children).findIndex(
                (x) => (x as HTMLElement).offsetTop + x.clientHeight > middle,
              );
              if (idx >= 0) setCurrent(idx + 1);
            }}
          >
            {Array.from({ length: doc.numPages }, (_, i) => (
              <Sheet key={i} doc={doc} num={i + 1} zoom={zoom} />
            ))}
          </div>
          <div className="pdfBar">
            <button
              aria-label="Previous page"
              disabled={current === 1}
              onClick={() => jump(current - 1)}
            >
              <ChevronUp />
            </button>
            <span>
              {current} / {doc.numPages}
            </span>
            <button
              aria-label="Next page"
              disabled={current === doc.numPages}
              onClick={() => jump(current + 1)}
            >
              <ChevronDown />
            </button>
            <button
              aria-label="Zoom out"
              disabled={zoom <= 100}
              onClick={() => resize(zoom - 25)}
            >
              <Minus />
            </button>
            <button aria-label="Fit width" onClick={() => resize(100)}>
              {zoom}%
            </button>
            <button
              aria-label="Zoom in"
              disabled={zoom >= 300}
              onClick={() => resize(zoom + 25)}
            >
              <Plus />
            </button>
          </div>
        </>
      ) : (
        <p role="status">{error || "Opening PDF…"}</p>
      )}
    </dialog>
  );
}
