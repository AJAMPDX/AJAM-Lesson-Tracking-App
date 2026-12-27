import { createClient } from "@supabase/supabase-js";
export const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
export type Student = {
  archived?: boolean;
  user_id?: string | null;
  id: string;
  name: string;
  instrument: string;
  additional_instruments?: string[];
};
export type Lesson = {
  brief?: { heading: string; note: string };
  id: string;
  student_id: string;
  title: string;
  summary: string;
  transcript: string;
  taught_on: string;
  published: boolean;
};
export type Task = {
  id: string;
  lesson_id: string;
  instruction: string;
  done: boolean;
};
export type Studio = { students: Student[]; lessons: Lesson[]; tasks: Task[] };
export const sample: Studio = {
  students: [
    { id: "1", name: "Maya Brooks", instrument: "Drums" },
    { id: "2", name: "Eli Carter", instrument: "Piano" },
    { id: "3", name: "Nora Lee", instrument: "Bass" },
    { id: "4", name: "Theo Miles", instrument: "Trumpet" },
  ],
  lessons: [
    {
      id: "a",
      student_id: "1",
      title: "Finding the pocket",
      summary:
        "Keep the ride cymbal relaxed and let the bass drum sit underneath it. We slowed the pattern down until the quarter notes felt even. Maya noticed where she rushed when she played the ride alone.",
      transcript:
        "Teacher — What happens if you play the ride by itself?\n\nMaya — I can hear where I rush.\n\nTeacher — Stay there for five minutes each day, then bring the hi-hat in on two and four.",
      taught_on: "2026-12-22",
      published: true,
    },
    {
      id: "b",
      student_id: "2",
      title: "Space between chords",
      summary:
        "Leave room for the soloist. Eli explored comping with two notes at a time. He left a pause after each chord to hear the next phrase.",
      transcript: "",
      taught_on: "2026-12-21",
      published: false,
    },
    {
      id: "c",
      student_id: "3",
      title: "A steady walking line",
      summary:
        "Nora connected the roots using smaller steps. She practiced walking through a blues at a steady tempo. She listened for an even pulse across the bar line.",
      transcript: "",
      taught_on: "2026-12-19",
      published: true,
    },
    {
      id: "d",
      student_id: "1",
      title: "Brushes and balance",
      summary:
        "Maya kept a continuous brush sweep underneath the accents. She heard the accents more clearly as the sweep settled. She kept the brush moving through each accent.",
      transcript:
        "Teacher — Keep the sweep going underneath.\n\nMaya — I can hear the accents more clearly now.",
      taught_on: "2026-12-15",
      published: true,
    },
    {
      id: "e",
      student_id: "1",
      title: "Hearing the form",
      summary:
        "Maya counted four-bar phrases and marked the start of each new chorus with a cymbal accent. She used the melody to check the start of each phrase. Counting in fours helped her hear the next chorus coming.",
      transcript:
        "Teacher — Can you hear where the next chorus starts?\n\nMaya — Yes, when I count in fours.",
      taught_on: "2026-12-08",
      published: true,
    },
    {
      id: "f",
      student_id: "1",
      title: "Keeping time",
      summary:
        "We started with a steady quarter note and practiced keeping the pulse going when the metronome dropped out. Maya heard herself speed up during the silence. She checked her timing when the click returned.",
      transcript:
        "Teacher — Let the click drop out for two bars.\n\nMaya — I speed up a little when it goes away.",
      taught_on: "2026-12-01",
      published: true,
    },
  ],
  tasks: [
    {
      id: "1",
      lesson_id: "a",
      instruction: "Play the ride alone for five minutes",
      done: true,
    },
    {
      id: "2",
      lesson_id: "a",
      instruction: "Add the hi-hat on beats two and four",
      done: false,
    },
    {
      id: "3",
      lesson_id: "c",
      instruction: "Walk through a blues at 90 BPM",
      done: false,
    },
    {
      id: "4",
      lesson_id: "d",
      instruction: "Record one minute of brush sweeps",
      done: true,
    },
  ],
};
export async function loadStudio() {
  const [teacher, students, lessons, tasks] = await Promise.all([
    db.from("teachers").select("id"),
    db.from("students").select("id,name,instrument,additional_instruments,user_id,archived").order("name"),
    db
      .from("lessons")
      .select("id,student_id,title,summary,taught_on,published,created_at")
      .order("taught_on", { ascending: false })
      .order("created_at", { ascending: false }),
    db.from("assignments").select("*").order("created_at"),
  ]);
  for (const r of [teacher, students, lessons, tasks])
    if (r.error) throw r.error;
  const visible: Lesson[] = (lessons.data || []).map(x => ({ ...x, transcript: "" }));
  if (teacher.data?.length) {
    const [notes, transcripts] = await Promise.all([
      db.from("continuing_notes").select("lesson_id,heading,note"),
      db.rpc("instructor_transcripts"),
    ]);
    if (notes.error) throw notes.error;
    if (transcripts.error) throw transcripts.error;
    const index = new Map(notes.data.map((n) => [n.lesson_id, n]));
    const text = new Map<string, string>(transcripts.data.map(
      (row: {lesson_id: string; transcript: string}) => [row.lesson_id, row.transcript]
    ));
    for (const lesson of visible) {
      lesson.brief = index.get(lesson.id);
      lesson.transcript = text.get(lesson.id) || "";
    }
  }
  return {
    teacher: !!teacher.data?.length,
    data: {
      students: students.data!,
      lessons: visible,
      tasks: tasks.data!,
    } as Studio,
  };
}
