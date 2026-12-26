-- ============================================================================
-- NEXIS Modular Exam Architecture & Question Bank — Supabase Migration
-- Migration: 20261226_modular_question_bank
-- Non-destructive, idempotent schema creation for Supabase PostgreSQL.
--
-- Security model:
--   - Row Level Security (RLS) is enabled on every modular table with no
--     public/anon policies.
--   - Direct access is revoked from `anon` and `authenticated` and granted
--     exclusively to `service_role` (server-side API routes only), protecting
--     metadata, answer keys, and generated exam snapshots.
--   - Existing `teachers`, `teacher_code_history`, `results`, and
--     `exam_overrides` tables remain completely untouched.
-- ============================================================================

-- 1. Controlled Taxonomy
create table if not exists public.taxonomy_nodes (
  id text primary key,
  domain text not null check (
    domain in (
      'grammar',
      'vocabulary',
      'phonetics',
      'communication',
      'reading',
      'listening',
      'writing',
      'speaking'
    )
  ),
  parent_id text references public.taxonomy_nodes(id) on delete restrict,
  label text not null,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_taxonomy_nodes_domain
  on public.taxonomy_nodes (domain);

-- 2. Source Exam References & Versions (JSON remains authoritative for content)
create table if not exists public.exam_sources (
  source_key text primary key, -- `${level}:${exam_id}`
  level text not null,
  exam_id text not null,
  category text not null check (category in ('certificate', 'school')),
  grade smallint check (grade is null or (grade between 1 and 12)),
  semester smallint check (semester is null or semester in (1, 2)),
  origin text not null check (origin in ('bundled', 'override')),
  title text not null,
  source_hash text not null,
  schema_version integer,
  indexed_at timestamptz not null default now(),
  unique (level, exam_id)
);

create index if not exists idx_exam_sources_scope
  on public.exam_sources (category, level, grade, semester);

-- 3. Reusable Part Modules (Atomic & Composable)
create table if not exists public.part_modules (
  module_id text primary key, -- `${level}:${exam_id}:${part_id}`
  source_key text not null references public.exam_sources(source_key) on delete cascade,
  level text not null,
  exam_id text not null,
  part_id text not null,
  category text not null check (category in ('certificate', 'school')),
  grade smallint check (grade is null or (grade between 1 and 12)),
  semester smallint check (semester is null or semester in (1, 2)),
  title text not null,
  instruction_fingerprint text not null,
  layout text not null,
  option_style text,
  question_types text[] not null default '{}',
  question_count integer not null check (question_count >= 0),
  total_points numeric(8, 2) not null check (total_points >= 0),
  composition_mode text not null check (composition_mode in ('atomic', 'composable')),
  compatibility_key text,
  dependency_bundle_key text,
  canonical_part_type text,
  media_dependencies jsonb not null default '{}'::jsonb,
  taxonomy_tags text[] not null default '{}',
  metadata_profile jsonb not null default '{}'::jsonb,
  audit_status text not null default 'classified'
    check (audit_status in ('unclassified', 'classified', 'needs_review', 'verified')),
  audit_notes text[] not null default '{}',
  verified_by text,
  verified_at timestamptz,
  stale boolean not null default false,
  source_hash text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_part_modules_lookup
  on public.part_modules (category, level, composition_mode, canonical_part_type);

create index if not exists idx_part_modules_compat
  on public.part_modules (compatibility_key)
  where compatibility_key is not null;

create index if not exists idx_part_modules_tags
  on public.part_modules using gin (taxonomy_tags);

-- 4. Unified Question Bank (References source JSON; no content duplication)
create table if not exists public.question_bank (
  bank_id text primary key, -- `${level}:${exam_id}:${part_id}:${question_id}`
  module_id text not null references public.part_modules(module_id) on delete cascade,
  source_key text not null references public.exam_sources(source_key) on delete cascade,
  level text not null,
  exam_id text not null,
  part_id text not null,
  question_id text not null,
  category text not null check (category in ('certificate', 'school')),
  grade smallint check (grade is null or (grade between 1 and 12)),
  semester smallint check (semester is null or semester in (1, 2)),
  question_type text not null,
  points numeric(8, 2) not null default 1,
  composition_mode text not null check (composition_mode in ('atomic', 'composable')),
  compatibility_key text,
  skill text not null,
  taxonomy_tags text[] not null default '{}',
  difficulty text not null default 'unclassified'
    check (difficulty in ('easy', 'medium', 'hard', 'unclassified')),
  media_dependencies jsonb not null default '{}'::jsonb,
  metadata_profile jsonb not null default '{}'::jsonb,
  audit_status text not null default 'classified'
    check (audit_status in ('unclassified', 'classified', 'needs_review', 'verified')),
  audit_notes text[] not null default '{}',
  verified_by text,
  verified_at timestamptz,
  stale boolean not null default false,
  source_hash text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_question_bank_scope
  on public.question_bank (category, level, grade, semester, composition_mode);

create index if not exists idx_question_bank_compat
  on public.question_bank (compatibility_key, difficulty)
  where compatibility_key is not null;

create index if not exists idx_question_bank_tags
  on public.question_bank using gin (taxonomy_tags);

-- 5. Exam Blueprints
create table if not exists public.exam_blueprints (
  blueprint_id text not null,
  version integer not null default 1,
  title text not null,
  description text not null default '',
  category text not null check (category in ('certificate', 'school')),
  level text not null,
  grade smallint check (grade is null or (grade between 1 and 12)),
  semester smallint check (semester is null or semester in (1, 2)),
  curriculum text,
  duration_min integer not null check (duration_min > 0),
  rules jsonb not null,
  enabled_for_generation boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (blueprint_id, version)
);

-- 6. Immutable Generated Exam Instances
create table if not exists public.generated_exam_instances (
  generated_id text primary key,
  level text not null,
  category text not null check (category in ('certificate', 'school')),
  blueprint_id text not null,
  blueprint_version integer not null,
  provenance jsonb not null,
  resolved_exam jsonb not null,
  created_at timestamptz not null default now(),
  foreign key (blueprint_id, blueprint_version)
    references public.exam_blueprints (blueprint_id, version)
    on delete restrict
);

create index if not exists idx_generated_exams_lookup
  on public.generated_exam_instances (level, generated_id);

-- 7. Metadata Audit & Validation Log
create table if not exists public.metadata_audit_log (
  id bigserial primary key,
  entity_type text not null check (entity_type in ('exam_source', 'part_module', 'question_bank', 'blueprint')),
  entity_id text not null,
  previous_status text,
  new_status text not null,
  actor text not null default 'system',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_metadata_audit_entity
  on public.metadata_audit_log (entity_type, entity_id, created_at desc);

-- 8. Row Level Security & Server-Only Grants
alter table public.taxonomy_nodes enable row level security;
alter table public.exam_sources enable row level security;
alter table public.part_modules enable row level security;
alter table public.question_bank enable row level security;
alter table public.exam_blueprints enable row level security;
alter table public.generated_exam_instances enable row level security;
alter table public.metadata_audit_log enable row level security;

revoke all on public.taxonomy_nodes from anon, authenticated;
revoke all on public.exam_sources from anon, authenticated;
revoke all on public.part_modules from anon, authenticated;
revoke all on public.question_bank from anon, authenticated;
revoke all on public.exam_blueprints from anon, authenticated;
revoke all on public.generated_exam_instances from anon, authenticated;
revoke all on public.metadata_audit_log from anon, authenticated;

grant select, insert, update, delete on public.taxonomy_nodes to service_role;
grant select, insert, update, delete on public.exam_sources to service_role;
grant select, insert, update, delete on public.part_modules to service_role;
grant select, insert, update, delete on public.question_bank to service_role;
grant select, insert, update, delete on public.exam_blueprints to service_role;
grant select, insert, update, delete on public.generated_exam_instances to service_role;
grant select, insert, update, delete on public.metadata_audit_log to service_role;
grant usage, select on sequence public.metadata_audit_log_id_seq to service_role;
