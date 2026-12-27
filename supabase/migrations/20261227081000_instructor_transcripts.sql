create function public.instructor_transcripts() returns table (lesson_id uuid, transcript text)
language sql stable security definer set search_path = '' as $$
  select l.id,l.transcript from public.lessons l
  join public.students s on s.id=l.student_id
  join public.teachers t on t.id=s.teacher_id
  where t.id=auth.uid() order by l.taught_on desc,l.created_at desc
$$;
revoke all on function public.instructor_transcripts() from public, anon;
grant execute on function public.instructor_transcripts() to authenticated;

create or replace function public.preview_student(profile uuid) returns jsonb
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
    select l.id,l.student_id,l.title,l.taught_on,l.summary,l.published,l.created_at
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
