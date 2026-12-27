-- Temporary transfer queue. Only the owning instructor can stage recordings.
insert into storage.buckets(id,name,public,file_size_limit)
values('lesson-audio','lesson-audio',false,4194304);
create table public.lesson_audio (
 id uuid primary key,
 teacher_id uuid not null default auth.uid() references public.teachers,
 student_id uuid not null references public.students,
 student_name text not null check(length(student_name) between 1 and 100),
 taught_on date not null,
 started_at timestamptz not null,
 filename text not null check(length(filename) between 1 and 170 and filename !~ '[/\\]' and filename ~ '\.(webm|m4a|ogg)$'),
 bytes bigint not null check(bytes > 0),
 content_hash text not null check(content_hash ~ '^[a-f0-9]{64}$'),
 status text not null default 'uploading' check(status in ('uploading','queued','transferring','delivered','filed','review')),
 links text[],
 expires_at timestamptz,
 dropbox_file_id text unique,
 transferred_at timestamptz,
 cleared_at timestamptz,
 unique(teacher_id,content_hash),
 check(status<>'queued' or (links is not null and cardinality(links)=ceil(bytes/4194304.0) and expires_at is not null))
);
create index lesson_audio_student on public.lesson_audio(student_id, started_at desc);
alter table public.lesson_audio enable row level security;
revoke all on public.lesson_audio from public,anon,authenticated;
grant select,insert(id,student_id,student_name,taught_on,started_at,filename,bytes,content_hash),update(links,expires_at,status,cleared_at) on public.lesson_audio to authenticated;
create policy recording_owner on public.lesson_audio for select to authenticated using(teacher_id=(select auth.uid()));
create policy record_own_student on public.lesson_audio for insert to authenticated with check(
 teacher_id=(select auth.uid()) and exists(select from public.students s where s.id=student_id and s.teacher_id=(select auth.uid()) and s.name=student_name));
create policy queue_audio on public.lesson_audio for update to authenticated
 using(teacher_id=(select auth.uid()) and status in ('uploading','queued'))
 with check(teacher_id=(select auth.uid()) and status='queued' and dropbox_file_id is null);
create policy clear_delivered on public.lesson_audio for update to authenticated
 using(teacher_id=(select auth.uid()) and transferred_at is not null and cleared_at is null)
 with check(teacher_id=(select auth.uid()) and transferred_at is not null and status in ('delivered','filed') and cleared_at is not null);
create policy read_own_audio on storage.objects for select to authenticated using(
 bucket_id='lesson-audio' and exists(select from public.lesson_audio a where a.teacher_id=(select auth.uid()) and a.id::text=split_part(name,'/',1)));
create policy stage_own_audio on storage.objects for insert to authenticated with check(
 bucket_id='lesson-audio' and name ~ '^[a-f0-9-]+/[0-9]{6}$' and exists(select from public.lesson_audio a where a.teacher_id=(select auth.uid()) and a.status='uploading' and a.id::text=split_part(name,'/',1)));
create policy release_own_audio on storage.objects for delete to authenticated using(
 bucket_id='lesson-audio' and exists(select from public.lesson_audio a where a.teacher_id=(select auth.uid()) and a.transferred_at is not null and a.id::text=split_part(name,'/',1)));
