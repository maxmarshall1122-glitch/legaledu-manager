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
