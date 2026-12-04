-- =============================================================================
-- CodeCourt — database setup in ONE file (backend)
--
-- Oʻzbekcha:
--   1. Supabase → loyihangiz → SQL Editor → New query.
--   2. Shu faylning BUTUN matnini joylang va Run ni bosing.
--   3. Faqat YANGI, boʻsh loyiha uchun. Hammasi bitta tranzaksiyada bajariladi:
--      biror xato boʻlsa, hech narsa oʻzgarmaydi.
--   4. Keyin docs/BACKEND.md dagi qolgan qadamlarni bajaring
--      (kalitlar, birinchi oʻqituvchi, tekshiruv).
--
-- English:
--   Paste the whole file into Supabase → SQL Editor and press Run. For a new,
--   empty project only. Everything runs in one transaction: on any error
--   nothing is changed. Then follow docs/BACKEND.md.
--
-- Generated from supabase/migrations by `npm run db:bundle`. Do not edit by hand.
-- Contents (6 migrations):
--   1. 20261018000001_schema.sql
--   2. 20261018000002_rls.sql
--   3. 20261018000003_storage.sql
--   4. 20261018000004_reference_data.sql
--   5. 20261203000005_mini_tests_integrity_google.sql
--   6. 20261204000006_links_debates.sql
-- =============================================================================

begin;

-- ----- 1/6: 20261018000001_schema.sql -----

-- CodeCourt — core schema
-- Mirrors src/lib/types.ts and src/lib/db/schema-meta.ts (keep them in sync; tests/db verifies this).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create sequence if not exists public.assignment_code_seq;
create sequence if not exists public.submission_code_seq;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user). Role is NEVER taken from client metadata.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 200),
  role text not null default 'student' check (role in ('admin', 'lecturer', 'student')),
  locale text not null default 'uz' check (locale in ('uz', 'en')),
  email text check (email is null or char_length(email) <= 254),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email, 'student')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Groups, students, memberships
-- ---------------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 60),
  academic_year text not null check (academic_year ~ '^\d{4}-\d{4}$'),
  description text check (char_length(description) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  student_code text not null unique check (student_code ~ '^[A-Za-z0-9][A-Za-z0-9-]{2,31}$'),
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text check (email is null or char_length(email) <= 254),
  academic_year text not null check (academic_year ~ '^\d{4}-\d{4}$'),
  enrollment_status text not null default 'active' check (enrollment_status in ('active', 'on_leave', 'graduated', 'withdrawn')),
  notes text check (char_length(notes) <= 1000),
  profile_id uuid unique references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index students_full_name_idx on public.students (full_name);
create index students_academic_year_idx on public.students (academic_year);

create table public.group_memberships (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (group_id, student_id)
);
create index group_memberships_student_idx on public.group_memberships (student_id);

-- ---------------------------------------------------------------------------
-- Subjects
-- ---------------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Za-z0-9][A-Za-z0-9-]{2,31}$'),
  name_uz text not null check (char_length(name_uz) between 1 and 160),
  name_en text not null check (char_length(name_en) between 1 and 160),
  description_uz text check (char_length(description_uz) <= 2000),
  description_en text check (char_length(description_en) <= 2000),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subject_groups (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (subject_id, group_id)
);
create index subject_groups_group_idx on public.subject_groups (group_id);

-- ---------------------------------------------------------------------------
-- Assignments and rubrics
-- ---------------------------------------------------------------------------
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('ASG-' || lpad(nextval('public.assignment_code_seq')::text, 4, '0')),
  title text not null check (char_length(title) between 1 and 200),
  subject_id uuid not null references public.subjects (id) on delete restrict,
  description text check (char_length(description) <= 5000),
  instructions text check (char_length(instructions) <= 20000),
  language text not null default 'uz' check (language in ('uz', 'en')),
  assignment_type text not null check (assignment_type in ('essay', 'case_study', 'presentation', 'research_paper', 'legal_analysis', 'language_exercise', 'other')),
  issue_date timestamptz,
  deadline timestamptz,
  max_score numeric(7, 2) not null default 100 check (max_score > 0 and max_score <= 1000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (deadline is null or issue_date is null or deadline > issue_date),
  check (status <> 'published' or deadline is not null)
);
create index assignments_subject_idx on public.assignments (subject_id);
create index assignments_status_deadline_idx on public.assignments (status, deadline);

create table public.assignment_groups (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (assignment_id, group_id)
);
create index assignment_groups_group_idx on public.assignment_groups (group_id);

