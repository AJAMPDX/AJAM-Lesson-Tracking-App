-- A stable sequence per studio. Existing canonical names still match old recordings.
create table ajam_private.ensemble_rosters (
 profile uuid primary key references public.students on delete cascade,
 teacher_id uuid not null references public.teachers on delete cascade,
 number integer not null check(number>0),
 members text[] not null default '{}',
 unique(teacher_id,number)
);
create table ajam_private.ensemble_counters (
 teacher_id uuid primary key references public.teachers on delete cascade,
 last_number integer not null
);
revoke all on ajam_private.ensemble_rosters,ajam_private.ensemble_counters from public,anon,authenticated;
with old as (
 select s.*, row_number() over(partition by teacher_id order by
 (select min(taught_on) from public.lessons where student_id=s.id),s.name,s.id) as num
 from public.students s where s.teacher_id is not null and lower(trim(s.instrument))='ensemble'
)
insert into ajam_private.ensemble_rosters(profile,teacher_id,number,members)
select o.id,o.teacher_id,o.num,array(
 select coalesce((select min(p.id::text) from public.students p
 where p.teacher_id=o.teacher_id and p.name=part and lower(trim(p.instrument))<>'ensemble'
 having count(*)=1),'legacy:'||part)
 from regexp_split_to_table(regexp_replace(o.name,'^Ensemble[ —-]+','','i'),' *, *') part
 where o.name like '%,%' and part<>''
) from old o;
insert into ajam_private.ensemble_counters select teacher_id,max(number) from ajam_private.ensemble_rosters group by teacher_id;

alter table public.lesson_audio add column ensemble_attendees text[];
grant insert(ensemble_attendees),select(ensemble_attendees) on public.lesson_audio to authenticated;

create function public.studio_ensembles() returns table(profile uuid,number int,members text[])
language sql stable security definer set search_path='' as $$
 select e.profile,e.number,e.members from ajam_private.ensemble_rosters e
 where e.teacher_id=auth.uid() order by e.number
$$;

create function public.save_studio_ensemble(target uuid, roster text[], creating boolean)
returns table(profile uuid,number int,members text[])
language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid(); old_members text[]; seq int;
begin
 if not exists(select from public.teachers where id=owner_id) or creating is null or target is null then
  raise exception 'Instructor required';
 end if;
 select e.members,e.number into old_members,seq from ajam_private.ensemble_rosters e
 where e.profile=target and e.teacher_id=owner_id for update;
 if creating and found then
  if old_members is distinct from roster then raise exception 'Profile already exists'; end if;
  return query select target,seq,old_members;
  return;
 end if;
 if not creating and seq is null then raise exception 'Ensemble unavailable'; end if;
 if roster is null or cardinality(roster)<2 or cardinality(roster)<>(select count(distinct m) from unnest(roster) m)
 or exists(select from unnest(roster) m where not exists(
   select from public.students s where s.teacher_id=owner_id and s.id::text=m
    and lower(trim(s.instrument))<>'ensemble' and (not s.archived or m=any(old_members))
    and not exists(select from ajam_private.ensemble_rosters e where e.profile=s.id)
 ) and not coalesce(m like 'legacy:%' and m=any(old_members),false))
 then raise exception 'Choose at least two distinct students from your studio'; end if;
 if creating then
  insert into ajam_private.ensemble_counters as c(teacher_id,last_number) values(owner_id,1)
   on conflict (teacher_id) do update set last_number=c.last_number+1 returning last_number into seq;
  insert into public.students(id,teacher_id,name,instrument) values(target,owner_id,'Ensemble '||seq,'Ensemble');
  insert into ajam_private.ensemble_rosters values(target,owner_id,seq,roster);
 else
  update ajam_private.ensemble_rosters e set members=roster where e.profile=target and e.teacher_id=owner_id;
 end if;
 return query select target,seq,roster;
end $$;
revoke all on function public.studio_ensembles(),public.save_studio_ensemble(uuid,text[],boolean) from public,anon;
grant execute on function public.studio_ensembles(),public.save_studio_ensemble(uuid,text[],boolean) to authenticated;
