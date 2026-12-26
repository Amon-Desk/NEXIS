-- ============================================================================
-- NEXIS SIMULACRUM | Disposable Examination Lifecycle — Supabase Migration
-- Migration: 20261228_disposable_attempt_lifecycle
-- Non-destructive, idempotent schema additions:
--   1. Repurpose `generated_exam_instances` as a temporary, TTL-bound attempt
--      staging store (`attempt_status`, `expires_at`).
--   2. Add minimal `review_snapshot_json` to `exam_results` so teacher review
--      and manual grading never depend on retaining full generated exam payloads.
--   3. Provide a service_role-only cleanup function scoped exclusively to
--      expired/disposable rows in `generated_exam_instances`.
-- ============================================================================

-- 1. Temporary attempt lifecycle fields on generated_exam_instances
alter table public.generated_exam_instances
  add column if not exists attempt_status text not null default 'active'
    check (attempt_status in ('active', 'submitted', 'expired', 'abandoned')),
  add column if not exists expires_at timestamptz not null default (now() + interval '12 hours');

create index if not exists idx_generated_exams_expires_at
  on public.generated_exam_instances (expires_at);

-- 2. Minimal self-contained review snapshot on exam_results
alter table public.exam_results
  add column if not exists review_snapshot_json jsonb;

-- 3. Safe cleanup function for expired / abandoned temporary attempts.
--    Deletes ONLY from `generated_exam_instances`; never touches source exams,
--    question bank tables, `exam_results` (FK uses ON DELETE SET NULL), or media.
create or replace function public.cleanup_expired_generated_attempts(
  p_now timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
begin
  delete from public.generated_exam_instances
  where expires_at < p_now
     or attempt_status in ('submitted', 'expired', 'abandoned')
     or submitted_at is not null;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.cleanup_expired_generated_attempts(timestamptz) from public;
grant execute on function public.cleanup_expired_generated_attempts(timestamptz) to service_role;
