create extension if not exists pgcrypto;

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  pin_hash text not null,
  report_code text not null unique,
  sheets_webhook_url text,
  sheets_spreadsheet_url text,
  sheets_worksheet_name text,
  sheets_last_tested_at timestamptz,
  sheets_last_test_status text check (sheets_last_test_status in ('connected', 'error')),
  sheets_last_test_error text,
  pref_default_category text not null default 'certificate'
    check (pref_default_category in ('certificate', 'school')),
  pref_default_cert_level text not null default 'movers'
    check (pref_default_cert_level in ('starters', 'movers', 'flyers', 'ket', 'pet', 'ielts')),
  pref_default_school_grade smallint not null default 1
    check (pref_default_school_grade between 1 and 12),
  pref_default_school_semester smallint not null default 1
    check (pref_default_school_semester in (1, 2)),
  pending_email text,
  pending_email_token_hash text,
  pending_email_expires_at timestamptz,
  session_version integer not null default 1,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teachers_report_code_format check (
    report_code ~ '^[A-Z0-9]{5}$'
    and report_code ~ '[A-Z]'
    and report_code ~ '[0-9]'
  ),
  constraint teachers_name_not_empty check (
    char_length(btrim(name)) > 0
  )
);

create index if not exists idx_teachers_name_lower
  on public.teachers (lower(btrim(name)));

create index if not exists idx_teachers_active_report_code
  on public.teachers (report_code)
  where deleted_at is null;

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

-- Atomically soft-deletes a teacher account: scrubs PII, disconnects Sheets,
-- permanently retires the submission code, increments session_version to revoke
-- all active sessions, and preserves historical exam_results without broken FKs.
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

create table if not exists public.exam_results (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  client_submission_id text unique,
  exam_id text not null,
  exam_title text,
  student_name text not null,
  student_class text,
  score numeric not null default 0,
  total_questions integer not null default 0,
  percentage numeric,
  duration_seconds integer,
  answers_json jsonb,
  submitted_at timestamptz not null default now()
);

create index if not exists idx_exam_results_teacher_submitted
  on public.exam_results (teacher_id, submitted_at desc);

-- Tự cập nhật cột updated_at mỗi khi sửa thông tin giáo viên
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_teachers_updated_at on public.teachers;
create trigger trg_teachers_updated_at
  before update on public.teachers
  for each row
  execute function public.set_updated_at();

-- Bật RLS nhưng không mở quyền public để chỉ API server (sb_secret_...) đọc/ghi được
alter table public.teachers enable row level security;
alter table public.exam_results enable row level security;

-- Teacher Studio edits saved from a read-only host (Vercel cannot write
-- data/exams), keyed `${level}:${examId}`. Readers check this table first.
create table if not exists public.exam_overrides (
  id text primary key,
  level text not null,
  exam_id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_exam_overrides_level_exam
  on public.exam_overrides (level, exam_id);

alter table public.exam_overrides enable row level security;

-- The server uses the service_role key, which needs table privileges for every
-- statement the API can issue (deleting an override needs DELETE as well).
grant select, insert, update, delete on public.exam_overrides to service_role;