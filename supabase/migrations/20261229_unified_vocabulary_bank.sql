-- ============================================================================
-- NEXIS HUB 2.0 | Unified Vocabulary Bank — Supabase Migration
-- Migration: 20261229_unified_vocabulary_bank
-- Strictly additive & idempotent: never alters or deletes existing exam tables.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Unified Vocabulary Entries (shared across Certificate & School sets)
create table if not exists public.vocabulary_entries (
  id uuid primary key default gen_random_uuid(),
  word text not null check (char_length(btrim(word)) > 0),
  word_normalized text not null check (char_length(btrim(word_normalized)) > 0),
  part_of_speech text,
  meaning_vi text not null check (char_length(btrim(meaning_vi)) > 0),
  meaning_normalized text not null check (char_length(btrim(meaning_normalized)) > 0),
  definition_en text,
  example_sentence text,
  ipa text,
  accepted_alternatives jsonb not null default '[]'::jsonb,
  audio_path text,
  image_path text,
  source_info text,
  created_by uuid references public.teachers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vocab_entries_word_norm
  on public.vocabulary_entries (word_normalized);

create index if not exists idx_vocab_entries_word_pos
  on public.vocabulary_entries (word_normalized, coalesce(lower(btrim(part_of_speech)), ''));

-- 2. Vocabulary Sets (Certificate & School classifications)
create table if not exists public.vocabulary_sets (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null check (char_length(btrim(title)) > 0),
  description text,
  category text not null check (category in ('certificate', 'school')),
  certificate_level text check (
    certificate_level is null
    or certificate_level in ('starters', 'movers', 'flyers', 'ket', 'pet', 'ielts')
  ),
  topic text,
  subtopic text,
  grade smallint check (grade is null or grade between 1 and 12),
  curriculum text,
  semester smallint check (semester is null or semester in (1, 2)),
  unit text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  published_at timestamptz,
  published_by uuid references public.teachers(id) on delete set null,
  created_by uuid references public.teachers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vocabulary_sets_domain_check check (
    (
      category = 'certificate'
      and certificate_level is not null
      and grade is null
      and semester is null
    )
    or (
      category = 'school'
      and grade is not null
      and semester is not null
      and certificate_level is null
    )
  )
);

create index if not exists idx_vocab_sets_cert_pub
  on public.vocabulary_sets (category, status, certificate_level, display_order);

create index if not exists idx_vocab_sets_school_pub
  on public.vocabulary_sets (category, status, grade, semester, display_order);

-- 3. Set <-> Entry memberships (ON DELETE RESTRICT protects shared entries)
create table if not exists public.vocabulary_set_items (
  set_id uuid not null references public.vocabulary_sets(id) on delete cascade,
  entry_id uuid not null references public.vocabulary_entries(id) on delete restrict,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (set_id, entry_id)
);

create index if not exists idx_vocab_set_items_order
  on public.vocabulary_set_items (set_id, display_order);

create index if not exists idx_vocab_set_items_entry
  on public.vocabulary_set_items (entry_id);

-- 4. Reuse existing updated_at trigger helper
drop trigger if exists trg_vocabulary_entries_updated_at on public.vocabulary_entries;
create trigger trg_vocabulary_entries_updated_at
  before update on public.vocabulary_entries
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_vocabulary_sets_updated_at on public.vocabulary_sets;
create trigger trg_vocabulary_sets_updated_at
  before update on public.vocabulary_sets
  for each row
  execute function public.set_updated_at();

-- 5. Strict RLS: only Next.js server routes using service_role may read/write.
--    Students receive published sets solely via /api/hub/vocabulary*.
alter table public.vocabulary_entries enable row level security;
alter table public.vocabulary_sets enable row level security;
alter table public.vocabulary_set_items enable row level security;

revoke all on public.vocabulary_entries from anon, authenticated;
revoke all on public.vocabulary_sets from anon, authenticated;
revoke all on public.vocabulary_set_items from anon, authenticated;

grant select, insert, update, delete on public.vocabulary_entries to service_role;
grant select, insert, update, delete on public.vocabulary_sets to service_role;
grant select, insert, update, delete on public.vocabulary_set_items to service_role;
