-- Fynlaps Genesic AI Studio — BYOK SaaS schema (Supabase / Postgres)
-- Run this in the Supabase SQL editor. Safe to re-run (idempotent guards included).
--
-- Security model:
--   * Every table is owned by a user (user_id = auth.uid()).
--   * Row Level Security (RLS) is ON for all tables; policies restrict every row
--     to its owner. Even a leaked anon key cannot read another user's data.
--   * Provider API keys are stored ENCRYPTED (AES-256-GCM) by the app server
--     before insert. The database never sees plaintext keys.

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user (mirrors auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  plan        text not null default 'free' check (plan in ('free', 'pro', 'team')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_provider_keys: encrypted BYOK keys, one row per (user, provider)
-- The app stores AES-256-GCM ciphertext; iv + auth tag are packed in the value.
-- ---------------------------------------------------------------------------
create table if not exists public.user_provider_keys (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  provider        text not null check (provider in ('openai', 'anthropic', 'gemini', 'xai', 'nvidia', 'deepseek')),
  encrypted_key   text not null,
  key_hint        text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, provider)
);

-- ---------------------------------------------------------------------------
-- user_settings: one row per user (non-secret preferences as JSON)
-- ---------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- chats + messages
-- ---------------------------------------------------------------------------
create table if not exists public.chats (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null default 'New chat',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  chat_id     uuid not null references public.chats (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('user', 'assistant', 'system')),
  content     text not null default '',
  agent       text,
  provider    text,
  model       text,
  files       jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists messages_chat_id_idx on public.messages (chat_id);
create index if not exists chats_user_id_idx on public.chats (user_id);

-- ---------------------------------------------------------------------------
-- usage_events: powers rate limiting and (later) billing
-- ---------------------------------------------------------------------------
create table if not exists public.usage_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('chat', 'orchestration', 'image')),
  provider    text,
  model       text,
  created_at  timestamptz not null default now()
);

create index if not exists usage_events_user_kind_time_idx
  on public.usage_events (user_id, kind, created_at);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.user_provider_keys  enable row level security;
alter table public.user_settings       enable row level security;
alter table public.chats               enable row level security;
alter table public.messages            enable row level security;
alter table public.usage_events        enable row level security;

-- profiles: owner can read/update own row; insert handled by trigger below.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Generic owner policies for the remaining tables.
drop policy if exists "provider_keys_all_own" on public.user_provider_keys;
create policy "provider_keys_all_own" on public.user_provider_keys
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_settings_all_own" on public.user_settings;
create policy "user_settings_all_own" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "chats_all_own" on public.chats;
create policy "chats_all_own" on public.chats
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "messages_all_own" on public.messages;
create policy "messages_all_own" on public.messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- usage_events: users may read their own usage; inserts go through the server
-- (service role bypasses RLS), so no client insert policy is granted.
drop policy if exists "usage_events_select_own" on public.usage_events;
create policy "usage_events_select_own" on public.usage_events
  for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Auto-create a profile when a new auth user signs up.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
