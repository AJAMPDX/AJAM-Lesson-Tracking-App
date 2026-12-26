import { createClient } from "@supabase/supabase-js";
export const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
export type Student = { id: string; name: string; instrument: string };
export type Lesson = {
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
        "Keep the ride cymbal relaxed and let the bass drum sit underneath it. We slowed the pattern down until the quarter notes felt even.",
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
        "Leave room for the soloist. Try comping with two notes at a time.",
      transcript: "",
      taught_on: "2026-12-21",
      published: false,
    },
    {
      id: "c",
      student_id: "3",
      title: "A steady walking line",
      summary: "We connected the roots using smaller steps.",
      transcript: "",
      taught_on: "2026-12-19",
      published: true,
    },
    {
      id: "d",
      student_id: "1",
      title: "Brushes and balance",
      summary: "Keep a continuous sweep under the accents.",
      transcript: "",
      taught_on: "2026-12-15",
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
    db.from("students").select("id,name,instrument").order("name"),
    db
      .from("lessons")
      .select("*")
      .order("taught_on", { ascending: false })
      .order("created_at", { ascending: false }),
    db.from("assignments").select("*").order("created_at"),
  ]);
  for (const r of [teacher, students, lessons, tasks])
    if (r.error) throw r.error;
  return {
    teacher: !!teacher.data?.length,
    data: {
      students: students.data!,
      lessons: lessons.data!,
      tasks: tasks.data!,
    } as Studio,
  };
}
