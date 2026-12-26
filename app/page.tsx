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
  AudioLines,
  X,
  Music2,
} from "lucide-react";
import { db, sample, loadStudio, Studio, Lesson, Student, Task } from "./data";
import { Record } from "./Record";

const date = (s: string) =>
  new Date(s + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
const today = () => new Date().toLocaleDateString("sv-SE");
function Art() {
  return (
    <svg className="art" viewBox="0 0 350 240" aria-hidden>
      <circle cx="220" cy="129" r="119" fill="#386756" />
      {Array.from({ length: 13 }, (_, i) => (
        <circle
          key={i}
          cx="220"
          cy="129"
          r={40 + i * 9}
          fill="none"
          stroke="#85a694"
          opacity=".33"
        />
      ))}
      <circle cx="220" cy="129" r="44" fill="#e3b36c" />
      <circle cx="220" cy="129" r="8" fill="#193b33" />
      <g transform="translate(14 203) rotate(-25)">
        <rect width="450" height="160" y="-5" fill="#102e29" />
        {Array.from({ length: 17 }, (_, i) => (
          <rect
            key={i}
            x={i * 26}
            width="24"
            height="123"
            rx="3"
            fill="#fff2d7"
          />
        ))}
        {Array.from({ length: 16 }, (_, i) =>
          [2, 6].includes(i % 7) ? null : (
            <rect
              key={i}
              x={i * 26 + 17}
              width="15"
              height="72"
              rx="3"
              fill="#152f29"
            />
          ),
        )}
      </g>
      <path
        fill="#ffda97"
        d="M87 37q0 20 16 20-16 0-16 20 0-20-16-20 16 0 16-20M48 105q0 11 10 11-10 0-10 11 0-11-10-11 10 0 10-11"
      />
    </svg>
  );
}
export default function App() {
  const [data, setData] = useState<Studio>(sample),
    [mode, setMode] = useState("demo"),
    [page, setPage] = useState("Home");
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
  function openLesson(x: Lesson) {
    setLid(x.id);
    setSid(x.student_id);
    go("Lesson");
  }
  function profile(x: Student) {
    setSid(x.id);
    go("Profile");
  }
  async function save(f: FormData) {
    const val = (k: string) => String(f.get(k) || "").trim();
    if (modal === "Sign in") {
      const r = await db.auth.signInWithPassword({
        email: val("email"),
        password: String(f.get("password")),
      });
      if (r.error) throw r.error;
      await sync();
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
    ? ["Home", "Students", "Record", "Lessons", "Practice"]
    : ["Home", "Lessons", "Practice"];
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
  return (
    <>
      <header>
        <div className="wrap between">
          <strong>
            <AudioLines />
            AJAM
          </strong>
          <nav>
            {nav.map((n) => {
              const Icon = {
                Home: House,
                Students: Users,
                Record: Mic,
                Lessons: BookOpen,
                Practice: ListChecks,
              }[n]!;
              return (
                <button
                  key={n}
                  disabled={recording}
                  className={
                    n === page ||
                    (page === "Lesson" && n === "Lessons") ||
                    (page === "Profile" && n === "Students")
                      ? "active"
                      : ""
                  }
                  onClick={() => go(n)}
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
              <Art />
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
                    {section("Practice plan", "Practice")}
                    {checklist(tasks.filter((x) => !x.done))}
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
            <h2>Lesson history</h2>
            {history(lessons.filter((x) => x.student_id === sid))}
            <h2>Assignments</h2>
            {checklist(
              tasks.filter((t) =>
                lessons.some(
                  (x) => x.student_id === sid && x.id === t.lesson_id,
                ),
              ),
            )}
          </>
        )}
        {page === "Lessons" && (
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
            <button onClick={() => go("Lessons")}>
              <ArrowLeft />
              Lessons
            </button>
            <div className="between">
              <h1>{l.title}</h1>
              {teacher && (
                <button onClick={() => show("Edit lesson")}>Edit lesson</button>
              )}
            </div>
            <p>
              {s?.name} · {l.taught_on} ·{" "}
              {l.published ? "Shared" : "Private draft"}
            </p>
            <div className="card pad">
              <h2>Lesson summary</h2>
              <p>{l.summary || "No summary added."}</p>
              <details>
                <summary>Transcript</summary>
                <p>{l.transcript || "No transcript added."}</p>
              </details>
            </div>
            <div className="between">
              <h2>Assignments</h2>
              {teacher && (
                <button onClick={() => show("Add assignment")}>
                  <Plus />
                  Add assignment
                </button>
              )}
            </div>
            {checklist(tasks.filter((t) => t.lesson_id === lid))}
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
        {page === "Practice" && (
          <>
            <h1>Practice</h1>
            {lessons
              .filter((x) => tasks.some((t) => t.lesson_id === x.id))
              .map((x) => (
                <div key={x.id}>
                  <h2>
                    <button onClick={() => openLesson(x)}>
                      {teacher && person(x.student_id)?.name + " · "}
                      {x.title}
                      <ChevronRight />
                    </button>
                  </h2>
                  {checklist(tasks.filter((t) => t.lesson_id === x.id))}
                </div>
              ))}
            {!tasks.length && <p>No assignments yet.</p>}
          </>
        )}
        {page === "Record" && (
          <>
            <h1>Recording</h1>
            <Record busy={setRecording} />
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
            {modal === "Sign in" ? (
              <>
                <p>Use your AJAM studio account. Demo changes are temporary.</p>
                <label>
                  Email
                  <input required type="email" name="email" />
                </label>
                <label>
                  Password
                  <input required type="password" name="password" />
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
                : modal === "Sign in"
                  ? modal
                  : modal === "New lesson"
                    ? "Save draft"
                    : "Save"}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
