-- ============================================================================
-- NEXIS | Teacher Drop Profile & Manual Grading Lifecycle — Supabase Migration
-- Migration: 20261227_drop_profile_and_manual_grading
-- Non-destructive, idempotent schema additions.
--
-- Security model:
--   - Row Level Security (RLS) is enabled on `teacher_drop_profiles` with no
--     public/anon policies; direct access is revoked from `anon` and
--     `authenticated` and granted exclusively to `service_role`.
--   - All additions to `generated_exam_instances` and `exam_results` are
--     strictly additive with safe defaults so historical results and teacher
--     accounts remain completely intact.
-- ============================================================================

-- 1. Teacher-scoped Drop Profiles ("Phạm vi sinh đề")
create table if not exists public.teacher_drop_profiles (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  scope_key text not null,
  category text not null check (category in ('certificate', 'school')),
  level text not null,
  grade smallint check (grade is null or (grade between 1 and 12)),
  semester smallint check (semester is null or semester in (1, 2)),
  -- Map of `${level}:${exam_id}` -> 0 (Excluded) | 1 (Normal) | 2 (Preferred)
  source_weights jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, scope_key)
);

create index if not exists idx_teacher_drop_profiles_teacher_scope
  on public.teacher_drop_profiles (teacher_id, category, level, grade, semester);

drop trigger if exists trg_teacher_drop_profiles_updated_at on public.teacher_drop_profiles;
create trigger trg_teacher_drop_profiles_updated_at
  before update on public.teacher_drop_profiles
  for each row
  execute function public.set_updated_at();

alter table public.teacher_drop_profiles enable row level security;
revoke all on public.teacher_drop_profiles from anon, authenticated;
grant select, insert, update, delete on public.teacher_drop_profiles to service_role;

-- 2. Record applied Teacher Drop Profile snapshot on generated_exam_instances
alter table public.generated_exam_instances
  add column if not exists drop_profile_version integer,
  add column if not exists drop_profile_snapshot jsonb;

-- 3. Manual Grading Lifecycle & Finalization on exam_results
-- Historical rows default to `grading_status = 'finalized'` and `pending_manual_count = 0`.
alter table public.exam_results
  add column if not exists grading_status text not null default 'finalized'
    check (grading_status in ('finalized', 'pending_manual')),
  add column if not exists objective_score numeric,
  add column if not exists objective_total numeric,
  add column if not exists manual_score numeric,
  add column if not exists manual_total numeric,
  add column if not exists pending_manual_count integer not null default 0
    check (pending_manual_count >= 0),
  add column if not exists manual_grades_json jsonb not null default '{}'::jsonb,
  add column if not exists grading_history_json jsonb not null default '[]'::jsonb,
  add column if not exists graded_at timestamptz,
  add column if not exists graded_by uuid references public.teachers(id) on delete set null,
  add column if not exists sheets_synced_at timestamptz,
  add column if not exists sheets_sync_count integer not null default 0
    check (sheets_sync_count >= 0);

create index if not exists idx_exam_results_teacher_grading_status
  on public.exam_results (teacher_id, grading_status, submitted_at desc);
