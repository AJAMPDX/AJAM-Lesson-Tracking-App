import { createClient } from "@supabase/supabase-js";
export const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
export type Student = {
  ensemble?: { number: number; members: string[] };
  canonicalName?: string;
  display_name?: string | null;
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
  summary_label?: string | null;
  transcriptTitle?: string;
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
export const emptyStudio: Studio = { students: [], lessons: [], tasks: [] };
export async function loadStudio() {
  const [teacher, students, lessons, tasks] = await Promise.all([
    db.from("teachers").select("id"),
    db.from("students").select("id,name,display_name,instrument,additional_instruments,user_id,archived").order("name"),
    db
      .from("lessons")
      .select("id,student_id,title,summary_label,summary,taught_on,published,created_at")
      .order("taught_on", { ascending: false })
      .order("created_at", { ascending: false }),
    db.from("assignments").select("*").order("created_at"),
  ]);
  for (const r of [teacher, students, lessons, tasks])
    if (r.error) throw r.error;
  const visible: Lesson[] = (lessons.data || []).map(x => ({ ...x, title: x.summary_label || x.title, transcript: "" }));
  const groups = new Map<string, Student["ensemble"]>();
  if (teacher.data?.length) {
    const [notes, transcripts, titles, rosters] = await Promise.all([
      db.from("continuing_notes").select("lesson_id,heading,note"),
      db.rpc("instructor_transcripts"),
      db.rpc("ajam_transcript_titles"),
      db.rpc("studio_ensembles"),
    ]);
    if (rosters.error) throw rosters.error;
    for (const row of rosters.data) groups.set(row.profile, row);
    if (titles.error) throw titles.error;
    const labels = new Map<string,string>(titles.data.map((x: {lesson_id:string;label:string}) => [x.lesson_id,x.label]));
    const originals = new Map(lessons.data!.map(x => [x.id,x.title]));
    if (notes.error) throw notes.error;
    if (transcripts.error) throw transcripts.error;
    const index = new Map(notes.data.map((n) => [n.lesson_id, n]));
    const text = new Map<string, string>(transcripts.data.map(
      (row: {lesson_id: string; transcript: string}) => [row.lesson_id, row.transcript]
    ));
    for (const lesson of visible) {
      lesson.transcriptTitle = labels.get(lesson.id) || originals.get(lesson.id);
      lesson.brief = index.get(lesson.id);
      lesson.transcript = text.get(lesson.id) || "";
    }
  }
  return {
    teacher: !!teacher.data?.length,
    data: {
      students: students.data!.map(x => {
        const ensemble = groups.get(x.id);
        return { ...x, ensemble, canonicalName: x.name,
          name: ensemble ? "Ensemble " + ensemble.number : x.display_name || x.name };
      }).sort((a,b) => a.name.localeCompare(b.name)),
      lessons: visible,
      tasks: tasks.data!,
    } as Studio,
  };
}