create table public.rubric_criteria (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 500),
  max_points numeric(7, 2) not null check (max_points > 0 and max_points <= 1000),
  weight numeric(7, 2) not null check (weight > 0 and weight <= 1000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rubric_criteria_assignment_idx on public.rubric_criteria (assignment_id, position);

-- ---------------------------------------------------------------------------
-- Submissions (one per student × assignment; files are versioned)
-- ---------------------------------------------------------------------------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('SUB-' || lpad(nextval('public.submission_code_seq')::text, 6, '0')),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  current_version integer not null default 1 check (current_version >= 1),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'revision_required', 'resubmitted', 'graded', 'completed')),
  student_comment text check (char_length(student_comment) <= 2000),
  submitted_at timestamptz not null default now(),
  is_late boolean not null default false,
  revision_deadline timestamptz,
  follow_up_note text check (char_length(follow_up_note) <= 1000),
  follow_up_due timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index submissions_student_idx on public.submissions (student_id);
create index submissions_status_idx on public.submissions (status);

create table public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  version integer not null check (version >= 1),
  storage_key text not null unique check (storage_key ~ '^(submissions|materials)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|docx|pptx|txt)$'),
  original_name text not null check (char_length(original_name) between 1 and 180),
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain')),
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index submission_files_submission_idx on public.submission_files (submission_id, version);
create index submission_files_name_idx on public.submission_files (lower(original_name));

-- ---------------------------------------------------------------------------
-- AI suggestions (raw provider output kept separate from approved evaluations)
-- ---------------------------------------------------------------------------
create table public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  version integer not null check (version >= 1),
  provider text not null check (provider in ('anthropic', 'gemini')),
  model text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'edited', 'rejected')),
  raw_response jsonb,
  parsed jsonb,
  error text,
  requested_by uuid references public.profiles (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index ai_suggestions_submission_idx on public.ai_suggestions (submission_id, created_at desc);
create index ai_suggestions_requester_idx on public.ai_suggestions (requested_by, created_at);

-- ---------------------------------------------------------------------------
-- Reviews, rubric scores, feedback, grade history
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  version integer not null check (version >= 1),
  reviewer_id uuid references public.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  provisional_score numeric(7, 2) check (provisional_score is null or provisional_score >= 0),
  final_score numeric(7, 2) check (final_score is null or final_score >= 0),
  revision_requested boolean not null default false,
  revision_deadline timestamptz,
  ai_suggestion_id uuid references public.ai_suggestions (id) on delete set null,
  reviewed_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (submission_id, version),
  check (status <> 'approved' or (final_score is not null and approved_at is not null))
);

create table public.rubric_scores (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  criterion_id uuid not null references public.rubric_criteria (id) on delete cascade,
  score numeric(7, 2) not null check (score >= 0),
  comment text check (char_length(comment) <= 2000),
  created_at timestamptz not null default now(),
  unique (review_id, criterion_id)
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null unique references public.reviews (id) on delete cascade,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  strengths text check (char_length(strengths) <= 5000),
  improvements text check (char_length(improvements) <= 5000),
  student_feedback text check (char_length(student_feedback) <= 8000),
  released boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feedback_submission_idx on public.feedback (submission_id);

create table public.grade_history (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  review_id uuid references public.reviews (id) on delete set null,
  kind text not null check (kind in ('provisional', 'final')),
  old_score numeric(7, 2),
  new_score numeric(7, 2),
  reason text check (char_length(reason) <= 1000),
  changed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index grade_history_submission_idx on public.grade_history (submission_id, created_at);

-- ---------------------------------------------------------------------------
-- Teaching materials
-- ---------------------------------------------------------------------------
create table public.teaching_materials (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  assignment_id uuid references public.assignments (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 2000),
  storage_key text unique check (storage_key is null or storage_key ~ '^materials/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|docx|pptx|txt)$'),
  original_name text,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes > 0),
  external_url text check (external_url is null or external_url ~* '^https://[^\s]+$'),
  visible_to_students boolean not null default false,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (storage_key is not null or external_url is not null)
);
create index teaching_materials_subject_idx on public.teaching_materials (subject_id);
create index teaching_materials_assignment_idx on public.teaching_materials (assignment_id);

-- ---------------------------------------------------------------------------
-- Audit log (append-only)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) <= 100),
  entity text not null check (char_length(entity) <= 100),
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','students','groups','subjects','assignments','rubric_criteria','submissions','reviews','feedback','teaching_materials']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Integrity triggers (defence in depth: the application validates the same rules)
-- ---------------------------------------------------------------------------

-- A rubric score may not exceed its criterion's maximum.
create or replace function public.check_rubric_score() returns trigger
language plpgsql as $$
declare maxp numeric;
begin
  select max_points into maxp from public.rubric_criteria where id = new.criterion_id;
  if new.score > maxp then
    raise exception 'score % exceeds criterion maximum %', new.score, maxp using errcode = '23514';
  end if;
  return new;
