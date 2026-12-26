-- ============================================================================
-- NEXIS Hub | Primary Ranked Exam Experience — Supabase Migration
-- Migration: 20261226_ranked_exam_experience
-- Non-destructive, idempotent schema additions for ranked examinations,
-- server-side grading integrity, immutable provenance, and ranked leaderboard.
--
-- Security model:
--   - Preserves all existing tables, historical fixed-exam results, and RLS.
--   - All columns are additive with safe defaults for historical rows.
-- ============================================================================

-- 1. Lock session & teacher association on immutable generated_exam_instances
alter table public.generated_exam_instances
  add column if not exists session_mode text not null default 'test'
    check (session_mode in ('practice', 'test')),
  add column if not exists composition_mode text not null default 'generated'
    check (composition_mode in ('generated')),
  add column if not exists teacher_id uuid references public.teachers(id) on delete set null,
  add column if not exists student_name text,
  add column if not exists student_class text,
  add column if not exists started_at timestamptz not null default now(),
  add column if not exists submitted_at timestamptz,
  add column if not exists submission_result_id uuid references public.exam_results(id) on delete set null;

create index if not exists idx_generated_exams_teacher_started
  on public.generated_exam_instances (teacher_id, started_at desc)
  where teacher_id is not null;

-- 2. Ranked examination provenance, integrity flags, and identity key on exam_results
-- Historical fixed-exam rows keep composition_mode = 'fixed', is_ranked = false,
-- server_graded = false so they are preserved but never mixed into the ranked leaderboard.
alter table public.exam_results
  add column if not exists session_mode text not null default 'test'
    check (session_mode in ('practice', 'test')),
  add column if not exists composition_mode text not null default 'fixed'
    check (composition_mode in ('fixed', 'generated')),
  add column if not exists is_ranked boolean not null default false,
  add column if not exists server_graded boolean not null default false,
  add column if not exists generated_exam_id text references public.generated_exam_instances(generated_id) on delete set null,
  add column if not exists blueprint_id text,
  add column if not exists blueprint_version integer,
  add column if not exists provenance jsonb,
  add column if not exists ranked_student_key text;

create unique index if not exists idx_exam_results_generated_exam_unique
  on public.exam_results (generated_exam_id)
  where generated_exam_id is not null and is_ranked = true;

create index if not exists idx_exam_results_ranked_leaderboard
  on public.exam_results (is_ranked, server_graded, composition_mode, blueprint_id, blueprint_version, submitted_at desc)
  where is_ranked = true and server_graded = true and composition_mode = 'generated';
