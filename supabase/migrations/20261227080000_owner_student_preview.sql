-- Provision the verified owner separately. No client can grant preview privileges.
create table ajam_private.preview_owners (
  id uuid primary key references public.teachers(id) on delete cascade
);
alter table ajam_private.preview_owners enable row level security;
revoke all on ajam_private.preview_owners from public, anon, authenticated;

create function public.can_preview_student() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from ajam_private.preview_owners o join auth.users u on u.id=o.id
    where o.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
  )
$$;
revoke all on function public.can_preview_student() from public, anon;
grant execute on function public.can_preview_student() to authenticated;

create function public.preview_student(profile uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb;
begin
  if not public.can_preview_student() then
    raise insufficient_privilege using message='Owner access required';
  end if;
  with student as (
    select id,name,instrument,additional_instruments from public.students
    where id=profile and teacher_id=auth.uid()
  ), shared as (
    select l.id,l.student_id,l.title,l.taught_on,l.summary,l.transcript,l.published,l.created_at
    from public.lessons l join student s on s.id=l.student_id where l.published
  )
  select jsonb_build_object(
    'students',jsonb_build_array(to_jsonb(s)),
    'lessons',coalesce((select jsonb_agg(to_jsonb(l)-'created_at' order by l.taught_on desc,l.created_at desc) from shared l),'[]'::jsonb),
    'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'lesson_id',a.lesson_id,'instruction',a.instruction,'done',a.done) order by a.created_at)
      from public.assignments a join shared l on l.id=a.lesson_id),'[]'::jsonb)
  ) into result from student s;
  if result is null then raise insufficient_privilege using message='Profile unavailable'; end if;
  return result;
end $$;
revoke all on function public.preview_student(uuid) from public, anon;
grant execute on function public.preview_student(uuid) to authenticated;