end $$;
create trigger rubric_scores_range before insert or update on public.rubric_scores
  for each row execute function public.check_rubric_score();

-- Provisional/final scores may not exceed the assignment maximum.
create or replace function public.check_review_score() returns trigger
language plpgsql as $$
declare maxs numeric;
begin
  select a.max_score into maxs from public.submissions s join public.assignments a on a.id = s.assignment_id where s.id = new.submission_id;
  if coalesce(new.final_score, 0) > maxs or coalesce(new.provisional_score, 0) > maxs then
    raise exception 'score exceeds assignment maximum %', maxs using errcode = '23514';
  end if;
  return new;
end $$;
create trigger reviews_score_range before insert or update on public.reviews
  for each row execute function public.check_review_score();

-- Keep code sequences ahead of explicitly supplied codes (imports, seed scripts),
-- so later sequence defaults can never collide.
create or replace function public.sync_code_sequence() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n bigint := nullif(substring(new.code from '(\d+)$'), '')::bigint;
  seq regclass := tg_argv[0]::regclass;
begin
  if n is not null then
    perform setval(seq, greatest(n, coalesce(pg_sequence_last_value(seq), 1)), true);
  end if;
  return new;
end $$;
create trigger assignments_sync_code after insert on public.assignments
  for each row execute function public.sync_code_sequence('public.assignment_code_seq');
create trigger submissions_sync_code after insert on public.submissions
  for each row execute function public.sync_code_sequence('public.submission_code_seq');

-- Grade history and audit logs are append-only, even for privileged roles using the API.
create or replace function public.prevent_mutation() returns trigger
language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end $$;
create trigger grade_history_append_only before update on public.grade_history
  for each row execute function public.prevent_mutation();
create trigger audit_logs_append_only before update on public.audit_logs
  for each row execute function public.prevent_mutation();

-- ----- 2/6: 20261018000002_rls.sql -----

-- CodeCourt — row-level security
-- Roles: admin / lecturer ("staff") and student. Students can only reach their
-- own records, published assignments for their groups, released feedback and
-- visible materials. Students can never read other students' work or grades.

-- ---------------------------------------------------------------------------
-- Role helper functions (SECURITY DEFINER so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin', 'lecturer') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_grader() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin', 'lecturer') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.current_student_id() returns uuid
language sql stable security definer set search_path = public as $$
  select s.id from public.students s
  join public.profiles p on p.id = s.profile_id
  where s.profile_id = auth.uid() and p.role = 'student'
$$;

create or replace function public.student_group_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select group_id from public.group_memberships where student_id = public.current_student_id()
$$;

create or replace function public.student_can_see_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.assignments a
    join public.assignment_groups ag on ag.assignment_id = a.id
    where a.id = aid and a.status = 'published'
      and ag.group_id in (select public.student_group_ids())
  )
$$;

create or replace function public.owns_submission(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.submissions where id = sid and student_id = public.current_student_id())
$$;

create or replace function public.feedback_released_for_review(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.feedback where review_id = rid and released)
$$;

revoke all on function public.app_role, public.is_staff, public.is_grader, public.current_student_id, public.student_group_ids,
  public.student_can_see_assignment(uuid), public.owns_submission(uuid), public.feedback_released_for_review(uuid) from public;
