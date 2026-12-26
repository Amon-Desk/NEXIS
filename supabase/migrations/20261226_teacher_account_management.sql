-- ============================================================================
-- NEXIS STUDIO: Teacher Account Management & 5-Character Submission Code Migration
-- Non-destructive migration for existing Supabase PostgreSQL databases.
--
-- IMPORTANT:
-- - Do NOT execute blindly in production without a backup.
-- - Preserves all existing teacher accounts, immutable teacher UUIDs,
--   historical exam_results rows, and Google Sheets configurations.
-- - Records every legacy 3-character code in public.teacher_code_history
--   before assigning a unique 5-character alphanumeric code.
-- ============================================================================

begin;

-- 1. Teacher code history table: prevents retired or legacy codes from being
--    reassigned to another teacher and supports safe in-progress session resolution.
create table if not exists public.teacher_code_history (
  code text primary key,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  code_type text not null default 'retired'
    check (code_type in ('legacy_3char', 'retired', 'deleted')),
  retired_at timestamptz not null default now()
);

create index if not exists idx_teacher_code_history_teacher
  on public.teacher_code_history (teacher_id);

alter table public.teacher_code_history enable row level security;
revoke all on public.teacher_code_history from anon, authenticated;
grant select, insert, update, delete on public.teacher_code_history to service_role;

-- 2. Add Google Sheets metadata, teacher preferences, pending email
--    verification, session revocation, and soft-delete columns to public.teachers.
alter table public.teachers
  add column if not exists sheets_spreadsheet_url text,
  add column if not exists sheets_worksheet_name text,
  add column if not exists sheets_last_tested_at timestamptz,
  add column if not exists sheets_last_test_status text
    check (sheets_last_test_status in ('connected', 'error')),
  add column if not exists sheets_last_test_error text,
  add column if not exists pref_default_category text not null default 'certificate'
    check (pref_default_category in ('certificate', 'school')),
  add column if not exists pref_default_cert_level text not null default 'movers'
    check (pref_default_cert_level in ('starters', 'movers', 'flyers', 'ket', 'pet', 'ielts')),
  add column if not exists pref_default_school_grade smallint not null default 1
    check (pref_default_school_grade between 1 and 12),
  add column if not exists pref_default_school_semester smallint not null default 1
    check (pref_default_school_semester in (1, 2)),
  add column if not exists pending_email text,
  add column if not exists pending_email_token_hash text,
  add column if not exists pending_email_expires_at timestamptz,
  add column if not exists session_version integer not null default 1,
  add column if not exists deleted_at timestamptz;

create index if not exists idx_teachers_active_report_code
  on public.teachers (report_code)
  where deleted_at is null;

-- 3. Drop the legacy 3-character format constraint so upgraded 5-char codes can be written.
alter table public.teachers
  drop constraint if exists teachers_report_code_format;

-- 4. Archive existing legacy 3-character codes and generate unique 5-character
--    alphanumeric codes (excluding ambiguous O/0/I/1) for any teacher still
--    holding a legacy code.
do $$
declare
  rec record;
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  digits constant text := '23456789';
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  chars text[];
  i int;
  j int;
  tmp text;
  attempts int;
begin
  for rec in
    select id, report_code
    from public.teachers
    where not (
      report_code ~ '^[A-Z0-9]{5}$'
      and report_code ~ '[A-Z]'
      and report_code ~ '[0-9]'
    )
  loop
    -- Preserve legacy code mapping for audit & in-progress exam sessions.
    insert into public.teacher_code_history (code, teacher_id, code_type)
    values (upper(btrim(rec.report_code)), rec.id, 'legacy_3char')
    on conflict (code) do nothing;

    attempts := 0;
    loop
      attempts := attempts + 1;
      if attempts > 100 then
        raise exception 'Could not generate a unique 5-char submission code for teacher %', rec.id;
      end if;

      -- Guarantee at least one letter and one digit, then shuffle 5 positions.
      chars := array[
        substr(letters, 1 + floor(random() * length(letters))::int, 1),
        substr(digits, 1 + floor(random() * length(digits))::int, 1),
        substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1),
        substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1),
        substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1)
      ];

      for i in reverse 5..2 loop
        j := 1 + floor(random() * i)::int;
        tmp := chars[i];
        chars[i] := chars[j];
        chars[j] := tmp;
      end loop;

      candidate := array_to_string(chars, '');

      exit when not exists (
        select 1 from public.teachers where report_code = candidate
      ) and not exists (
        select 1 from public.teacher_code_history where code = candidate
      );
    end loop;

    update public.teachers
    set report_code = candidate
    where id = rec.id;
  end loop;
end;
$$;

-- 5. Enforce the new 5-character alphanumeric constraint (at least 1 letter & 1 digit).
alter table public.teachers
  add constraint teachers_report_code_format check (
    report_code ~ '^[A-Z0-9]{5}$'
    and report_code ~ '[A-Z]'
    and report_code ~ '[0-9]'
  );

-- 6. Atomic soft-delete RPC: scrubs PII, disconnects Sheets, permanently retires
--    the submission code, revokes all active sessions via session_version, and
--    preserves historical exam_results without broken foreign keys.
create or replace function public.delete_teacher_account(p_teacher_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text;
begin
  select report_code into v_code
  from public.teachers
  where id = p_teacher_id
    and deleted_at is null
  for update;

  if not found then
    return false;
  end if;

  insert into public.teacher_code_history (code, teacher_id, code_type, retired_at)
  values (v_code, p_teacher_id, 'deleted', now())
  on conflict (code) do update
    set code_type = 'deleted',
        retired_at = now();

  update public.teachers
  set
    name = 'Tài khoản đã xóa',
    email = 'deleted+' || p_teacher_id::text || '@deleted.nexis.local',
    pin_hash = 'DELETED:' || encode(gen_random_bytes(32), 'hex'),
    sheets_webhook_url = null,
    sheets_spreadsheet_url = null,
    sheets_worksheet_name = null,
    sheets_last_tested_at = null,
    sheets_last_test_status = null,
    sheets_last_test_error = null,
    pending_email = null,
    pending_email_token_hash = null,
    pending_email_expires_at = null,
    pref_default_category = 'certificate',
    pref_default_cert_level = 'movers',
    pref_default_school_grade = 1,
    pref_default_school_semester = 1,
    session_version = session_version + 1,
    deleted_at = now()
  where id = p_teacher_id
    and deleted_at is null;

  return true;
end;
$$;

revoke all on function public.delete_teacher_account(uuid) from public;
grant execute on function public.delete_teacher_account(uuid) to service_role;

commit;

-- Force PostgREST to reload its schema cache immediately after DDL changes.
notify pgrst, 'reload schema';
