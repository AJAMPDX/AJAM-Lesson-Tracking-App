alter table public.students add column display_name text;
alter table public.lessons add column summary_label text, add column transcript_label text;
grant select(display_name) on public.students to authenticated;
grant select(summary_label) on public.lessons to authenticated;

create function public.ajam_transcript_titles()
returns table(lesson_id uuid, label text)
language sql stable security definer set search_path = ''
as $$
 select l.id,l.transcript_label from public.lessons l
 join public.students s on s.id=l.student_id
 where s.teacher_id=auth.uid() and l.transcript_label is not null
$$;

create function public.ajam_rename(kind text, target uuid, label text)
returns text language plpgsql security definer set search_path = ''
as $$
declare clean text := btrim(regexp_replace(label,'[[:space:]]+',' ','g'));
begin
 if not public.can_preview_student() then
   raise insufficient_privilege using message='Studio owner required';
 end if;
 if clean is null or char_length(clean) not between 1 and 180 or clean ~ '[[:cntrl:]]' then
   raise exception 'Enter a name between 1 and 180 characters';
 end if;
 if kind='profile' then
   update public.students set display_name=clean where id=target and teacher_id=auth.uid();
 elsif kind in ('summary','transcript') then
   update public.lessons l set
    summary_label=case when kind='summary' then clean else l.summary_label end,
    transcript_label=case when kind='transcript' then clean else l.transcript_label end
   from public.students s where l.id=target and s.id=l.student_id and s.teacher_id=auth.uid();
 else
   raise exception 'Unknown rename target';
 end if;
 if not found then raise exception 'Item unavailable'; end if;
 return clean;
end $$;
revoke all on function public.ajam_rename(text,uuid,text),public.ajam_transcript_titles() from public,anon;
grant execute on function public.ajam_rename(text,uuid,text),public.ajam_transcript_titles() to authenticated;
