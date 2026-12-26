import { useEffect, useRef, useState } from "react";
import { Mic, Square, Download, AudioLines } from "lucide-react";

export function Record({ busy }: { busy: (b: boolean) => void }) {
  const rec = useRef<MediaRecorder | null>(null);
  const [url, setUrl] = useState(""),
    [error, setError] = useState(""),
    [time, setTime] = useState(0),
    [live, setLive] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    if (!live) return;
    const start = Date.now(),
      timer = setInterval(
        () => setTime(Math.floor((Date.now() - start) / 1000)),
        500,
      );
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [live]);
  useEffect(
    () => () => rec.current?.stream.getTracks().forEach((t) => t.stop()),
    [],
  );
  const [ext, setExt] = useState("m4a");
  async function start() {
    busy(true);
    setError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      rec.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = () =>
        setError("Recording interrupted. Check the audio before leaving.");
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
        const type = chunks[0]?.type || recorder.mimeType;
        if (chunks.length) {
          setUrl(URL.createObjectURL(new Blob(chunks, { type })));
          setExt(type.includes("mp4") ? "m4a" : "webm");
        } else setError("No audio captured. Try again.");
        setLive(false);
        busy(false);
      };
      recorder.start(1000);
      setTime(0);
      setLive(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      busy(false);
      setError("Microphone unavailable. Check browser permissions.");
    }
  }
  return (
    <div className="card pad recorder">
      <AudioLines size={40} />
      <h1>
        {[Math.floor(time / 3600), Math.floor(time / 60) % 60, time % 60]
          .map((n) => String(n).padStart(2, "0"))
          .join(":")}
      </h1>
      <p>
        Short microphone test only. Keep this screen open. Audio stays on this
        device and disappears when you leave unless you download it.
      </p>
      {live ? (
        <button className="primary" onClick={() => rec.current?.stop()}>
          <Square />
          Stop
        </button>
      ) : url ? (
        <>
          <audio controls src={url} />
          <a className="primary" href={url} download={"AJAM-test." + ext}>
            <Download />
            Save audio
          </a>
          <button
            onClick={() => {
              setUrl("");
              setTime(0);
            }}
          >
            Discard
          </button>
        </>
      ) : (
        <button className="primary" onClick={start}>
          <Mic />
          Start test
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
