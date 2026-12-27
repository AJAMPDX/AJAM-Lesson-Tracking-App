import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  Download,
  AudioLines,
  ArrowLeft,
  Check,
} from "lucide-react";
import { EnsembleEditor, Members, memberName } from "./Ensembles";
import type { Student } from "./data";
import {
  captureInfo,
  saveChunk,
  saveCapture,
  forget,
  unfinished,
  restore,
  queueAudio,
  transfers,
  type Transfer,
  type Capture,
} from "./lessonAudio";

type Start = { student: Student; stream: Promise<MediaStream>; started: Date };
export function microphone(student: Student): Start {
  return {
    student,
    started: new Date(),
    stream:
      navigator.mediaDevices?.getUserMedia({ audio: { channelCount: 1 } }) ??
      Promise.reject(Error("No microphone")),
  };
}
export function Record({
  students,
  demo,
  busy,
  initial,
  rememberGroup,
  back,
}: {
  students: Student[];
  demo: boolean;
  busy: (b: boolean) => void;
  initial: Student | null;
  rememberGroup: (s: Student) => void;
  back: (s: Student) => void;
}) {
  const available = students.filter(x => !x.archived);
  const [student, setStudent] = useState<Student | undefined>(initial || undefined);
  const [kind, chooseKind] = useState<"Student"|"Ensemble"|null>(null);
  const [creating, setCreating] = useState(false);
  const [attendance, setAttendance] = useState<string[]>([]);
  const groups = available.filter(x => x.ensemble).sort((a,b) => a.ensemble!.number-b.ensemble!.number);
  const individuals = available.filter(x => !x.ensemble);
  function choose(profile?: Student) {
    setStudent(profile);
    setAttendance(profile?.ensemble?.members || []);
    setCreating(false);
    fail("");
  }
  const [capture, setCapture] = useState<Capture>();
  const [phase, setPhase] = useState<
    | "idle"
    | "starting"
    | "live"
    | "saving"
    | "uploading"
    | "queued"
    | "review"
    | "demo"
  >("idle");
  const [time, setTime] = useState(0),
    [percent, progress] = useState(0),
    [error, fail] = useState(""),
    [url, setUrl] = useState("");
  const [pending, setPending] = useState<Capture[]>([]),
    [history, setHistory] = useState<Transfer[]>([]);
  const recorder = useRef<MediaRecorder | null>(null),
    audio = useRef<Blob | null>(null),
    booted = useRef(false),
    mounted = useRef(true);
  const active = ["starting", "live", "saving", "uploading"].includes(phase);
  const wake = useRef<WakeLockSentinel | null>(null);
  function refresh() {
    if (demo) return;
    unfinished(students)
      .then(setPending)
      .catch(() => {});
    transfers()
      .then(setHistory)
      .catch(() => fail("Cannot check Dropbox transfers right now."));
  }
  useEffect(() => {
    mounted.current = true;
    if (!booted.current) {
      booted.current = true;
      refresh();

    }
    const timer = demo
      ? undefined
      : setInterval(() => {
          if (!recorder.current) refresh();
        }, 60000);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      void wake.current?.release();
    };
  }, []);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const keep = async () => {
      if (document.visibilityState === "visible") {
        try {
          const lock = await navigator.wakeLock?.request("screen");
          if (!mounted.current || !recorder.current) await lock?.release();
          else wake.current = lock;
        } catch {}
      }
    };
    window.addEventListener("beforeunload", warn);
    if (phase === "live") void keep();
    const start = Date.now();
    const timer =
      phase === "live"
        ? setInterval(
            () => setTime(Math.floor((Date.now() - start) / 1000)),
            500,
          )
        : undefined;
    if (phase === "live") document.addEventListener("visibilitychange", keep);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", keep);
      void wake.current?.release();
      wake.current = null;
    };
  }, [phase]);
  async function upload(s: Capture, blob: Blob) {
    busy(true);
    setPhase("uploading");
    fail("");
    progress(0);
    try {
      await queueAudio(s, blob, progress);
      await forget(s.id).catch(() => {});
      setPhase("queued");
      refresh();
    } catch {
      setPhase("review");
      fail(
        "Transfer paused. Keep this audio and retry when connected. You can also save a copy below.",
      );
    } finally {
      busy(false);
    }
  }
  async function start(input: Start) {
    busy(true);
    setStudent(input.student);
    setPhase("starting");
    setTime(0);
    setUrl("");
    fail("");
    let stream: MediaStream | undefined;
    try {
      stream = await input.stream;
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType = [
        "audio/mp4",
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
      ].find((x) => MediaRecorder.isTypeSupported(x));
      const rec = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 64000,
      });
      const s = captureInfo(
        input.student,
        rec.mimeType || mimeType || "audio/webm",
        input.started,
      );
      if (input.student.ensemble) s.ensemble_attendees = [...attendance];
      recorder.current = rec;
      setCapture(s);
      const chunks: Blob[] = [];
      let stopped = false,
        interrupted = false,
        saved = !demo;
      let writes = Promise.resolve();
      const warn = () => {
        saved = false;
        fail(
          "Device storage is low. Keep AJAM open until the upload finishes.",
        );
      };
      rec.onstart = () => {
        if (!demo)
          writes = saveCapture(s)
            .then(() => {})
            .catch(warn);
      };
      rec.ondataavailable = (e) => {
        if (!e.data.size) return;
        const n = chunks.push(e.data) - 1;
        if (!demo)
          writes = writes.then(() => saveChunk(s.id, n, e.data)).catch(warn);
      };
      rec.onerror = () => {
        interrupted = true;
        if (rec.state !== "inactive") rec.stop();
      };
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (!stopped) {
            interrupted = true;
            if (rec.state !== "inactive") rec.stop();
          }
        };
        track.onmute = () => {
          if (!stopped)
            fail("Microphone interrupted. Check the audio before sending.");
          interrupted = true;
        };
      });
      rec.onstop = async () => {
        recorder.current = null;
        setPhase("saving");
        rec.stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: chunks[0]?.type || s.mime });
        await writes;
        if (!blob.size) {
          if (!demo) await forget(s.id).catch(() => {});
          fail("No audio captured. Check your microphone and try again.");
          setPhase("idle");
          busy(false);
          return;
        }
        s.finished = stopped && !interrupted;
        if (saved) await saveCapture(s).catch(warn);
        audio.current = blob;
        setUrl(URL.createObjectURL(blob));
        if (demo) {
          setPhase("demo");
          busy(false);
          return;
        }
        if (!s.finished) {
          setPhase("review");
          busy(false);
          fail(
            "Recording interrupted. Listen before sending this partial recording.",
          );
          refresh();
          return;
        }
        await upload(s, blob);
      };
      rec.start(5000);
      setPhase("live");
      finish.current = () => {
        if (rec.state === "recording") {
          stopped = true;
          setPhase("saving");
          rec.stop();
        }
      };
    } catch {
      recorder.current = null;
      stream?.getTracks().forEach((t) => t.stop());
      busy(false);
      setPhase("idle");
      fail(
        "Microphone unavailable. Allow microphone access in this browser and try again.",
      );
    }
  }
  const finish = useRef(() => {});
  async function recover(s: Capture) {
    const owner = students.find((x) => x.id === s.student_id);
    if (!owner) return;
    try {
      const blob = await restore(s);
      if (!blob.size) throw Error();
      setStudent(owner);
      setCapture(s);
      setUrl(URL.createObjectURL(blob));
      audio.current = blob;
      fail(s.finished ? "" : "Interrupted recording. Listen before sending.");
      setPhase("review");
    } catch {
      fail("Unable to recover audio on this device.");
    }
  }
  const status: Record<string, string> = {
    uploading: "Upload incomplete",
    queued: "Queued for Dropbox",
    transferring: "Sending to Dropbox",
    delivered: "In Dropbox · Processing",
    filed: "Lesson ready",
    review: "Needs review",
  };
  const recent = history.find((x) => x.id === capture?.id);
  return (
    <>
      {!active && student && (
        <button onClick={() => back(student)}>
          <ArrowLeft />
          {student.name}
        </button>
      )}
      <div className="card pad recorder" data-phase={phase}>
        {phase === "queued" ? <Check /> : <AudioLines />}
        {phase === "idle" ? (
          <>
            <h2>Who is this lesson for?</h2>
            <div className="switch recordKinds" role="group" aria-label="Lesson type">
              {(["Student","Ensemble"] as const).map(type=>(
                <button key={type} type="button" aria-pressed={kind===type}
                  className={kind===type ? "active" : ""}
                  onClick={()=>{
                    if (kind===type) return;
                    chooseKind(type);
                    choose(initial && !!initial.ensemble===(type==="Ensemble") ? initial : undefined);
                  }}>{type}</button>
              ))}
            </div>
            {kind==="Student" && (individuals.length ? <label>Student
              <select value={student?.id || ""} onChange={e=>choose(individuals.find(x=>x.id===e.target.value))}>
                <option value="">Choose a student</option>
                {individuals.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label> : <p>Add or restore a student to start a lesson.</p>)}
            {kind==="Ensemble" && <div className="recordGroup">
              {!creating && <>
                <label>Ensemble
                  <select value={student?.id || ""} onChange={e=>choose(groups.find(x=>x.id===e.target.value))}>
                    <option value="">Choose an ensemble</option>
                    {groups.map(x=><option key={x.id} value={x.id}>{x.ensemble && x.name !== "Ensemble " + x.ensemble.number ? "#" + x.ensemble.number + " · " : ""}{x.name}</option>)}
                  </select>
                </label>
                <button className="addGroup" onClick={()=>setCreating(true)}>+ New ensemble</button>
                {student?.ensemble && <>
                  <p>Who’s playing today? Changes apply only to this recording.</p>
                  <Members key={student.id} people={students} group={student} ids={attendance} change={setAttendance}/>
                  {!attendance.length && <small>Select the students present to continue.</small>}
                </>}
              </>}
              {creating && <EnsembleEditor people={students} cancel={()=>setCreating(false)}
                saved={group=>{rememberGroup(group);choose(group);}}/>}
            </div>}
            {kind && !creating && <button
              disabled={!student || student.archived || (kind==="Ensemble" && !attendance.length)}
              className="primary startLesson"
              onClick={() => student && !student.archived && start(microphone(student))}
            >
              <Mic /> Start lesson
            </button>}
          </>
        ) : (
          <>
            <strong>{student?.name}</strong>
            {!!capture?.ensemble_attendees?.length && <small>{capture.ensemble_attendees.map(id=>memberName(id,students)).join(", ")}</small>}
            {capture && <small>{capture.filename}</small>}
            {phase === "starting" ? (
              <p>Waiting for microphone…</p>
            ) : phase === "live" ? (
              <>
                <h1>
                  {[
                    Math.floor(time / 3600),
                    Math.floor(time / 60) % 60,
                    time % 60,
                  ]
                    .map((x) => String(x).padStart(2, "0"))
                    .join(":")}
                </h1>
                <p role="status">
                  Recording · Keep AJAM open and your screen unlocked.
                </p>
                <button className="stopLesson" onClick={() => finish.current()}>
                  <Square fill="currentColor" />
                  {demo ? "Stop demo" : "Stop & upload"}
                </button>
              </>
            ) : phase === "saving" ? (
              <p>Saving audio…</p>
            ) : phase === "uploading" ? (
              <>
                <p role="status">Saving for Dropbox · {percent}%</p>
                <progress max={100} value={percent} />
              </>
            ) : (
              <>
                {phase === "queued" && (
                  <>
                    <b role="status">{status[recent?.status || "queued"]}</b>
                    <p>
                      Saved privately. You can leave this screen. The hourly
                      check handles Dropbox and transcription.
                    </p>
                  </>
                )}
                {url && <audio controls src={url} />}
                {phase === "review" && capture && (
                  <button
                    className="primary"
                    onClick={() => upload(capture, audio.current!)}
                  >
                    Send to Dropbox
                  </button>
                )}
                {url && (
                  <a href={url} download={capture?.filename}>
                    <Download />
                    Save a copy
                  </a>
                )}
                <button
                  onClick={() => {
                    chooseKind(null);
                    choose();
                    setPhase("idle");
                    setCapture(undefined);
                    setUrl("");
                    audio.current = null;
                    fail("");
                    refresh();
                  }}
                >
                  Back to recorder
                </button>
              </>
            )}
          </>
        )}
        {demo && (
          <small>Demo only · Audio stays on this device until you leave.</small>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      {!active && !demo && (
        <>
          {pending
            .filter((x) => x.id !== capture?.id)
            .map((x) => (
              <button
                className="card row"
                key={x.id}
                onClick={() => recover(x)}
              >
                <span>
                  {x.filename}
                  <small>Review saved audio on this device</small>
                </span>
              </button>
            ))}
          {history.length > 0 && (
            <>
              <h2>Recent recordings</h2>
              <div className="card">
                {history.slice(0, 10).map((x) => (
                  <div key={x.id} className="row">
                    <span>
                      {x.filename}
                      <small>{status[x.status]}</small>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
