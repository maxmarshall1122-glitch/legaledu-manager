-- LegalEdu Manager — mini-tests (server-side test engine), academic integrity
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
