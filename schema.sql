-- Run this in your Supabase project's SQL Editor (SQL Editor → New query → paste → Run).
-- Safe to run more than once: existing policies are dropped before being recreated.

create table if not exists public.notes (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled note',
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table public.notes enable row level security;

-- Table-level privileges (checked BEFORE Row Level Security).
-- Without these, signed-in users get "permission denied for table notes"
-- even when the RLS policies below exist.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.notes to authenticated;

drop policy if exists "Users can read their own notes" on public.notes;
create policy "Users can read their own notes"
on public.notes for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own notes" on public.notes;
create policy "Users can insert their own notes"
on public.notes for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own notes" on public.notes;
create policy "Users can update their own notes"
on public.notes for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own notes" on public.notes;
create policy "Users can delete their own notes"
on public.notes for delete
to authenticated
using (auth.uid() = user_id);
