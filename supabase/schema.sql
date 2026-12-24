create extension if not exists pgcrypto;

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  pin_hash text not null,
  report_code text not null unique,
  sheets_webhook_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teachers_report_code_format check (
    report_code ~ '^[A-Z0-9]{3}$'
  ),
  constraint teachers_name_not_empty check (
    char_length(btrim(name)) > 0
  )
);

create index if not exists idx_teachers_name_lower
  on public.teachers (lower(btrim(name)));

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