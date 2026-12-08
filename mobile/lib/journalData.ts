import { supabase } from '@/lib/supabase';
import { toRow } from '@/lib/journal';
import type { JournalCategory, JournalDraft, JournalEntry } from '@/lib/journal';

/**
 * Journal reads and writes (2026-12-08) on `journal_entries`. Every call is scoped to the signed-in student's id as well
 * as by RLS. Entries are private: nothing here sends them anywhere else.
 */
const COLUMNS = 'id,user_id,entry_at,title,body,category,category_label,stickers,layout,created_at,updated_at';

/** Newest first, `count` rows plus one more so the caller knows whether Show more is needed. */
export async function loadJournalPage(userId: string, count: number, category: JournalCategory | null): Promise<{ rows: JournalEntry[]; hasMore: boolean }> {
  let query = supabase.from('journal_entries').select(COLUMNS).eq('user_id', userId);
  if (category) query = query.eq('category', category);
  const { data, error } = await query.order('entry_at', { ascending: false }).order('id', { ascending: false }).limit(count + 1);
  if (error) throw error;
  const rows = (data ?? []) as JournalEntry[];
  return { rows: rows.slice(0, count), hasMore: rows.length > count };
}

export async function loadJournalEntry(userId: string, id: string): Promise<JournalEntry | null> {
  const { data, error } = await supabase.from('journal_entries').select(COLUMNS).eq('id', id).eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return (data as JournalEntry | null) ?? null;
}

/** Insert a new entry, or update `id`. Throws when nothing was saved. */
export async function saveJournalEntry(userId: string, draft: JournalDraft, id?: string): Promise<void> {
  const row = toRow(draft);
  const { data, error } = id
    ? await supabase.from('journal_entries').update(row).eq('id', id).eq('user_id', userId).select('id').maybeSingle()
    : await supabase.from('journal_entries').insert({ ...row, user_id: userId }).select('id').maybeSingle();
  if (error || !data) throw error ?? new Error('No journal entry saved');
}

export async function deleteJournalEntry(userId: string, id: string): Promise<void> {
  const { data, error } = await supabase.from('journal_entries').delete().eq('id', id).eq('user_id', userId).select('id').maybeSingle();
  if (error || !data) throw error ?? new Error('No journal entry deleted');
}
