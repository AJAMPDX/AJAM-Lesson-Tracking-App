revoke select on public.lessons from public, anon, authenticated;
revoke select (transcript) on public.lessons from public, anon, authenticated;
grant select (id,student_id,title,summary,taught_on,published,created_at) on public.lessons to authenticated;