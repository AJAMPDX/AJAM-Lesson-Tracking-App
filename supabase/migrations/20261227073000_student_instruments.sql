-- Keep the original instrument as the first entry for older clients.
alter table public.students add column additional_instruments text[] not null default '{}'
  check (coalesce(array_ndims(additional_instruments),1) = 1
    and array_position(additional_instruments,null) is null
    and length(array_to_string(additional_instruments, ',')) <= 2000);
-- Existing owner-only update policy limits changes to the student's instructor.
grant insert (additional_instruments), update (instrument, additional_instruments)
  on public.students to authenticated;
