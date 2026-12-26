create schema if not exists ajam_private;
revoke all on schema ajam_private from public,anon,authenticated;
create table ajam_private.imports (
 id uuid primary key, owner_email text not null, teacher_id uuid references public.teachers(id)
);
alter table ajam_private.imports enable row level security;

alter table public.students add column import_id uuid references ajam_private.imports(id),
 alter column teacher_id drop not null, add constraint assigned_or_pending check(teacher_id is not null or (import_id is not null and user_id is null));
create index students_import_idx on public.students(import_id);

create table public.archive_entries (
 id uuid primary key,
 import_id uuid not null references ajam_private.imports(id),
 student_id uuid references public.students(id),
 teacher_id uuid references public.teachers(id),
 path text not null, kind text not null, size bigint not null,
 object_name text, archive_offset bigint, packed_size bigint, codec int, crc text,
 unique(import_id,path)
);
create index archive_student_idx on public.archive_entries(student_id);
create index archive_teacher_idx on public.archive_entries(teacher_id);
create unique index archive_object_idx on public.archive_entries(object_name);
alter table public.archive_entries enable row level security;
revoke all on public.archive_entries from public,anon,authenticated;
grant select on public.archive_entries to authenticated;
create policy instructor_files on public.archive_entries for select to authenticated using(teacher_id=(select auth.uid()));
create policy read_own_lesson_files on storage.objects for select to authenticated using(
 bucket_id='lesson-archive' and exists(select from public.archive_entries where object_name=storage.objects.name and teacher_id=(select auth.uid()))
);

create function ajam_private.bind_import() returns trigger language plpgsql security definer set search_path='' as $$
declare pending uuid;
begin
 if new.email_confirmed_at is not null and new.email is not null then
  for pending in select id from ajam_private.imports where teacher_id is null and lower(owner_email)=lower(new.email) for update loop
   insert into public.teachers(id) values(new.id) on conflict do nothing;
   update ajam_private.imports set teacher_id=new.id where id=pending;
   update public.students set teacher_id=new.id where import_id=pending;
   update public.archive_entries set teacher_id=new.id where import_id=pending;
  end loop;
 end if;
 return new;
end $$;
revoke all on function ajam_private.bind_import() from public,anon,authenticated;
create trigger attach_verified_studio after insert or update of email_confirmed_at,email,last_sign_in_at on auth.users for each row execute function ajam_private.bind_import();
