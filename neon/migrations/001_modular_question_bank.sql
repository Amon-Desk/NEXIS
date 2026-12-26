-- ============================================================================
-- NEXIS Modular Exam Architecture & Question Bank — Initial Neon Migration
-- Migration: 001_modular_question_bank
-- Non-destructive, idempotent schema creation for Neon PostgreSQL.
--
-- Scope:
--   - Controlled taxonomy (`taxonomy_nodes`)
--   - Source exam registry & versions (`exam_sources`)
--   - Reusable Part Modules (`part_modules`)
--   - Unified Question Bank (`question_bank`)
--   - Exam Blueprints (`exam_blueprints`)
--   - Immutable Generated Exam Instances (`generated_exam_instances`)
--   - Metadata Audit & Validation Log (`metadata_audit_log`)
--
-- Teacher accounts, sessions, Google Sheets config, and historical student
-- submissions remain in Supabase. Never duplicate those tables here.
-- ============================================================================

CREATE TABLE IF NOT EXISTS nexis_schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT NOT NULL
);

-- 1. Controlled Taxonomy
CREATE TABLE IF NOT EXISTS taxonomy_nodes (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL CHECK (
    domain IN (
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
  parent_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE RESTRICT,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_taxonomy_nodes_domain
  ON taxonomy_nodes (domain);

-- 2. Source Exam References & Versions (JSON remains authoritative for content)
CREATE TABLE IF NOT EXISTS exam_sources (
  source_key TEXT PRIMARY KEY, -- `${level}:${exam_id}`
  level TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('certificate', 'school')),
  grade SMALLINT CHECK (grade IS NULL OR (grade BETWEEN 1 AND 12)),
  semester SMALLINT CHECK (semester IS NULL OR semester IN (1, 2)),
  origin TEXT NOT NULL CHECK (origin IN ('bundled', 'override')),
  title TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  schema_version INTEGER,
  indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (level, exam_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_sources_scope
  ON exam_sources (category, level, grade, semester);

-- 3. Reusable Part Modules (Atomic & Composable)
CREATE TABLE IF NOT EXISTS part_modules (
  module_id TEXT PRIMARY KEY, -- `${level}:${exam_id}:${part_id}`
  source_key TEXT NOT NULL REFERENCES exam_sources(source_key) ON DELETE CASCADE,
  level TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  part_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('certificate', 'school')),
  grade SMALLINT CHECK (grade IS NULL OR (grade BETWEEN 1 AND 12)),
  semester SMALLINT CHECK (semester IS NULL OR semester IN (1, 2)),
  title TEXT NOT NULL,
  instruction_fingerprint TEXT NOT NULL,
  layout TEXT NOT NULL,
  option_style TEXT,
  question_types TEXT[] NOT NULL DEFAULT '{}',
  question_count INTEGER NOT NULL CHECK (question_count >= 0),
  total_points NUMERIC(8, 2) NOT NULL CHECK (total_points >= 0),
  composition_mode TEXT NOT NULL CHECK (composition_mode IN ('atomic', 'composable')),
  compatibility_key TEXT,
  dependency_bundle_key TEXT,
  canonical_part_type TEXT,
  media_dependencies JSONB NOT NULL DEFAULT '{}'::jsonb,
  taxonomy_tags TEXT[] NOT NULL DEFAULT '{}',
  metadata_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  audit_status TEXT NOT NULL DEFAULT 'auto_tagged'
    CHECK (audit_status IN ('auto_tagged', 'needs_review', 'verified')),
  audit_notes TEXT[] NOT NULL DEFAULT '{}',
  source_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_part_modules_lookup
  ON part_modules (category, level, composition_mode, canonical_part_type);

CREATE INDEX IF NOT EXISTS idx_part_modules_compat
  ON part_modules (compatibility_key)
  WHERE compatibility_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_part_modules_tags
  ON part_modules USING GIN (taxonomy_tags);

-- 4. Unified Question Bank (References source JSON; no content duplication)
CREATE TABLE IF NOT EXISTS question_bank (
  bank_id TEXT PRIMARY KEY, -- `${level}:${exam_id}:${part_id}:${question_id}`
  module_id TEXT NOT NULL REFERENCES part_modules(module_id) ON DELETE CASCADE,
  source_key TEXT NOT NULL REFERENCES exam_sources(source_key) ON DELETE CASCADE,
  level TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  part_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('certificate', 'school')),
  grade SMALLINT CHECK (grade IS NULL OR (grade BETWEEN 1 AND 12)),
  semester SMALLINT CHECK (semester IS NULL OR semester IN (1, 2)),
  question_type TEXT NOT NULL,
  points NUMERIC(8, 2) NOT NULL DEFAULT 1,
  composition_mode TEXT NOT NULL CHECK (composition_mode IN ('atomic', 'composable')),
  compatibility_key TEXT,
  skill TEXT NOT NULL,
  taxonomy_tags TEXT[] NOT NULL DEFAULT '{}',
  difficulty TEXT NOT NULL DEFAULT 'unclassified'
    CHECK (difficulty IN ('easy', 'medium', 'hard', 'unclassified')),
  media_dependencies JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  audit_status TEXT NOT NULL DEFAULT 'auto_tagged'
    CHECK (audit_status IN ('auto_tagged', 'needs_review', 'verified')),
  audit_notes TEXT[] NOT NULL DEFAULT '{}',
  source_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_question_bank_scope
  ON question_bank (category, level, grade, semester, composition_mode);

CREATE INDEX IF NOT EXISTS idx_question_bank_compat
  ON question_bank (compatibility_key, difficulty)
  WHERE compatibility_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_question_bank_tags
  ON question_bank USING GIN (taxonomy_tags);

-- 5. Exam Blueprints
CREATE TABLE IF NOT EXISTS exam_blueprints (
  blueprint_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('certificate', 'school')),
  level TEXT NOT NULL,
  grade SMALLINT CHECK (grade IS NULL OR (grade BETWEEN 1 AND 12)),
  semester SMALLINT CHECK (semester IS NULL OR semester IN (1, 2)),
  curriculum TEXT,
  duration_min INTEGER NOT NULL CHECK (duration_min > 0),
  rules JSONB NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blueprint_id, version)
);

-- 6. Immutable Generated Exam Instances
--    Stores the resolved ExamData snapshot so historical generated exams remain
--    reproducible even if source JSONs evolve later.
CREATE TABLE IF NOT EXISTS generated_exam_instances (
  generated_id TEXT PRIMARY KEY,
  level TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('certificate', 'school')),
  blueprint_id TEXT NOT NULL,
  blueprint_version INTEGER NOT NULL,
  provenance JSONB NOT NULL,
  resolved_exam JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (blueprint_id, blueprint_version)
    REFERENCES exam_blueprints (blueprint_id, version)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_generated_exams_lookup
  ON generated_exam_instances (level, generated_id);

-- 7. Metadata Audit & Validation Log
CREATE TABLE IF NOT EXISTS metadata_audit_log (
  id BIGSERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('exam_source', 'part_module', 'question_bank', 'blueprint')),
  entity_id TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_metadata_audit_entity
  ON metadata_audit_log (entity_type, entity_id, created_at DESC);

INSERT INTO nexis_schema_migrations (version, description)
VALUES (
  '001_modular_question_bank',
  'Initial Neon schema for Question Bank, Part Modules, Controlled Taxonomy, Blueprints, and Generated Exams.'
)
ON CONFLICT (version) DO NOTHING;
