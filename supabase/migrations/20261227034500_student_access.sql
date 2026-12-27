create function public.connect_ajam_student(profile uuid,verified_email text) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
 if not exists(select from public.students where id=profile and teacher_id=auth.uid() and user_id is null) then return false; end if;
 select id into strict uid from auth.users where lower(email)=lower(trim(verified_email)) and email_confirmed_at is not null and deleted_at is null and id<>auth.uid() and not exists(select from public.teachers where teachers.id=users.id);
 update public.students set user_id=uid where id=profile and teacher_id=auth.uid() and user_id is null;
 return found;
 exception when no_data_found or too_many_rows or unique_violation then return false;
end $$;
revoke all on function public.connect_ajam_student from public,anon;
grant execute on function public.connect_ajam_student to authenticated;
