"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Pencil,
  Eye,
  House,
  Users,
  Mic,
  BookOpen,
  ListChecks,
  Plus,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Search,
  LogOut,
  X,
  Music2,
} from "lucide-react";
import { db, emptyStudio, loadStudio, Studio, Lesson, Student, Task } from "./data";
import { EnsembleNumber, Rename, type RenameItem } from "./Rename";
import { StudentHistory, FolderName, fullDate } from "./StudentHistory";
import { Continuing } from "./Continuing";
import { LessonDocument } from "./LessonDocument";
import { Summary } from "./Summary";
import { lessonContent } from "./summary";
import { Assignments } from "./Assignments";
import { Instruments, instrumentLabel, readInstruments } from "./Instruments";
import { Record } from "./Record";
import { EnsembleEditor, rosterLabel } from "./Ensembles";

const date = (s: string) =>
  new Date(s + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
const today = () => new Date().toLocaleDateString("sv-SE");
export default function App() {
  return <StudioView />;
}

function StudioView({ preview, exit }: { preview?: Studio; exit?: () => void }) {
  const [owner, setOwner] = useState(false);
  const [snapshot, setSnapshot] = useState<Studio | null>(null);
  const previewRequest = useRef(0);
  const [recordQuery, recordSearch] = useState("");
  const [folder, browse] = useState<FolderName | null>(null);
  const [selected, select] = useState("");
  const [showTranscript, readTranscript] = useState(false);
  const [origin, setOrigin] = useState("Lessons");
  const [data, setData] = useState<Studio>(preview || emptyStudio),
    [mode, setMode] = useState(preview ? "student" : "loading"),
    [page, setPage] = useState("Home");
  const [startInput, setStartInput] = useState<Student | null>(null);
  const rosterDialog = useRef<HTMLDialogElement>(null);
  const [editor, editGroup] = useState<Student | "new" | null>(null);
  useEffect(() => {
    if (editor) rosterDialog.current?.showModal();
  }, [editor]);
  const [sid, setSid] = useState(preview?.students[0].id || ""),
    [lid, setLid] = useState(""),
    [modal, setModal] = useState(""),
    [q, search] = useState("");
  const [error, setError] = useState(""),
    [busy, lock] = useState(false),
    [recording, setRecording] = useState(false);
  const teacher = mode === "teacher";
  const guest = mode === "loading" || mode === "signed-out";
  const sessionVersion = useRef(0);
  const transcript = teacher && showTranscript;
  const [tab, setTab] = useState<"Students"|"Ensembles"|"Archived">("Students");
  const people = data.students;
  const studentIndex = useMemo(() => new Map(people.map(x => [x.id, x])), [people]);
  const person = (id: string) => studentIndex.get(id);
  const activeStudents = people.filter(x => !x.archived && !x.ensemble);
  const groups = people.filter(x=> !x.archived && x.ensemble).sort((a,b)=>a.ensemble!.number-b.ensemble!.number);
  const archivedStudents = people.filter(x => x.archived);
  const rosterStudents = tab === "Archived" ? archivedStudents : tab === "Ensembles" ? groups : activeStudents;
  const lessons = useMemo(() => teacher ? data.lessons :
    data.lessons.filter(x => x.published && studentIndex.has(x.student_id)),
    [data.lessons, studentIndex, teacher]);
  const tasks = useMemo(() => {
    const ids = new Set(lessons.map(x => x.id));
    return data.tasks.filter(t => ids.has(t.lesson_id));
  }, [lessons, data.tasks]);
  const query = useDeferredValue(q.trim().toLowerCase());
  const lessonResults = useMemo(() => {
    if (page !== "Lessons" || !teacher || !query) return lessons;
    return lessons.filter(x => [x.title, x.transcriptTitle || "", studentIndex.get(x.student_id)?.name, x.summary, x.transcript]
      .some(value => value?.toLowerCase().includes(query)));
  }, [lessons, page, query, studentIndex, teacher]);
  const s = person(sid) || people[0],
    l = lessons.find((x) => x.id === lid) || lessons[0];
  const go = (p: string) => {
    previewRequest.current++;
    if (recording) return;
    if (p === "Students" && page !== "Profile") setTab("Students");
    if (p !== "Record") setStartInput(null);
    editGroup(null);
    setPage(p);
    search("");
    setError("");
    setModal("");
    window.scrollTo(0, 0);
  };
  function show(name: string) {
    setError("");
    setModal(name);
  }
  async function run(fn: () => Promise<void>) {
    lock(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message || "Please try again.");
    } finally {
      lock(false);
    }
  }
  async function sync() {
    const version = ++sessionVersion.current;
    const { data, teacher } = await loadStudio();
    const allowed = teacher && (await db.rpc("can_preview_student")).data === true;
    if (version !== sessionVersion.current) return;
    setOwner(allowed);
    setData(data);
    setTab("Students");
    setMode(teacher ? "teacher" : "student");
    setSid(data.students[0]?.id || "");
    go("Home");
  }
  async function previewStudent(student: Student) {
    if (!owner || mode !== "teacher" || preview || recording) return;
    const request = ++previewRequest.current;
    const { data: view, error } = await db.rpc("preview_student", { profile: student.id });
    if (request !== previewRequest.current) return;
    if (error || view?.students?.length !== 1 || view.students[0].id !== student.id)
      throw Error("Can't open this student preview. Please refresh and try again.");
    view.students[0].name = student.name;
    const titles = new Map(data.lessons.map(x => [x.id,x.summary_label]));
    for (const row of view.lessons) {
      row.summary_label = titles.get(row.id);
      row.title = row.summary_label || row.title;
    }
    setSnapshot(view);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (preview) return;
    void run(async () => {
      try {
        const { data, error } = await db.auth.getSession();
        if (error) throw error;
        if (data.session) await sync();
      } finally {
        setMode(current => current === "loading" ? "signed-out" : current);
      }
    });
    const { data: listener } = db.auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT") {
        previewRequest.current++;
        editGroup(null);
        setOwner(false);
        setSnapshot(null);
        setData(emptyStudio);
        sessionVersion.current++;
        setMode("signed-out");
        setRecording(false);
        setStartInput(null);
        setError("");
        search("");
        recordSearch("");
        setSid("");
        setLid("");
        setPage("Home");
        setModal("");
      }
    });
    return () => { sessionVersion.current++; listener.subscription.unsubscribe(); };
  }, [preview]);
  function openLesson(x: Lesson, showText = false) {
    setOrigin(page === "Lesson" ? origin : page);
    readTranscript(teacher && showText);
    select(x.id);
    setLid(x.id);
    setSid(x.student_id);
    go("Lesson");
  }
  async function changeArchive(student: Student) {
    const archived = !student.archived;
    if (archived && !window.confirm(
      "Archive " + student.name + "? Their lessons, assignments and existing access will stay intact. You can restore them anytime."
    )) return;
    {
      const result = await db.from("students").update({ archived })
        .eq("id", student.id).select("id").single();
      if (result.error) throw result.error;
    }
    setData(prev => ({
      ...prev,
      students: prev.students.map(x => x.id === student.id ? { ...x, archived } : x),
    }));
    setTab(archived ? "Archived" : student.ensemble ? "Ensembles" : "Students");
  }
  function rememberGroup(group: Student) {
    setData(prev => ({...prev, students: [...prev.students.filter(x=>x.id!==group.id), group]}));
  }
  function profile(x: Student) {
    setTab(x.archived ? "Archived" : x.ensemble ? "Ensembles" : "Students");
    browse(null);
    select("");
    setSid(x.id);
    go("Profile");
  }
  async function save(f: FormData) {
    const val = (k: string) => String(f.get(k) || "").trim();
    if (modal === "Activate account") {
      const result = await db.auth.signUp({
        email: val("email"),
        password: String(f.get("password")),
        options: { emailRedirectTo: window.location.origin },
      });
      if (result.error) throw result.error;
      if (result.data.session) {
        await sync();
        return;
      }
      show("Check your email");
      return;
    }
    if (modal === "Check your email") {
      show("Sign in");
      return;
    }
    if (!modal || modal === "Sign in" || guest) {
      const r = await db.auth.signInWithPassword({
        email: val("email"),
        password: String(f.get("password")),
      });
      if (r.error) throw r.error;
      await sync();
      return;
    }
    if (modal === "Link student account" && teacher && s) {
      if (val("email").toLowerCase() !== val("confirm").toLowerCase())
        throw Error("Email addresses must match.");
      const r = await db.rpc("connect_ajam_student", {
        profile: s.id,
        verified_email: val("email"),
      });
      if (r.error || !r.data)
        throw Error(
          "Could not link this address. Check that the student activated their account, verified the email and is not already linked.",
        );
      const studio = await loadStudio();
      setData(studio.data);
      show("");
      return;
    }
    const insert = async (table: string, row: object) => {
      const r = await db.from(table).insert(row).select().single();
      if (r.error) throw r.error;
      return r.data;
    };
    if (modal === "Edit instruments" && teacher && s) {
      const fields = readInstruments(f);
      {
        const result = await db.from("students").update(fields)
          .eq("id", s.id).select("id").single();
        if (result.error) throw result.error;
      }
      setData(prev => ({
        ...prev,
        students: prev.students.map(x => x.id === s.id ? { ...x, ...fields } : x),
      }));
      show("");
      return;
    }
    if (modal === "Add student") {
      const student = await insert("students", {
        name: val("name"),
        ...readInstruments(f),
      });
      setData({ ...data, students: [student, ...data.students] });
      profile(student);
    }
  }
  const rename: RenameItem = (kind,id,name) => owner && teacher && !preview ? (
    <Rename kind={kind} id={id} name={name} disabled={busy || recording}
      saved={value => setData(prev => kind === "profile" ? {
        ...prev, students: prev.students.map(x => x.id === id ?
          { ...x, canonicalName:x.canonicalName || x.name, name:value } : x).sort((a,b) => a.name.localeCompare(b.name)),
      } : {
        ...prev, lessons: prev.lessons.map(x => x.id !== id ? x : kind === "summary"
          ? { ...x, title:value, summary_label:value }
          : { ...x, transcriptTitle:value }),
      })} />
  ) : null;
  async function updateLesson(fields: Pick<Lesson, "published">) {
    {
      const r = await db
        .from("lessons")
        .update(fields)
        .eq("id", l.id)
        .select("id")
        .single();
      if (r.error) throw r.error;
    }
    setData({
      ...data,
      lessons: data.lessons.map((x) => (x === l ? { ...x, ...fields } : x)),
    });
  }
  function toggle(t: Task) {
    if (preview) return;
    void run(async () => {
      {
        const r = await db
          .from("assignments")
          .update({ done: !t.done })
          .eq("id", t.id)
          .select("id")
          .single();
        if (r.error) throw r.error;
      }
      setData({
        ...data,
        tasks: data.tasks.map((x) => (x === t ? { ...x, done: !x.done } : x)),
      });
    });
  }
  const nav = teacher
    ? ["Home", "Students", "Record", "Lessons"]
    : ["Home", "Lessons"];
  const roster = (arr: Student[]) => (
    <div className="card">
      {arr.map((x, i) => (
        <button key={x.id} className="row" onClick={() => profile(x)}>
          <b className={"avatar tone" + (i % 4)}>
            {x.ensemble ? x.ensemble.number : x.name
              .split(/\s+/)
              .map((a) => a[0])
              .join("")
              .slice(0, 2)}
          </b>
          <span>
            {x.name}
            <small>{x.ensemble ? rosterLabel(x, people) : instrumentLabel(x)}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!arr.length && <p>No matching profiles.</p>}
    </div>
  );
  const history = (arr: Lesson[]) => (
    <div className="card">
      {arr.map((x) => (
        <button key={x.id} className="row" onClick={() => openLesson(x)}>
          <b className="tile">
            <Music2 />
          </b>
          <span>
            {x.title}
            <small>
              {person(x.student_id)?.name} · {date(x.taught_on)}
            </small>
          </span>
          {!x.published && <em>Draft</em>}
          <ChevronRight />
        </button>
      ))}
      {!arr.length && <p>No lessons yet.</p>}
    </div>
  );
  const checklist = (arr: Task[]) => (
    <div className="card">
      {arr.map((t) => (
        <button
          key={t.id}
          className="row"
          disabled={busy || !!preview}
          onClick={() => toggle(t)}
          aria-pressed={t.done}
        >
          <b className={t.done ? "box done" : "box"}>{t.done && <Check />}</b>
          <span>{t.instruction}</span>
        </button>
      ))}
      {!arr.length && <p>No assignments yet.</p>}
    </div>
  );
  const section = (name: string, to: string) => (
    <div className="between">
      <h2>{name}</h2>
      <button onClick={() => go(to)}>
        View all <ChevronRight />
      </button>
    </div>
  );
  const filter = (
    <label className="search">
      <Search />
      <input
        type="search"
        aria-label={"Search " + page.toLowerCase()}
        placeholder={"Search " + page.toLowerCase()}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
  const matches = (value: string) =>
    value.toLowerCase().includes(q.toLowerCase());
  const assigned = tasks.filter((t) => t.lesson_id === l?.id);
  const content = lessonContent(page === "Lesson" ? l?.summary || "" : "", assigned);
  const currentTab = page === "Lesson" ? "Lessons" :
    page === "Profile" || page === "Continuing lesson record" ? "Students" : page;
  if (snapshot && owner && mode === "teacher") {
    const selectedStudent = person(snapshot.students[0].id);
    return <StudioView preview={snapshot} exit={() => {
      setSnapshot(null);
      if (selectedStudent) profile(selectedStudent);
      else go("Students");
    }} />;
  }
  return (
    <>
      {!guest && <>
      {preview && (
        <aside className="previewBar">
          <div className="wrap">
            <Eye aria-hidden="true" />
            <span>Viewing as <strong>{preview.students[0].name}</strong><small>Read-only preview</small></span>
            <button onClick={exit}><ArrowLeft /> Exit preview</button>
          </div>
        </aside>
      )}
      <header>
        <div className="wrap between">
          <button
            className="brand"
            disabled={recording}
            onClick={() => go("Home")}
            aria-label="Alan Jones Academy of Music home"
          >
            <img src="/ajam.png" alt="AJAM" />
            <span>
              Alan Jones
              <br />
              Academy of Music
            </span>
          </button>
          <nav aria-label="Main">
            {nav.map((n) => {
              const Icon = {
                Home: House,
                Students: Users,
                Record: Mic,
                Lessons: BookOpen,
              }[n]!;
              return (
                <button
                  key={n}
                  disabled={recording}
                  className={currentTab === n ? "active" : ""}
                  aria-current={currentTab === n ? "page" : undefined}
                  onClick={() => {
                    if (!teacher && n === "Lessons") {
                      browse(null);
                      select("");
                    }
                    go(n);
                  }}
                >
                  <Icon />
                  {n}
                </button>
              );
            })}
          </nav>
          {!preview && <button
            disabled={busy || recording}
            aria-label="Sign out"
            onClick={() => run(async () => {
              const { error } = await db.auth.signOut();
              if (error) throw error;
              location.reload();
            })}
          ><LogOut /></button>}
        </div>
      </header>
      <main key={page} className="wrap" data-page={page}>
        {error && !modal && <p role="alert">{error}</p>}
        {page === "Home" && (
          <>
            <div className="between">
              <h1>
                {teacher
                  ? "My studio"
                  : s
                    ? "Hi, " + s.name.split(" ")[0] + "."
                    : "My lessons"}
              </h1>
            </div>
            <section>
              <div className="grooves" aria-hidden="true" />
              <div className="copy">
                <label>
                  {lessons[0]
                    ? lessons[0].published
                      ? "Latest lesson"
                      : "Latest draft"
                    : "Welcome to AJAM"}
                </label>
                <h1>
                  {lessons[0]?.title ||
                    (teacher ? "Start your studio" : "Your lesson space")}
                </h1>
                <div>
                  {lessons[0]
                    ? person(lessons[0].student_id)?.name +
                      " · " +
                      date(lessons[0].taught_on)
                    : teacher
                      ? "Add your first student to begin."
                      : "Shared lessons will appear here."}
                </div>
                {lessons[0] ? (
                  <button onClick={() => openLesson(lessons[0])}>
                    Open lesson <ArrowRight />
                  </button>
                ) : (
                  teacher && (
                    <button
                      onClick={() => s ? go("Students") : show("Add student")}
                    >
                      {s ? "Choose student" : "Add student"}
                    </button>
                  )
                )}
              </div>
            </section>
            <div className="stats">
              {(teacher
                ? [
                    [Users, activeStudents.length, "Students"],
                    [BookOpen, lessons.length, "Lessons"],
                    [
                      ListChecks,
                      tasks.filter((t) => !t.done).length,
                      "Open tasks",
                    ],
                  ]
                : [
                    [BookOpen, lessons.length, "Lessons"],
                    [ListChecks, tasks.length, "Tasks"],
                    [Check, tasks.filter((t) => t.done).length, "Done"],
                  ]
              ).map(([I, count, name]: any) => (
                <article key={name}>
                  <I />
                  <div>
                    {count}
                    <small>{name}</small>
                  </div>
                </article>
              ))}
            </div>
            <div className="columns">
              <div>
                {teacher ? (
                  <>
                    {section("Active students", "Students")}
                    {roster(activeStudents.slice(0, 4))}
                  </>
                ) : (
                  <>
                    <h2>Lesson history</h2>
                    <button
                      className="card row"
                      onClick={() => {
                        browse(null);
                        select("");
                        go("Lessons");
                      }}
                    >
                      <BookOpen />
                      <span>
                        My timeline
                        <small>Summaries, assignments and lesson record</small>
                      </span>
                      <ChevronRight />
                    </button>
                  </>
                )}
              </div>
              <div>
                {section("Recent lessons", "Lessons")}
                {history(lessons.slice(0, 4))}
              </div>
            </div>
          </>
        )}
        {page === "Students" && teacher && (
          <>
            <div className="between rosterHeading">
              <h1>{tab === "Ensembles" ? "Ensembles" : "Students"}</h1>
              <button className="primary" onClick={() => tab === "Ensembles" ? editGroup("new") : show("Add student")}>
                <Plus /> {tab === "Ensembles" ? "Add ensemble" : "Add student"}
              </button>
            </div>
            <div className="switch rosterTabs" role="group" aria-label="Studio roster">
              {(["Students","Ensembles","Archived"] as const).map((label,i) => (
                <button key={label} aria-pressed={label===tab} className={label===tab ? "active" : ""}
                  onClick={()=>{setTab(label);search("");}}>
                  {label}<span>{[activeStudents,groups,archivedStudents][i].length}</span>
                </button>
              ))}
            </div>
            {filter}
            {roster(rosterStudents.filter((x) => matches(x.name + " " + (x.ensemble ? [rosterLabel(x,people), x.canonicalName, x.display_name, "#" + x.ensemble.number].join(" ") : instrumentLabel(x)))))}
          </>
        )}
        {page === "Profile" && s && (
          <>
            <button onClick={() => go("Students")}>
              <ArrowLeft />
              {tab}
            </button>
            <div className="profileHeading">
              <b className="avatar" aria-hidden="true">{s.ensemble ? s.ensemble.number : s.name.split(/\s+/).map(part => part[0]).join("").slice(0,2)}</b>
              <h1>
                {s.name}
                <small>{s.ensemble ? rosterLabel(s, people) : instrumentLabel(s)}</small>
              </h1>
            {teacher && (
              <div className="archiveAction">
                {!s.ensemble && rename("profile",s.id,s.name)}
                {owner && !preview && s.ensemble && <EnsembleNumber id={s.id} current={s.ensemble.number}
                  people={people} disabled={busy || recording}
                  saved={changes => setData(prev => ({...prev, students: prev.students.map(x => {
                    const number = changes.get(x.id);
                    if (!number || !x.ensemble) return x;
                    return {...x, ensemble: {...x.ensemble, number},
                      name: "Ensemble " + number};
                  })}))} />}
                {s.archived && <strong>Archived</strong>}
                {s.ensemble ? <button disabled={busy || recording} onClick={() => editGroup(s)}><Users /> Edit members</button> :
                <button disabled={busy || recording} onClick={() => show("Edit instruments")}>
                  <Pencil /> Edit instruments
                </button>}
                <button disabled={busy || recording} onClick={() => run(() => changeArchive(s))}>
                  {s.archived ? <ArchiveRestore /> : <Archive />}
                  {s.archived ? "Restore " : "Archive "}{s.ensemble ? "ensemble" : "student"}
                </button>
              </div>
            )}
            </div>
            {owner && mode === "teacher" && (
              <button className="previewStudent" disabled={busy || recording}
                onClick={() => run(() => previewStudent(s))}>
                <Eye /> View as student
              </button>
            )}
            {teacher && !s.archived && (
              <button
                className="primary startLesson"
                disabled={busy || recording}
                onClick={() => {
                  setStartInput(s);
                  go("Record");
                }}
              >
                <Mic />
                Start lesson
              </button>
            )}
            {teacher && !s.ensemble &&
              (s.user_id ? (
                <small>Student account linked</small>
              ) : (
                <button onClick={() => show("Link student account")}>
                  Link student account <ChevronRight />
                </button>
              ))}
          </>
        )}
        {((page === "Profile" && s) || (page === "Lessons" && !teacher)) && (
          <>
            {!teacher && <h1>My lessons</h1>}
            <StudentHistory
              rename={rename}
              teacher={teacher}
              student={s?.name || ""}
              tasks={tasks}
              lessons={lessons.filter((x) => !teacher || x.student_id === sid)}
              selected={selected}
              select={select}
              folder={folder}
              browse={(name) => {
                if (teacher && name === "Continuing lesson record") {
                  select("");
                  recordSearch("");
                  go(name);
                  return;
                }
                browse(name);
                window.scrollTo(0, 0);
              }}
              open={openLesson}
            >
              {s && (
                <Assignments
                  key={s.id}
                  student={s}
                  lessons={lessons}
                  tasks={tasks}
                  originals={teacher}
                  open={openLesson}
                />
              )}
            </StudentHistory>
          </>
        )}
        {page === "Continuing lesson record" && teacher && s && (
          <Continuing
            student={s}
            lessons={lessons.filter((x) => x.student_id === s.id)}
            back={() => go("Profile")}
            open={openLesson}
            focusId={selected}
            query={recordQuery}
            search={recordSearch}
          />
        )}
        {page === "Lessons" && teacher && (
          <>
            <div className="between">
              <h1>Lessons</h1>
            </div>
            {filter}
            {history(lessonResults)}
          </>
        )}
        {page === "Lesson" && l && (
          <>
            <button onClick={() => go(origin)}>
              <ArrowLeft />
              {origin === "Profile" || (!teacher && origin === "Lessons")
                ? folder || "Timeline"
                : origin}
            </button>
            <div className="between">
              <h1 className="summaryTitle">
                {transcript
                  ? l.transcriptTitle || l.title
                  : s?.name +
                    " — Lesson Summary — " +
                    new Date(l.taught_on + "T12:00:00").toLocaleDateString(
                      "en-US",
                      { month: "long", day: "numeric", year: "numeric" },
                    )}
              </h1>
              {rename(transcript ? "transcript" : "summary",l.id,transcript ? l.transcriptTitle || l.title : l.title)}
            </div>
            <p>
              {transcript ? s?.name + " · " + fullDate(l) : l.title} ·{" "}
              {l.published ? "Shared" : "Private draft"}
            </p>
            {teacher && <div className="switch lessonTabs">
              <button
                className={!transcript ? "active" : ""}
                aria-pressed={!transcript}
                onClick={() => readTranscript(false)}
              >
                Summary
              </button>
              <button
                className={transcript ? "active" : ""}
                aria-pressed={transcript}
                onClick={() => readTranscript(true)}
              >
                Transcript
              </button>
            </div>}
            <div key={transcript ? "transcript" : "summary"} className="card pad lessonText">
              {transcript && (
                <LessonDocument
                  key={l.id}
                  lesson={l}
                  student={s?.name || ""}
                  transcript
                  tasks={assigned}
                />
              )}
              {transcript ? (
                <p>{l.transcript || "No transcript added yet."}</p>
              ) : (
                <Summary
                  sections={content.sections}
                  practice={[
                    ...assigned.map((t) => t.instruction),
                    ...content.extra,
                  ]}
                />
              )}
              {!transcript && (
                <LessonDocument
                  key={l.id}
                  lesson={l}
                  student={s?.name || ""}
                  transcript={false}
                  tasks={assigned}
                />
              )}
              {!transcript && (
                <details key={l.id} className="lessonPractice">
                  <summary>Assignments</summary>
                  {content.extra.length > 0 && (
                    <ul className="practiceList">
                      {content.extra.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  )}
                  {(assigned.length > 0 || !content.extra.length) &&
                    checklist(assigned)}
                </details>
              )}
            </div>
            {teacher && (
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  run(() => updateLesson({ published: !l.published }))
                }
              >
                {l.published ? "Return to draft" : "Share with student"}
              </button>
            )}
          </>
        )}
        {page === "Record" && teacher && (
          <>
            <h1>Recording</h1>
            <Record
              busy={setRecording}
              initial={startInput}
              rememberGroup={rememberGroup}
              students={people}
              back={profile}
              demo={false}
            />
          </>
        )}
      </main>
      </>}
      {teacher && editor && <dialog className="groupModal" ref={rosterDialog} onCancel={()=>editGroup(null)} aria-label="Ensemble members">
          <EnsembleEditor people={people} group={editor==="new" ? undefined : editor}
            saved={group=>{rememberGroup(group);profile(group);}} cancel={()=>editGroup(null)}/>
      </dialog>}
      {(guest || modal) && (
        <div className={guest ? "welcome" : "overlay"}>
          {guest && <div className="welcomeBrand">
            <img src="/ajam.png" alt="AJAM" width="116" height="116" />
            <h1>Alan Jones<br />Academy of Music</h1>
          </div>}
          {mode === "loading" ? <p role="status">Opening AJAM…</p> : <form
            role={guest ? undefined : "dialog"}
            aria-label={modal || "Sign in"}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(() => save(f));
            }}
          >
            <div className="between">
              <h2>{modal || "Sign in"}</h2>
              {!guest && <button
                type="button"
                disabled={busy}
                aria-label="Close"
                onClick={() => show("")}
              >
                <X />
              </button>}
            </div>
            {modal === "Check your email" ? (
              <p>
                Confirm your email using the link from Supabase, then return to
                AJAM and sign in with the password you just chose.
              </p>
            ) : !modal || modal === "Sign in" || modal === "Activate account" ? (
              <>
                <p>
                  {!modal || modal === "Sign in"
                    ? "Access your lessons and assignments."
                    : "Use your invited email and choose a password. Your lessons become available after email verification."}
                </p>
                <label>
                  Email
                  <input required type="email" name="email" autoComplete="username" />
                </label>
                <label>
                  Password
                  <input
                    required
                    type="password"
                    name="password"
                    minLength={modal === "Activate account" ? 12 : 1}
                    autoComplete={
                      modal === "Activate account"
                        ? "new-password"
                        : "current-password"
                    }
                  />
                  {modal === "Activate account" && (
                    <small>At least 12 characters</small>
                  )}
                </label>
              </>
            ) : modal === "Link student account" ? (
              <>
                <p>
                  Ask {s?.name} to activate an AJAM account and confirm their
                  email first. Saving here gives that account access to every
                  shared lesson for {s?.name}.
                </p>
                <label>
                  Verified student email
                  <input type="email" required name="email" />
                </label>
                <label>
                  Confirm student email
                  <input type="email" required name="confirm" />
                </label>
              </>
            ) : modal === "Add student" ? (
              <>
                <label>
                  Full name
                  <input required maxLength={100} name="name" />
                </label>
                <Instruments />
              </>
            ) : modal === "Edit instruments" && s ? (
              <>
                <p className="instrumentStudent">{s.name}</p>
                <Instruments student={s} />
              </>
            ) : null}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary">
              {busy
                ? "Please wait…"
                : modal === "Check your email"
                  ? "Return to sign in"
                  : modal === "Activate account"
                    ? "Send confirmation email"
                    : !modal || modal === "Sign in"
                      ? "Sign in"
                        : "Save"}
            </button>
            {(!modal || modal === "Sign in" || modal === "Activate account") && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  show(!modal || modal === "Sign in" ? "Activate account" : "Sign in")
                }
              >
                {!modal || modal === "Sign in"
                  ? "First time? Activate account"
                  : "Back to sign in"}
              </button>
            )}
          </form> }
        </div>
      )}
    </>
  );
}
