-- ============================================================================
-- ROLLBACK SCRIPT: Teacher Account Management & 5-Character Submission Code
-- Restores legacy 3-character codes recorded in public.teacher_code_history
-- and reverts the report_code format constraint.
--
-- Note: New columns on public.teachers are kept nullable/defaulted or can be
-- dropped manually if full schema rollback is desired. Dropping columns is
-- commented out below to prevent accidental data loss.
-- ============================================================================

begin;

alter table public.teachers
  drop constraint if exists teachers_report_code_format;

-- Restore each teacher's original 3-character code if one was archived.
update public.teachers t
set report_code = h.code
from public.teacher_code_history h
where h.teacher_id = t.id
  and h.code_type = 'legacy_3char';

-- Only re-add the 3-character constraint if all rows are back to 3 chars
-- (accounts created after migration will have 5-char codes).
-- alter table public.teachers
--   add constraint teachers_report_code_format check (report_code ~ '^[A-Z0-9]{3}$');

-- Optional destructive cleanup (uncomment only if rolling back completely):
-- drop function if exists public.delete_teacher_account(uuid);
-- drop index if exists public.idx_teachers_active_report_code;
-- drop table if exists public.teacher_code_history;
-- alter table public.teachers
--   drop column if exists sheets_spreadsheet_url,
--   drop column if exists sheets_worksheet_name,
--   drop column if exists sheets_last_tested_at,
--   drop column if exists sheets_last_test_status,
--   drop column if exists sheets_last_test_error,
--   drop column if exists pref_default_category,
--   drop column if exists pref_default_cert_level,
--   drop column if exists pref_default_school_grade,
--   drop column if exists pref_default_school_semester,
--   drop column if exists pending_email,
--   drop column if exists pending_email_token_hash,
--   drop column if exists pending_email_expires_at,
--   drop column if exists session_version,
--   drop column if exists deleted_at;

commit;
