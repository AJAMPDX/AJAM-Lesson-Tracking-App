"use client";
import { useEffect, useState } from "react";
import {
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
  LogIn,
  LogOut,
  X,
  Music2,
} from "lucide-react";
import { db, sample, loadStudio, Studio, Lesson, Student, Task } from "./data";
import { StudentHistory, FolderName, fullDate } from "./StudentHistory";
import { Continuing } from "./Continuing";
import { LessonDocument } from "./LessonDocument";
import { Summary } from "./Summary";
import { lessonContent } from "./summary";
import { Assignments } from "./Assignments";
import { Record, microphone } from "./Record";

const date = (s: string) =>
  new Date(s + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
const today = () => new Date().toLocaleDateString("sv-SE");
export default function App() {
  const [recordQuery, recordSearch] = useState("");
  const [folder, browse] = useState<FolderName | null>(null);
  const [selected, select] = useState("");
  const [transcript, readTranscript] = useState(false);
  const [origin, setOrigin] = useState("Lessons");
  const [data, setData] = useState<Studio>(sample),
    [mode, setMode] = useState("demo"),
    [page, setPage] = useState("Home");
  const [startInput, setStartInput] = useState<ReturnType<
    typeof microphone
  > | null>(null);
  const [sid, setSid] = useState("1"),
    [lid, setLid] = useState("a"),
    [modal, setModal] = useState(""),
    [q, search] = useState("");
  const [error, setError] = useState(""),
    [busy, lock] = useState(false),
    [recording, setRecording] = useState(false);
  const demo = mode.startsWith("demo"),
    teacher = mode === "demo" || mode === "teacher";
  const people =
    demo && !teacher
      ? data.students.filter((s) => s.id === sid)
      : data.students;
  const lessons = data.lessons.filter(
    (l) =>
      teacher || (l.published && people.some((s) => s.id === l.student_id)),
  );
  const tasks = data.tasks.filter((t) =>
    lessons.some((l) => l.id === t.lesson_id),
  );
  const person = (id: string) => people.find((s) => s.id === id)!;
  const s = person(sid) || people[0],
    l = lessons.find((x) => x.id === lid) || lessons[0];
  const go = (p: string) => {
    if (recording) return;
    if (p !== "Record") setStartInput(null);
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
    const { data, teacher } = await loadStudio();
    setData(data);
    setMode(teacher ? "teacher" : "student");
    setSid(data.students[0]?.id || "");
    go("Home");
  }
  useEffect(() => {
    void run(async () => {
      if ((await db.auth.getSession()).data.session) await sync();
    });
  }, []);
  function openLesson(x: Lesson, showText = false) {
    setOrigin(page === "Lesson" ? origin : page);
    readTranscript(showText);
    select(x.id);
    setLid(x.id);
    setSid(x.student_id);
    go("Lesson");
  }
  function profile(x: Student) {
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
    if (modal === "Sign in") {
      const r = await db.auth.signInWithPassword({
        email: val("email"),
        password: String(f.get("password")),
      });
      if (r.error) throw r.error;
      await sync();
      return;
    }
    if (modal === "Link student account" && teacher && !demo && s) {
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
      if (demo) return { ...row, id: crypto.randomUUID() };
      const r = await db.from(table).insert(row).select().single();
      if (r.error) throw r.error;
      return r.data;
    };
    if (modal === "Add student") {
      const student = await insert("students", {
        name: val("name"),
        instrument: val("instrument"),
      });
      setData({ ...data, students: [student, ...data.students] });
      profile(student);
    } else if (modal === "Add assignment") {
      const t = await insert("assignments", {
        lesson_id: l.id,
        instruction: val("instruction"),
      });
      setData({ ...data, tasks: [...data.tasks, { ...t, done: false }] });
      show("");
    } else {
      const fields = {
        title: val("title"),
        summary: val("summary"),
        transcript: val("transcript"),
      };
      if (modal === "Edit lesson") {
        await updateLesson(fields);
        show("");
        return;
      }
      const x = await insert("lessons", {
        ...fields,
        student_id: val("student"),
        taught_on: val("date"),
      });
      const lesson = { ...x, published: false };
      setData({
        ...data,
        lessons: [lesson, ...data.lessons].sort((a, b) =>
          b.taught_on.localeCompare(a.taught_on),
        ),
      });
      openLesson(lesson);
    }
  }
  async function updateLesson(fields: Partial<Lesson>) {
    if (!demo) {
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
    void run(async () => {
      if (!demo) {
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
            {x.name
              .split(/\s+/)
              .map((a) => a[0])
              .join("")
              .slice(0, 2)}
          </b>
          <span>
            {x.name}
            <small>{x.instrument}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!arr.length && <p>No students found.</p>}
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
          disabled={busy}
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
  const add = () =>
    teacher && (
      <button
        className="primary"
        onClick={() => show(s ? "New lesson" : "Add student")}
      >
        <Plus />
        {s ? "New lesson" : "Add student"}
      </button>
    );
  const filter = (
    <label className="search">
      <Search />
      <input
        placeholder={"Search " + page.toLowerCase()}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
  const matches = (value: string) =>
    value.toLowerCase().includes(q.toLowerCase());
  const edit = modal === "Edit lesson";
  const assigned = tasks.filter((t) => t.lesson_id === l?.id);
  const content = lessonContent(l?.summary || "", assigned);
  return (
    <>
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
          <nav>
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
                  className={
                    n === page ||
                    (page === "Lesson" && n === "Lessons") ||
                    ((page === "Profile" ||
                      page === "Continuing lesson record") &&
                      n === "Students")
                      ? "active"
                      : ""
                  }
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
          {demo && (
            <div className="switch">
              {["Teacher", "Student"].map((n, i) => (
                <button
                  key={n}
                  disabled={recording || !s}
                  className={teacher === !i ? "active" : ""}
                  onClick={() => {
                    setMode(i ? "demo-student" : "demo");
                    go("Home");
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          <button
            disabled={busy || recording}
            aria-label={demo ? "Sign in" : "Sign out"}
            onClick={() =>
              demo
                ? show("Sign in")
                : run(async () => {
                    await db.auth.signOut();
                    location.reload();
                  })
            }
          >
            {demo ? <LogIn /> : <LogOut />}
          </button>
        </div>
      </header>
      <main className="wrap">
        {demo && (
          <div className="notice">
            Demo · Sample data resets on refresh{" "}
            <button disabled={recording} onClick={() => show("Sign in")}>
              Sign in
            </button>
          </div>
        )}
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
              {add()}
            </div>
            <section>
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
                      onClick={() => show(s ? "New lesson" : "Add student")}
                    >
                      {s ? "New lesson" : "Add student"}
                    </button>
                  )
                )}
              </div>
            </section>
            <div className="stats">
              {(teacher
                ? [
                    [Users, people.length, "Students"],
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
                    {section("Students", "Students")}
                    {roster(people.slice(0, 4))}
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
                        <small>Transcripts, summaries and record</small>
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
            <div className="between">
              <h1>Students</h1>
              <button className="primary" onClick={() => show("Add student")}>
                <Plus />
                Add student
              </button>
            </div>
            {filter}
            {roster(people.filter((x) => matches(x.name + " " + x.instrument)))}
          </>
        )}
        {page === "Profile" && s && (
          <>
            <button onClick={() => go("Students")}>
              <ArrowLeft />
              Students
            </button>
            <div className="between">
              <h1>
                {s.name}
                <small>{s.instrument}</small>
              </h1>
              {add()}
            </div>
            {teacher && (
              <button
                className="primary startLesson"
                disabled={busy || recording}
                onClick={() => {
                  const input = microphone(s);
                  setStartInput(input);
                  go("Record");
                  setRecording(true);
                }}
              >
                <Mic />
                Start lesson
              </button>
            )}
            {teacher &&
              !demo &&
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
                  originals={teacher && !demo}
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
            demo={demo}
            back={() => go("Profile")}
            open={openLesson}
            focusId={selected}
            query={recordQuery}
            search={recordSearch}
            save={(x) =>
              setData((prev) => ({
                ...prev,
                lessons: prev.lessons.map((y) => (y.id === x.id ? x : y)),
              }))
            }
          />
        )}
        {page === "Lessons" && teacher && (
          <>
            <div className="between">
              <h1>Lessons</h1>
              {add()}
            </div>
            {filter}
            {history(
              lessons.filter((x) =>
                matches(
                  [
                    x.title,
                    x.summary,
                    x.transcript,
                    person(x.student_id)?.name,
                  ].join(" "),
                ),
              ),
            )}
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
                  ? l.title
                  : s?.name +
                    " — Lesson Summary — " +
                    new Date(l.taught_on + "T12:00:00").toLocaleDateString(
                      "en-US",
                      { month: "long", day: "numeric", year: "numeric" },
                    )}
              </h1>
              {teacher && (
                <button onClick={() => show("Edit lesson")}>Edit lesson</button>
              )}
            </div>
            <p>
              {transcript ? s?.name + " · " + fullDate(l) : l.title} ·{" "}
              {l.published ? "Shared" : "Private draft"}
            </p>
            <div className="switch lessonTabs">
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
            </div>
            <div className="card pad lessonText">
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
                  {teacher && (
                    <button onClick={() => show("Add assignment")}>
                      <Plus />
                      Add assignment
                    </button>
                  )}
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
              students={people}
              back={profile}
              demo={demo}
            />
          </>
        )}
      </main>
      {modal && (
        <div className="overlay">
          <form
            role="dialog"
            aria-label={modal}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(() => save(f));
            }}
          >
            <div className="between">
              <h2>{modal}</h2>
              <button
                type="button"
                disabled={busy}
                aria-label="Close"
                onClick={() => show("")}
              >
                <X />
              </button>
            </div>
            {modal === "Check your email" ? (
              <p>
                Confirm your email using the link from Supabase, then return to
                AJAM and sign in with the password you just chose.
              </p>
            ) : modal === "Sign in" || modal === "Activate account" ? (
              <>
                <p>
                  {modal === "Sign in"
                    ? "Sign in to open your private studio."
                    : "Use your invited email and choose a password. Your lessons become available after email verification."}
                </p>
                <label>
                  Email
                  <input required type="email" name="email" />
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
                <label>
                  Instrument
                  <input required maxLength={60} name="instrument" />
                </label>
              </>
            ) : modal === "Add assignment" ? (
              <label>
                Practice instructions
                <textarea required maxLength={500} name="instruction" />
              </label>
            ) : (
              <>
                {!edit && (
                  <>
                    <label>
                      Student
                      <select name="student" defaultValue={sid}>
                        {people.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Date
                      <input
                        type="date"
                        name="date"
                        required
                        defaultValue={today()}
                      />
                    </label>
                  </>
                )}
                <label>
                  Lesson title
                  <input
                    name="title"
                    required
                    defaultValue={edit ? l.title : ""}
                  />
                </label>
                <label>
                  Summary
                  <textarea
                    name="summary"
                    placeholder={
                      "## Lesson overview\nShort paragraph…\n\n## Topic\n- Key point\n\n## Assignments\n- Practice task"
                    }
                    defaultValue={edit ? l.summary : ""}
                  />
                </label>
                <label>
                  Transcript
                  <textarea
                    name="transcript"
                    defaultValue={edit ? l.transcript : ""}
                  />
                </label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary">
              {busy
                ? "Please wait…"
                : modal === "Check your email"
                  ? "Return to sign in"
                  : modal === "Activate account"
                    ? "Send confirmation email"
                    : modal === "Sign in"
                      ? modal
                      : modal === "New lesson"
                        ? "Save draft"
                        : "Save"}
            </button>
            {(modal === "Sign in" || modal === "Activate account") && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  show(modal === "Sign in" ? "Activate account" : "Sign in")
                }
              >
                {modal === "Sign in"
                  ? "First time? Activate account"
                  : "Back to sign in"}
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}