grant execute on function public.app_role, public.is_staff, public.is_grader, public.current_student_id, public.student_group_ids,
  public.student_can_see_assignment(uuid), public.owns_submission(uuid), public.feedback_released_for_review(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere; anonymous users get nothing.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','students','groups','group_memberships','subjects','subject_groups','assignments',
    'assignment_groups','rubric_criteria','submissions','submission_files','reviews','rubric_scores','feedback',
    'grade_history','teaching_materials','audit_logs','ai_suggestions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage on sequence public.assignment_code_seq, public.submission_code_seq to authenticated;

-- Grade history and audit logs: no UPDATE/DELETE grants at all (append-only).
revoke update, delete on public.grade_history, public.audit_logs from authenticated;

-- ---------------------------------------------------------------------------
-- Staff: full access to academic records
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['students','groups','group_memberships','subjects','subject_groups','assignments','assignment_groups',
    'rubric_criteria','submissions','submission_files','reviews','rubric_scores','feedback','teaching_materials','ai_suggestions']
  loop
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

create policy staff_select on public.grade_history for select to authenticated using (public.is_staff());
create policy staff_insert on public.grade_history for insert to authenticated with check (public.is_grader() and changed_by = auth.uid());
create policy staff_select on public.audit_logs for select to authenticated using (public.is_staff());
create policy self_insert on public.audit_logs for insert to authenticated with check (actor_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create policy self_or_staff_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_staff());
create policy self_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy admin_all on public.profiles for all to authenticated using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

-- Only an admin may change anyone's role (prevents self-promotion via the API).
create or replace function public.protect_profile_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and coalesce(public.app_role(), '') <> 'admin' and auth.uid() is not null then
    raise exception 'only an administrator can change roles' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles for each row execute function public.protect_profile_role();

-- ---------------------------------------------------------------------------
-- Student read access (own records only)
-- ---------------------------------------------------------------------------
create policy student_own on public.students for select to authenticated using (profile_id = auth.uid());
create policy student_own on public.group_memberships for select to authenticated using (student_id = public.current_student_id());
create policy student_own_groups on public.groups for select to authenticated using (id in (select public.student_group_ids()));

-- Subjects are non-confidential reference data.
create policy authenticated_read on public.subjects for select to authenticated using (true);
create policy authenticated_read on public.subject_groups for select to authenticated using (true);

create policy student_visible on public.assignments for select to authenticated using (public.student_can_see_assignment(id));
create policy student_visible on public.assignment_groups for select to authenticated using (group_id in (select public.student_group_ids()));
create policy student_visible on public.rubric_criteria for select to authenticated using (public.student_can_see_assignment(assignment_id));

create policy student_visible on public.teaching_materials for select to authenticated using (
  visible_to_students and (
    (assignment_id is not null and public.student_can_see_assignment(assignment_id))
    or subject_id in (select sg.subject_id from public.subject_groups sg where sg.group_id in (select public.student_group_ids()))
  )
);

-- ---------------------------------------------------------------------------
-- Submissions: students see and submit only their own work
-- ---------------------------------------------------------------------------
create policy student_own_select on public.submissions for select to authenticated using (student_id = public.current_student_id());
create policy student_own_insert on public.submissions for insert to authenticated with check (
  student_id = public.current_student_id() and public.student_can_see_assignment(assignment_id)
  and status = 'submitted' and current_version = 1
  and revision_deadline is null and follow_up_note is null and follow_up_due is null
);
create policy student_own_update on public.submissions for update to authenticated
  using (student_id = public.current_student_id() and status in ('submitted', 'revision_required'))
  with check (student_id = public.current_student_id() and status in ('submitted', 'resubmitted'));

-- Students may only change the resubmission fields of their own submission.
create or replace function public.guard_student_submission_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_staff() or auth.uid() is null then
    return new;
  end if;
  if new.assignment_id <> old.assignment_id or new.student_id <> old.student_id or new.code <> old.code
     or new.revision_deadline is distinct from old.revision_deadline
     or new.follow_up_note is distinct from old.follow_up_note or new.follow_up_due is distinct from old.follow_up_due
     or new.current_version <> old.current_version + 1 then
    raise exception 'students may only upload a new version' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger submissions_student_guard before update on public.submissions for each row execute function public.guard_student_submission_update();

create policy student_own_select on public.submission_files for select to authenticated using (public.owns_submission(submission_id));
create policy student_own_insert on public.submission_files for insert to authenticated with check (
  public.owns_submission(submission_id) and uploaded_by = auth.uid()
  and storage_key like 'submissions/' || submission_id::text || '/%'
);

-- Released feedback and reviews only (never drafts, AI suggestions, rubric internals or grade history).
create policy student_released on public.feedback for select to authenticated using (released and public.owns_submission(submission_id));
create policy student_released on public.reviews for select to authenticated using (public.owns_submission(submission_id) and public.feedback_released_for_review(id));

-- AI suggestions, rubric_scores and grade_history have no student policies: staff-only by construction.

-- ----- 3/6: 20261018000003_storage.sql -----

-- CodeCourt — private file storage
-- Bucket is PRIVATE: no public URLs. Access only through these policies and
-- short-lived signed URLs created by the server after authorization.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academic-files',
  'academic-files',
  false,
  52428800, -- 50 MB hard ceiling; the app enforces MAX_UPLOAD_MB (default 20)
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain'
  ]
)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Owner of a submission folder, bypassing RLS (NULL when the submission does not exist yet).
create or replace function public.storage_submission_owner(object_name text) returns uuid
language sql stable security definer set search_path = public as $$
  select s.student_id from public.submissions s
  where s.id::text = split_part(object_name, '/', 2)
$$;

create or replace function public.student_can_read_material_object(object_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.teaching_materials m
    where m.storage_key = object_name and m.visible_to_students and (
      (m.assignment_id is not null and public.student_can_see_assignment(m.assignment_id))
      or m.subject_id in (select sg.subject_id from public.subject_groups sg where sg.group_id in (select public.student_group_ids()))
    )
  )
$$;

revoke all on function public.storage_submission_owner(text), public.student_can_read_material_object(text) from public;
grant execute on function public.storage_submission_owner(text), public.student_can_read_material_object(text) to authenticated;

