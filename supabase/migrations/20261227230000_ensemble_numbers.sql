create or replace function public.renumber_ensemble(
  target uuid, previous_number integer, new_number integer, swap_with uuid default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  studio uuid := auth.uid();
  other_profile uuid;
  high_water integer;
begin
  if not public.can_preview_student() then raise exception 'Studio owner required'; end if;
  if new_number is null or new_number not between 1 and 999999 then
    raise exception 'Invalid ensemble number';
  end if;
  -- Serialize with automatic numbering, and refuse stale swap confirmations.
  select last_number into strict high_water from ajam_private.ensemble_counters
    where teacher_id=studio for update;
  if not exists(select from ajam_private.ensemble_rosters
    where teacher_id=studio and profile=target and number=previous_number) then
    raise exception 'Ensemble changed';
  end if;
  if new_number=previous_number then return true; end if;
  select profile into other_profile from ajam_private.ensemble_rosters
    where teacher_id=studio and number=new_number;
  if other_profile is distinct from swap_with then raise exception 'Ensemble changed'; end if;

  -- Park the other group above the counter within this transaction only.
  if other_profile is not null then
    update ajam_private.ensemble_rosters set number=high_water+1
      where profile=other_profile and teacher_id=studio;
  end if;
  update ajam_private.ensemble_rosters set number=new_number
    where profile=target and teacher_id=studio;
  update ajam_private.ensemble_rosters set number=previous_number
    where profile=other_profile and teacher_id=studio;
  update ajam_private.ensemble_counters set last_number=greatest(last_number,new_number)
    where teacher_id=studio;

  -- Preserve canonical recording names and custom display names.
  update public.students s set display_name='Ensemble '||v.new_num
    from (values (target,previous_number,new_number),(other_profile,new_number,previous_number))
      as v(profile,old_num,new_num)
    where s.teacher_id=studio and s.id=v.profile
      and coalesce(s.display_name,s.name)='Ensemble '||v.old_num;
  return true;
end;
$$;
revoke all on function public.renumber_ensemble(uuid,integer,integer,uuid) from public,anon;
grant execute on function public.renumber_ensemble(uuid,integer,integer,uuid) to authenticated;
