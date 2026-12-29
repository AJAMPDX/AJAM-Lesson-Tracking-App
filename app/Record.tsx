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

type Part = { info: Capture; blob: Blob };
function EarlierPart({part}: {part: Part}) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const href = URL.createObjectURL(part.blob);
    setSrc(href);
    return () => URL.revokeObjectURL(href);
  }, [part]);
  return <div style={{flexDirection:"column",alignItems:"center"}}>
    <audio controls src={src || undefined} />
    <a href={src} download={part.info.filename}><Download /> {part.info.filename}</a>
  </div>;
}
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
  const [earlier, setEarlier] = useState<Part[]>([]);
  const [signal, setSignal] = useState("Waiting for audio…");
  const [gap, setGap] = useState(false);
  const [liveCapture, setLiveCapture] = useState<Capture>();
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
      if (recorder.current) finish.current(false);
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
      if (document.visibilityState === "visible" && (!wake.current || wake.current.released)) {
        try {
          const lock = await navigator.wakeLock?.request("screen");
          if (!mounted.current || !recorder.current) await lock?.release();
          else wake.current = lock;
        } catch {}
      }
    };
    window.addEventListener("beforeunload", warn);
    if (phase === "live") void keep();
    if (phase === "live") document.addEventListener("visibilitychange", keep);
    return () => {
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
      const parts = [...earlier, { info: s, blob }];
      for (const [i, part] of parts.entries()) {
        await queueAudio(part.info, part.blob, n => progress(Math.floor((100*i+n)/parts.length)));
        await forget(part.info.id).catch(() => {});
      }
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
  async function start(input: Start, prior: Part[] = []) {
    busy(true);
    setStudent(input.student);
    setPhase("starting");
    const last = prior.at(-1)?.info;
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
        last,
      );
      if (input.student.ensemble) s.ensemble_attendees = last?.ensemble_attendees || [...attendance];
      recorder.current = rec;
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
      const tracks = stream.getAudioTracks();
      let closing = false, done = false, blocked = false;
      let timer = 0, fallback = 0, lastProbe = 0, awaitingAudio = true;
      let lastData = Date.now(), elapsed = 0, tick = lastData;
      const mark = () => {
        interrupted = true;
        setGap(true);
      };
      const flush = () => {
        if (!closing && rec.state !== "inactive") {
          try { rec.requestData(); } catch {}
        }
      };
      const check = () => {
        if (closing || done) return;
        const now = Date.now();
        const delta = now - tick;
        tick = now;
        if (rec.state === "inactive" || tracks.some(t => t.readyState === "ended")) {
          stop(false);
          return;
        }
        const muted = tracks.some(t => t.muted || !t.enabled);
        if (rec.state === "paused" && !muted && !document.hidden) {
          mark();
          try { rec.resume(); } catch {}
        }
        // Some browsers delay their periodic data events after returning from the background.
        if (!muted && now - lastData > 5000 && now - lastProbe > 5000) {
          lastProbe = now;
          flush();
        }
        const stalled = now - lastData > 9000;
        const paused = muted || rec.state === "paused";
        if (paused || stalled || delta > 9000) {
          mark();
          if (paused || stalled) awaitingAudio = true;
        }
        if (!blocked && !paused && !stalled && delta <= 9000) elapsed += Math.max(0, delta);
        if (blocked && !paused && !stalled) flush();
        blocked = paused || stalled;
        setTime(Math.floor(elapsed / 1000));
        setSignal(paused ? "Microphone interrupted. Return to AJAM after the call."
          : stalled ? "No new audio received. If this persists, stop and continue the lesson."
          : awaitingAudio ? "Waiting for audio…"
          : "Recording · Audio received " + Math.floor((now-lastData)/1000) + "s ago");
      };
      const visibility = () => {
        if (document.hidden) flush();
        else check();
      };
      const cleanup = () => {
        clearInterval(timer);
        clearTimeout(fallback);
        document.removeEventListener("visibilitychange", visibility);
        window.removeEventListener("pagehide", flush);
        window.removeEventListener("pageshow", check);
        window.removeEventListener("focus", check);
      };
      rec.ondataavailable = (e) => {
        if (done || !e.data.size) return;
        if (Date.now() - lastData > 9000) mark();
        lastData = Date.now();
        if (rec.state === "recording" && tracks.every(t => !t.muted && t.enabled)) awaitingAudio = false;
        const n = chunks.push(e.data) - 1;
        if (!demo)
          writes = writes.then(() => saveChunk(s.id, n, e.data)).catch(warn);
      };
      rec.onerror = () => { mark(); stop(false); };
      rec.onpause = () => { mark(); check(); };
      rec.onresume = check;
      tracks.forEach(track => {
        track.onended = () => stop(false);
        track.onmute = () => { mark(); flush(); check(); };
        track.onunmute = check;
      });
      function stop(byUser: boolean) {
        if (done || closing) return;
        if (!byUser || Date.now() - lastData > 9000 || rec.state !== "recording" || tracks.some(t => t.muted || t.readyState === "ended")) mark();
        stopped = byUser;
        closing = true;
        setPhase("saving");
        fallback = window.setTimeout(() => { mark(); void finalize(); }, 6000);
        try { if (rec.state !== "inactive") rec.stop(); } catch { mark(); }
      }
      async function finalize() {
        if (done) return;
        done = true;
        cleanup();
        recorder.current = null;
        setPhase("saving");
        rec.stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: chunks[0]?.type || s.mime });
        await writes;
        if (!blob.size) {
          if (!demo) await forget(s.id).catch(() => {});
          fail("No audio captured. Check your microphone and try again.");
          setPhase(last ? "review" : "idle");
          busy(false);
          return;
        }
        s.finished = stopped && !interrupted;
        if (!mounted.current) return;
        if (saved) await saveCapture(s).catch(warn);
        setEarlier(prior);
        setCapture(s);
        audio.current = blob;
        setUrl(URL.createObjectURL(blob));
        if (demo) {
          setPhase("demo");
          busy(false);
          return;
        }
        if (!s.finished || prior.length) {
          setPhase("review");
          busy(false);
          fail(
            "Check the audio for gaps. Continue the lesson or send what you have.",
          );
          refresh();
          return;
        }
        await upload(s, blob);
      };
      rec.onstop = finalize;
      rec.start(2000);
      if (!demo) writes = saveCapture(s).then(() => {}).catch(warn);
      setTime(0);
      setLiveCapture(s);
      setGap(false);
      setSignal("Waiting for audio…");
      setPhase("live");
      finish.current = stop;
      timer = window.setInterval(check, 500);
      document.addEventListener("visibilitychange", visibility);
      window.addEventListener("pagehide", flush);
      window.addEventListener("pageshow", check);
      window.addEventListener("focus", check);
    } catch {
      recorder.current = null;
      stream?.getTracks().forEach((t) => t.stop());
      busy(false);
      setPhase(last ? "review" : "idle");
      fail(
        "Microphone unavailable. Allow microphone access in this browser and try again.",
      );
    }
  }
  const finish = useRef((_byUser: boolean) => {});
  async function recover(s: Capture) {
    const owner = students.find((x) => x.id === s.student_id);
    if (!owner) return;
    try {
      const blob = await restore(s);
      if (!blob.size) throw Error();
      const parts: Part[] = [];
      const seen = new Set([s.id]);
      let id = s.previousId;
      while (id && !seen.has(id)) {
        const info = pending.find(x => x.id === id && x.student_id === s.student_id);
        if (!info) break;
        seen.add(info.id);
        const data = await restore(info);
        if (data.size) parts.unshift({info, blob:data});
        id = info.previousId;
      }
      setEarlier(parts);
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
  const recording = phase === "live" ? liveCapture : capture;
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
      <div className="card pad recorder" data-phase={phase === "live" && !signal.startsWith("Recording") ? "waiting" : phase}>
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
                    {groups.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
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
            {kind && <small>For iPhone lessons, turn on Do Not Disturb and keep AJAM open with the screen unlocked. Calls and other apps can interrupt audio.</small>}
          </>
        ) : (
          <>
            <strong>{student?.name}</strong>
            {!!recording?.ensemble_attendees?.length && <small>{recording.ensemble_attendees.map(id=>memberName(id,students)).join(", ")}</small>}
            {recording && <small>{recording.filename}</small>}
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
                <p role="status" aria-live="off">
                  {signal}
                </p>
                <small role="status">{gap ? "Possible gap. Stop to review or continue in a new part." : "Keep AJAM open and your screen unlocked."}</small>
                <button className="stopLesson" onClick={() => finish.current(true)}>
                  <Square fill="currentColor" />
                  {demo ? "Stop demo" : gap || liveCapture?.previousId ? "Stop & review" : "Stop & upload"}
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
                {earlier.map(part => <EarlierPart key={part.info.id} part={part} />)}
                {url && <audio controls src={url} />}
                {phase === "review" && student && capture && (!capture.finished || earlier.length > 0) &&
                  !pending.some(x => x.previousId === capture.id) && (
                  <button className="primary" onClick={() => {
                    document.querySelectorAll("audio").forEach(player => player.pause());
                    void start(microphone(student), [...earlier, {info:capture, blob:audio.current!}]);
                  }}><Mic /> Continue lesson</button>
                )}
                {phase === "review" && capture && (
                  <button
                    className="primary"
                    onClick={() => upload(capture, audio.current!)}
                  >
                    {earlier.length ? "Send all parts to Dropbox" : "Send to Dropbox"}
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
                    setEarlier([]);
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
            .filter((x) => x.id !== capture?.id && !earlier.some(p => p.info.id === x.id))
            .sort((a,b) => b.started_at.localeCompare(a.started_at))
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