-- Staff: full access to the bucket.
create policy "academic-files staff all" on storage.objects for all to authenticated
  using (bucket_id = 'academic-files' and public.is_staff())
  with check (bucket_id = 'academic-files' and public.is_staff());

-- Students: read objects of their own submissions.
create policy "academic-files student read own submissions" on storage.objects for select to authenticated
  using (
    bucket_id = 'academic-files'
    and split_part(name, '/', 1) = 'submissions'
    and public.storage_submission_owner(name) = public.current_student_id()
  );

-- Students: upload into a submission folder that is theirs or not yet created
-- (the folder id is a fresh random UUID generated by the server).
create policy "academic-files student upload" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'academic-files'
    and split_part(name, '/', 1) = 'submissions'
    and public.current_student_id() is not null
    and coalesce(public.storage_submission_owner(name), public.current_student_id()) = public.current_student_id()
  );

-- Students: remove only orphaned objects they uploaded themselves (cleanup after a failed upload).
create policy "academic-files student cleanup" on storage.objects for delete to authenticated
  using (
    bucket_id = 'academic-files'
    and owner_id = auth.uid()::text
    and split_part(name, '/', 1) = 'submissions'
    and public.storage_submission_owner(name) is null
  );

-- Students: read visible teaching materials of their subjects/assignments.
create policy "academic-files student read materials" on storage.objects for select to authenticated
  using (
    bucket_id = 'academic-files'
    and split_part(name, '/', 1) = 'materials'
    and public.student_can_read_material_object(name)
  );

-- ----- 4/6: 20261018000004_reference_data.sql -----

-- CodeCourt — predefined subject areas (reference data, not personal data).
-- Keep in sync with src/lib/demo/subjects.ts.
insert into public.subjects (code, name_en, name_uz, description_en, description_uz, is_default) values
  ('CYBER', 'Cyber Law', 'Kiberhuquq',
   'Legal regulation of information technologies, cybercrime, data protection and electronic commerce.',
   'Axborot texnologiyalari, kiberjinoyatchilik, shaxsga doir maʼlumotlarni himoya qilish va elektron tijoratni huquqiy tartibga solish.', true),
  ('LEGAL-ENG', 'English Language and Legal English', 'Ingliz tili va yuridik ingliz tili',
   'General English and the terminology, reading and writing skills of legal English.',
   'Umumiy ingliz tili hamda yuridik ingliz tili terminologiyasi, oʻqish va yozish koʻnikmalari.', true),
  ('JUDICIAL', 'Judicial Power', 'Sud hokimiyati',
   'Organisation of the judiciary, judicial independence and principles of court proceedings.',
   'Sud tizimini tashkil etish, sudyalar mustaqilligi va sud ishlarini yuritish tamoyillari.', true),
  ('ADMIN', 'Administrative Law', 'Maʼmuriy huquq',
   'Public administration, administrative procedure and administrative liability.',
   'Davlat boshqaruvi, maʼmuriy tartib-taomillar va maʼmuriy javobgarlik.', true),
  ('FIN', 'Financial Law', 'Moliya huquqi',
   'Budget, tax, banking and currency regulation.',
   'Byudjet, soliq, bank va valyuta munosabatlarini tartibga solish.', true),
  ('CRIM', 'Criminal Law', 'Jinoyat huquqi',
   'General and special parts of criminal law: crime, guilt, liability and punishment.',
   'Jinoyat huquqining umumiy va maxsus qismlari: jinoyat, aybdorlik, javobgarlik va jazo.', true)
on conflict (code) do nothing;

-- ----- 5/6: 20261203000005_mini_tests_integrity_google.sql -----

-- CodeCourt — mini-tests (server-side test engine), academic integrity
-- and Google sign-in account linking.
-- Mirrors src/lib/types.ts and src/lib/db/schema-meta.ts.

-- ---------------------------------------------------------------------------
-- Academic integrity on written submissions
-- ---------------------------------------------------------------------------
alter table public.submissions add column if not exists integrity_confirmed_at timestamptz;
alter table public.submission_files add column if not exists fingerprint jsonb
  check (fingerprint is null or jsonb_typeof(fingerprint) = 'array');
alter table public.submission_files add column if not exists word_count integer check (word_count is null or word_count >= 0);

-- ---------------------------------------------------------------------------
-- Academic terms (used for the "a mini-test at least every 3 weeks" plan)
-- ---------------------------------------------------------------------------
create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on > starts_on)
);

-- ---------------------------------------------------------------------------
-- Mini-tests
-- ---------------------------------------------------------------------------
create sequence if not exists public.test_code_seq;

