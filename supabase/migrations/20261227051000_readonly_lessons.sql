-- Only the private import workflow writes lesson content.
revoke insert, update on public.lessons, public.continuing_notes, public.assignments from authenticated, anon, public;
revoke insert (student_id, title, summary, transcript, taught_on), update (title, summary, transcript) on public.lessons from authenticated;
revoke insert (lesson_id, instruction) on public.assignments from authenticated;
grant update (published) on public.lessons to authenticated;
grant update (done) on public.assignments to authenticated;
