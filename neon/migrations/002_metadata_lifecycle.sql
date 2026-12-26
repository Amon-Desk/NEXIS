-- ============================================================================
-- NEXIS Modular Exam Architecture — Metadata Lifecycle & Revision Tracking
-- Migration: 002_metadata_lifecycle
-- Non-destructive, idempotent upgrade to Migration 001.
-- ============================================================================

-- 1. Expand audit_status states to: unclassified, classified, needs_review, verified
ALTER TABLE part_modules
  DROP CONSTRAINT IF EXISTS part_modules_audit_status_check;

ALTER TABLE part_modules
  ADD CONSTRAINT part_modules_audit_status_check
  CHECK (audit_status IN ('unclassified', 'classified', 'needs_review', 'verified', 'auto_tagged'));

ALTER TABLE question_bank
  DROP CONSTRAINT IF EXISTS question_bank_audit_status_check;

ALTER TABLE question_bank
  ADD CONSTRAINT question_bank_audit_status_check
  CHECK (audit_status IN ('unclassified', 'classified', 'needs_review', 'verified', 'auto_tagged'));

-- Migrate any legacy 'auto_tagged' rows to 'classified' non-destructively.
UPDATE part_modules SET audit_status = 'classified' WHERE audit_status = 'auto_tagged';
UPDATE question_bank SET audit_status = 'classified' WHERE audit_status = 'auto_tagged';

-- 2. Track verification provenance and source-revision staleness
ALTER TABLE part_modules
  ADD COLUMN IF NOT EXISTS verified_by TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS stale BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE question_bank
  ADD COLUMN IF NOT EXISTS verified_by TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS stale BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Blueprint generation readiness flag
ALTER TABLE exam_blueprints
  ADD COLUMN IF NOT EXISTS enabled_for_generation BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO nexis_schema_migrations (version, description)
VALUES (
  '002_metadata_lifecycle',
  'Adds unclassified/classified/needs_review/verified lifecycle states, staleness tracking, and blueprint readiness flag.'
)
ON CONFLICT (version) DO NOTHING;
