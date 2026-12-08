-- Wellbeing Journal: a private diary. Each entry has a date and time the student can set, an optional title, the
-- text, one category (with a free-text name for "other") and up to 3 stickers (ids of the app's bundled artwork).
-- Entries are private to the student and are never sent to Poof AI or the weekly summary.
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_at timestamptz not null default now(),
  title text null
    constraint journal_entries_title_check
    check (title is null or (nullif(pg_catalog.btrim(title), '') is not null and pg_catalog.char_length(title) <= 80)),
  body text not null
    constraint journal_entries_body_check
    check (nullif(pg_catalog.btrim(body), '') is not null and pg_catalog.char_length(body) <= 5000),
  category text not null default 'personal'
    constraint journal_entries_category_check
    check (category in ('study', 'personal', 'family_friends', 'health', 'gratitude', 'other')),
  -- The student's own name for the category; only when the category is "other".
  category_label text null
    constraint journal_entries_category_label_check
    check (category_label is null or (category = 'other'
      and nullif(pg_catalog.btrim(category_label), '') is not null
      and pg_catalog.char_length(category_label) <= 30)),
  -- Sticker ids are validated by the app (the artwork set grows); the database limits how many and how long.
  stickers text[] not null default '{}'
    constraint journal_entries_stickers_check
    check (pg_catalog.cardinality(stickers) <= 3
      and pg_catalog.char_length(pg_catalog.array_to_string(stickers, ',')) <= 130),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Revoke broad Data API access, then grant only the required operations.
-- DELETE is a table-level privilege in PostgreSQL; RLS limits its rows.
alter table public.journal_entries enable row level security;
revoke all on table public.journal_entries from public, anon, authenticated;
grant select (id, user_id, entry_at, title, body, category, category_label, stickers, created_at, updated_at)
  on table public.journal_entries to authenticated;
grant insert (user_id, entry_at, title, body, category, category_label, stickers)
  on table public.journal_entries to authenticated;
grant update (entry_at, title, body, category, category_label, stickers)
  on table public.journal_entries to authenticated;
grant delete on table public.journal_entries to authenticated;

-- Every operation is limited to the signed-in student's own rows.
create policy "Users can select their own journal entries"
  on public.journal_entries for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own journal entries"
  on public.journal_entries for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own journal entries"
  on public.journal_entries for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own journal entries"
  on public.journal_entries for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Newest-first browsing for the current student, and cascade deletion.
create index journal_entries_user_entry_at_idx
  on public.journal_entries (user_id, entry_at desc);

-- Keep modification timestamps server-managed in the existing private schema.
-- SECURITY INVOKER and an empty search path avoid elevated privileges.
create function unifyd_private.set_journal_entry_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

-- API roles do not need direct EXECUTE permission on this trigger function.
revoke all on function unifyd_private.set_journal_entry_updated_at()
  from public, anon, authenticated;

create trigger set_journal_entry_updated_at
  before update on public.journal_entries
  for each row execute function unifyd_private.set_journal_entry_updated_at();