create table public.tests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('TST-' || lpad(nextval('public.test_code_seq')::text, 4, '0')),
  title text not null check (char_length(title) between 1 and 200),
  subject_id uuid not null references public.subjects (id) on delete restrict,
  description text check (char_length(description) <= 5000),
  language text not null default 'uz' check (language in ('uz', 'en')),
  opens_at timestamptz,
  closes_at timestamptz,
  per_topic integer check (per_topic is null or per_topic between 1 and 200),
  max_score numeric(7, 2) not null default 40 check (max_score > 0 and max_score <= 1000),
  time_limits jsonb not null default '{"single":60,"multiple":90,"true_false":45,"case":120,"case_open":600}'::jsonb
    check (jsonb_typeof(time_limits) = 'object'),
  max_violations integer not null default 3 check (max_violations between 1 and 20),
  lens_mode boolean not null default true,
  require_fullscreen boolean not null default true,
  show_score_immediately boolean not null default true,
  results_released boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'closed', 'archived')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (closes_at is null or opens_at is null or closes_at > opens_at),
  check (status <> 'published' or (opens_at is not null and closes_at is not null))
);
create index tests_subject_idx on public.tests (subject_id);
create index tests_window_idx on public.tests (status, opens_at);

create table public.test_groups (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (test_id, group_id)
);
create index test_groups_group_idx on public.test_groups (group_id);

create table public.test_questions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  topic text not null check (char_length(topic) between 1 and 200),
  type text not null check (type in ('single', 'multiple', 'true_false', 'case', 'case_open')),
  case_text text check (char_length(case_text) <= 8000),
  prompt text not null check (char_length(prompt) between 1 and 4000),
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  correct jsonb not null default '[]'::jsonb check (jsonb_typeof(correct) = 'array'),
  points numeric(7, 2) not null check (points > 0 and points <= 100),
  seconds integer check (seconds is null or seconds between 10 and 7200),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index test_questions_test_idx on public.test_questions (test_id, position);

create table public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  attempt_no integer not null check (attempt_no >= 1),
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'timed_out', 'cancelled', 'voided')),
  started_at timestamptz not null,
  deadline_at timestamptz not null,
  current_index integer not null default 0 check (current_index >= 0),
  item_count integer not null check (item_count >= 1),
  finished_at timestamptz,
  cancel_reason text check (char_length(cancel_reason) <= 200),
  client_nonce text not null check (char_length(client_nonce) between 16 and 128),
  ip_hash text,
  user_agent text check (char_length(user_agent) <= 400),
  raw_score numeric(9, 2),
  raw_total numeric(9, 2),
  score numeric(9, 2),
  needs_manual boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (deadline_at > started_at)
);
create index test_attempts_test_student_idx on public.test_attempts (test_id, student_id);
-- At most one running attempt per student and test.
create unique index test_attempts_one_running on public.test_attempts (test_id, student_id) where status = 'in_progress';

create table public.test_attempt_items (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts (id) on delete cascade,
  position integer not null check (position >= 0),
  -- Checked at commit (deferred): a question used in attempts cannot be deleted on its own,
  -- but deleting the whole test cascades to both questions and attempts in one transaction.
  -- (An immediate check would fail mid-cascade, before the attempts' items are removed.)
  question_id uuid not null references public.test_questions (id) deferrable initially deferred,
  option_order jsonb not null default '[]'::jsonb check (jsonb_typeof(option_order) = 'array'),
  max_points numeric(7, 2) not null check (max_points > 0),
  seconds integer not null check (seconds > 0),
  opened_at timestamptz,
  deadline_at timestamptz,
  answered_at timestamptz,
  response jsonb check (response is null or jsonb_typeof(response) = 'array'),
  response_text text check (char_length(response_text) <= 20000),
  auto_points numeric(7, 2) check (auto_points is null or auto_points >= 0),
  manual_points numeric(7, 2) check (manual_points is null or manual_points >= 0),
  grader_comment text check (char_length(grader_comment) <= 4000),
  created_at timestamptz not null default now(),
  unique (attempt_id, position),
  check (auto_points is null or auto_points <= max_points),
  check (manual_points is null or manual_points <= max_points)
);

create table public.test_violations (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  attempt_id uuid references public.test_attempts (id) on delete set null,
  kind text not null check (kind in ('tab_hidden', 'window_blur', 'fullscreen_exit', 'back_navigation', 'page_reload',
    'second_window', 'devtools', 'screenshot', 'print', 'other')),
  details text check (char_length(details) <= 500),
  forgiven boolean not null default false,
  created_at timestamptz not null default now()
);
create index test_violations_test_student_idx on public.test_violations (test_id, student_id);

do $$
declare t text;
begin
  foreach t in array array['academic_terms','tests','test_questions','test_attempts']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

create trigger tests_sync_code after insert on public.tests
  for each row execute function public.sync_code_sequence('public.test_code_seq');

-- ---------------------------------------------------------------------------
-- Row-level security
-- Students never touch questions, answer keys, attempts or violation logs
-- directly: the server's test engine reads and writes them (one question at
-- a time) after authorizing the student. Staff manage everything.
-- ---------------------------------------------------------------------------
create or replace function public.student_can_see_test(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tests t
    join public.test_groups tg on tg.test_id = t.id
    where t.id = tid and t.status in ('published', 'closed')
      and tg.group_id in (select public.student_group_ids())
  )
