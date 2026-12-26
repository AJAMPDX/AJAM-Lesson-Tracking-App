create table public.teachers (
 id uuid primary key references auth.users
);
create table public.students (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null default auth.uid() references public.teachers,
 user_id uuid references auth.users,
 name text not null check(length(trim(name)) between 1 and 100),
 instrument text not null check(length(trim(instrument)) between 1 and 60),
 unique(teacher_id,user_id)
);
create table public.lessons (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.students,
 title text not null, summary text not null default '', transcript text not null default '',
 taught_on date not null default current_date,
 published boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.assignments (
 id uuid primary key default gen_random_uuid(),
 lesson_id uuid not null references public.lessons,
 instruction text not null check(length(trim(instruction)) between 1 and 500),
 done boolean not null default false,
 created_at timestamptz not null default now()
);
create index on public.students(user_id);
create index on public.lessons(student_id);
create index on public.assignments(lesson_id);

alter table public.teachers enable row level security;
alter table public.students enable row level security;
alter table public.lessons enable row level security;
alter table public.assignments enable row level security;
revoke all on public.teachers, public.students, public.lessons, public.assignments from public, anon, authenticated;
grant select on public.teachers, public.students, public.lessons, public.assignments to authenticated;
grant insert(name,instrument) on public.students to authenticated;
grant insert(student_id,title,summary,transcript,taught_on), update(title,summary,transcript,published) on public.lessons to authenticated;
grant insert(lesson_id,instruction), update(done) on public.assignments to authenticated;

create policy teacher_self on public.teachers for select to authenticated using(id=(select auth.uid()));
create policy roster on public.students for select to authenticated using(teacher_id=(select auth.uid()) or user_id=(select auth.uid()));
create policy enroll on public.students for insert to authenticated with check(teacher_id=(select auth.uid()) and exists(select from public.teachers));
create policy teach on public.lessons for all to authenticated using(student_id in (select id from public.students where teacher_id=(select auth.uid())));
create policy read_shared on public.lessons for select to authenticated using(published and student_id in (select id from public.students where user_id=(select auth.uid())));
create policy read_tasks on public.assignments for select to authenticated using(lesson_id in (select id from public.lessons));
create policy complete_task on public.assignments for update to authenticated using(lesson_id in (select id from public.lessons));
create policy assign on public.assignments for insert to authenticated with check(lesson_id in (
 select l.id from public.lessons l join public.students s on s.id=l.student_id where s.teacher_id=(select auth.uid())
));
