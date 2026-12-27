alter table public.students add column archived boolean not null default false;
grant update (archived) on public.students to authenticated;
create policy manage_own_student_archive on public.students for update to authenticated
using (teacher_id = (select auth.uid()))
with check (teacher_id = (select auth.uid()));