$$;
revoke all on function public.student_can_see_test(uuid) from public;
grant execute on function public.student_can_see_test(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['academic_terms','tests','test_groups','test_questions','test_attempts','test_attempt_items','test_violations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;
grant usage on sequence public.test_code_seq to authenticated;

create policy authenticated_read on public.academic_terms for select to authenticated using (true);
create policy student_visible on public.tests for select to authenticated using (public.student_can_see_test(id));
create policy student_visible on public.test_groups for select to authenticated using (group_id in (select public.student_group_ids()));

-- Violation logs are evidence: nobody deletes them through the API; only "forgiven" may change.
revoke delete on public.test_violations from authenticated;

-- ---------------------------------------------------------------------------
-- Google sign-in: link a student portal account to the student record whose
-- institutional email matches the user's *verified* email. Called by the app
-- right after every sign-in. Only accounts with the student role are linked.
-- ---------------------------------------------------------------------------
create or replace function public.link_my_student() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_email text;
  v_confirmed timestamptz;
  v_student uuid;
begin
  if v_uid is null then
    return null;
  end if;
  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'student' then
    return null;
  end if;
  select id into v_student from public.students where profile_id = v_uid;
  if v_student is not null then
    return v_student;
  end if;
  select email, email_confirmed_at into v_email, v_confirmed from auth.users where id = v_uid;
  if v_email is null or v_confirmed is null then
    return null;
  end if;
  select id into v_student from public.students
  where lower(email) = lower(v_email) and profile_id is null
  order by created_at
  limit 1
  for update;
  if v_student is null then
    return null;
  end if;
  update public.students set profile_id = v_uid where id = v_student;
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (v_uid, 'student.link_account', 'students', v_student, jsonb_build_object('via', 'verified_email'));
  return v_student;
end $$;
revoke all on function public.link_my_student() from public;
grant execute on function public.link_my_student() to authenticated;

-- ----- 6/6: 20261204000006_links_debates.sql -----

-- CodeCourt — links on submissions (Canva, Google Slides…) and classroom debates.
-- Mirrors src/lib/types.ts and src/lib/db/schema-meta.ts.

-- ---------------------------------------------------------------------------
-- Submission links. The server validates them (https only, public host name,
-- no credentials) and never fetches them; they are shown as outbound links.
-- ---------------------------------------------------------------------------
create table public.submission_links (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  version integer not null check (version >= 1),
  url text not null check (char_length(url) between 12 and 2048 and url like 'https://%'),
  title text check (char_length(title) <= 120),
  provider text not null default 'other' check (provider in ('canva', 'google_slides', 'google_docs', 'google_drive', 'prezi',
    'gamma', 'figma', 'miro', 'onedrive', 'dropbox', 'youtube', 'github', 'other')),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index submission_links_submission_idx on public.submission_links (submission_id, version);

alter table public.submission_links enable row level security;
alter table public.submission_links force row level security;
revoke all on public.submission_links from anon;
grant select, insert, update, delete on public.submission_links to authenticated;
create policy staff_all on public.submission_links for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy student_own_select on public.submission_links for select to authenticated using (public.owns_submission(submission_id));
create policy student_own_insert on public.submission_links for insert to authenticated with check (
  public.owns_submission(submission_id) and added_by = auth.uid()
);

-- ---------------------------------------------------------------------------
-- Debates: the lecturer posts a motion during class; students of the target
-- groups take the "for" or "against" side, post arguments and rebuttals, then
-- vote for the side that argued better. Flow: draft → open → voting → closed.
-- ---------------------------------------------------------------------------
create sequence if not exists public.debate_code_seq;

create table public.debates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('DEB-' || lpad(nextval('public.debate_code_seq')::text, 4, '0')),
  motion text not null check (char_length(motion) between 3 and 300),
  description text check (char_length(description) <= 5000),
  subject_id uuid references public.subjects (id) on delete set null,
  language text not null default 'uz' check (language in ('uz', 'en')),
  pro_label text check (char_length(pro_label) <= 60),
  con_label text check (char_length(con_label) <= 60),
  speaking_seconds integer not null default 120 check (speaking_seconds between 15 and 1800),
  status text not null default 'draft' check (status in ('draft', 'open', 'voting', 'closed')),
  opened_at timestamptz,
  closed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index debates_status_idx on public.debates (status, created_at);

create table public.debate_groups (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (debate_id, group_id)
);
create index debate_groups_group_idx on public.debate_groups (group_id);

create table public.debate_participants (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  side text not null check (side in ('pro', 'con')),
  assigned_by_lecturer boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (debate_id, student_id)
);

create table public.debate_arguments (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  student_id uuid references public.students (id) on delete cascade,
  side text not null check (side in ('pro', 'con')),
  kind text not null default 'argument' check (kind in ('argument', 'rebuttal')),
  reply_to uuid references public.debate_arguments (id) on delete set null,
  body text not null check (char_length(body) between 3 and 2000),
  highlighted boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index debate_arguments_debate_idx on public.debate_arguments (debate_id, created_at);

create table public.debate_votes (
  id uuid primary key default gen_random_uuid(),
  debate_id uuid not null references public.debates (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  side text not null check (side in ('pro', 'con')),
  created_at timestamptz not null default now(),
  unique (debate_id, student_id)
);

do $$
declare t text;
begin
  foreach t in array array['debates','debate_participants']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

create trigger debates_sync_code after insert on public.debates
  for each row execute function public.sync_code_sequence('public.debate_code_seq');

-- ---------------------------------------------------------------------------
-- Row-level security. Staff manage everything. A student sees debates of their
-- own groups once they are no longer drafts, and writes only their own rows:
-- a side while the debate is open, arguments on that side while it is open,
-- and one vote while voting is open. Other students' votes and sides are not
-- readable through the API; the server shows totals and the board.
-- ---------------------------------------------------------------------------
create or replace function public.student_debate_status(did uuid) returns text
language sql stable security definer set search_path = public as $$
  select d.status from public.debates d
  where d.id = did and d.status in ('open', 'voting', 'closed')
    and exists (select 1 from public.debate_groups dg where dg.debate_id = d.id and dg.group_id in (select public.student_group_ids()))
$$;
revoke all on function public.student_debate_status(uuid) from public;
grant execute on function public.student_debate_status(uuid) to authenticated;

create or replace function public.my_debate_side(did uuid) returns text
language sql stable security definer set search_path = public as $$
  select side from public.debate_participants where debate_id = did and student_id = public.current_student_id()
$$;
revoke all on function public.my_debate_side(uuid) from public;
grant execute on function public.my_debate_side(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['debates','debate_groups','debate_participants','debate_arguments','debate_votes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;
grant usage on sequence public.debate_code_seq to authenticated;

create policy student_visible on public.debates for select to authenticated using (public.student_debate_status(id) is not null);
create policy student_visible on public.debate_groups for select to authenticated using (group_id in (select public.student_group_ids()));

create policy student_own_select on public.debate_participants for select to authenticated using (student_id = public.current_student_id());
create policy student_join on public.debate_participants for insert to authenticated with check (
  student_id = public.current_student_id() and public.student_debate_status(debate_id) = 'open' and not assigned_by_lecturer
);
create policy student_switch on public.debate_participants for update to authenticated
  using (student_id = public.current_student_id() and public.student_debate_status(debate_id) = 'open' and not assigned_by_lecturer
    and not exists (select 1 from public.debate_arguments a where a.debate_id = debate_participants.debate_id and a.student_id = public.current_student_id()))
  with check (student_id = public.current_student_id() and public.student_debate_status(debate_id) = 'open' and not assigned_by_lecturer);

create policy student_read on public.debate_arguments for select to authenticated using (
  public.student_debate_status(debate_id) is not null and (not hidden or student_id = public.current_student_id())
);
create policy student_post on public.debate_arguments for insert to authenticated with check (
  student_id = public.current_student_id() and public.student_debate_status(debate_id) = 'open'
  and side = public.my_debate_side(debate_id) and not highlighted and not hidden
);

create policy student_own_select on public.debate_votes for select to authenticated using (student_id = public.current_student_id());
create policy student_vote on public.debate_votes for insert to authenticated with check (
  student_id = public.current_student_id() and public.student_debate_status(debate_id) = 'voting'
);
create policy student_revote on public.debate_votes for update to authenticated
  using (student_id = public.current_student_id() and public.student_debate_status(debate_id) = 'voting')
  with check (student_id = public.current_student_id() and public.student_debate_status(debate_id) = 'voting');

commit;

-- =============================================================================
-- Next step (not run automatically): make your own account the lecturer.
-- 1) Authentication → Users → Add user (your email + a strong password).
-- 2) Then run, with your email:
--      update public.profiles set role = 'lecturer' where email = 'sizning.pochtangiz@universitet.uz';
-- =============================================================================
