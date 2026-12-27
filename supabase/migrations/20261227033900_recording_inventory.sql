create table ajam_private.recordings (
 file_id text primary key,
 file_name text not null,
 bytes bigint not null check(bytes>0),
 dropbox_hash text not null unique check(dropbox_hash ~ '^[0-9a-f]{64}$'),
 audio_hash text unique check(audio_hash ~ '^[0-9a-f]{64}$'),
 student_id uuid references public.students,
 lesson_date date not null,
 status text not null check(status in ('baseline','review','duplicate','existing','queued','submitting','submitted','transcribed','filed')),
 job_id text unique,
 lesson_id uuid references public.lessons,
 note text,
 created_at timestamptz not null default now()
);
alter table ajam_private.recordings enable row level security;
revoke all on ajam_private.recordings from public,anon,authenticated;
create unique index single_recording_per_lesson on ajam_private.recordings(student_id,lesson_date) where status in ('queued','submitting','submitted','transcribed','filed','existing');

alter table ajam_private.recordings add column part smallint not null default 1 check(part>0);
drop index ajam_private.single_recording_per_lesson;
create unique index recording_per_part on ajam_private.recordings(student_id,lesson_date,part) where status not in ('duplicate','review','baseline');
