create table public.continuing_notes (
 lesson_id uuid primary key references public.lessons(id) on delete cascade,
 heading text not null check (length(trim(heading)) between 1 and 120),
 note text not null check (length(trim(note)) between 1 and 2400)
);
alter table public.continuing_notes enable row level security;
revoke all on public.continuing_notes from public,anon,authenticated;
grant select, insert, update on public.continuing_notes to authenticated;
create policy instructor_only on public.continuing_notes for all to authenticated
using (lesson_id in (select l.id from public.lessons l join public.students s on l.student_id=s.id where s.teacher_id=(select auth.uid())))
with check (lesson_id in (select l.id from public.lessons l join public.students s on l.student_id=s.id where s.teacher_id=(select auth.uid())));
