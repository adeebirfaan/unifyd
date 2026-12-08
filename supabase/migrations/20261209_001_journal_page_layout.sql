-- Journal scrapbook page (owner decision 2026-12-08): each entry gets one lined notebook page holding movable text
-- boxes and stickers. The page is stored as JSON in `layout`: {"v": 1, "items": [...]}; the app validates each item.
-- `body` keeps the page's writing (for the list preview) and `stickers` the ids the page uses.
-- Older entries keep `layout` null and open with their text as one box.

alter table public.journal_entries
  add column layout jsonb null
    constraint journal_entries_layout_check
    check (layout is null or (
      pg_catalog.jsonb_typeof(layout) = 'object'
      and pg_catalog.jsonb_typeof(layout -> 'items') = 'array'
      and pg_catalog.jsonb_array_length(layout -> 'items') <= 18
      and pg_catalog.pg_column_size(layout) <= 32768));

-- A page holds up to 12 stickers (was 3 per entry); the set of ids used is stored here.
alter table public.journal_entries drop constraint journal_entries_stickers_check;
alter table public.journal_entries
  add constraint journal_entries_stickers_check
    check (pg_catalog.cardinality(stickers) <= 12
      and pg_catalog.char_length(pg_catalog.array_to_string(stickers, ',')) <= 400);

grant select (layout) on table public.journal_entries to authenticated;
grant insert (layout) on table public.journal_entries to authenticated;
grant update (layout) on table public.journal_entries to authenticated;
