import type {
  CertificateLevelId,
  LevelId,
  WorkspaceMode,
} from "@/types/exam";

export interface WorkspaceModeOption {
  id: WorkspaceMode;
  label: string;
}

export interface CertificateLevelOption {
  id: CertificateLevelId;
  label: string;
}

/** Two-option top-level workspace modes shared by Hub and Studio. */
export const WORKSPACE_MODES: readonly WorkspaceModeOption[] = [
  { id: "exam", label: "Thi thử" },
  { id: "vocabulary", label: "Học từ vựng" },
];

/** Ordered certificate levels shown in the Certificate switcher. */
export const CERTIFICATE_LEVELS: readonly CertificateLevelOption[] = [
  { id: "starters", label: "Starters" },
  { id: "movers", label: "Movers" },
  { id: "flyers", label: "Flyers" },
  { id: "ket", label: "KET" },
  { id: "pet", label: "PET" },
  { id: "ielts", label: "IELTS" },
];

const CERT_LEVEL_SET: ReadonlySet<string> = new Set(
  CERTIFICATE_LEVELS.map((l) => l.id),
);

export function isWorkspaceMode(value: unknown): value is WorkspaceMode {
  return value === "exam" || value === "vocabulary";
}

export function isCertificateLevelId(
  value: unknown,
): value is CertificateLevelId {
  return typeof value === "string" && CERT_LEVEL_SET.has(value);
}

export function isLevelId(value: unknown): value is LevelId {
  return isCertificateLevelId(value);
}

export function getCertificateLabel(level: CertificateLevelId): string {
  return CERTIFICATE_LEVELS.find((l) => l.id === level)?.label ?? level;
}
