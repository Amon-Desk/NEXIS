"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CheckIcon,
  CopyIcon,
  PencilIcon,
  RefreshIcon,
} from "@/components/studio/StudioAccountIcons";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissSubPanelClass,
} from "@/components/ui/swissStyles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type {
  CodeCheckResponse,
  TeacherProfile,
  TeacherResponse,
} from "@/lib/types/studio";

const CODE_REGEX = /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{5}$/;
const PIN_REGEX = /^\d{4}$/;

export interface AccountFocusRequest {
  field: "name" | "code";
  seq: number;
}

interface StudioAccountProfilePanelProps {
  teacher: TeacherProfile;
  focusRequest?: AccountFocusRequest | null;
  onUpdated: (teacher: TeacherProfile) => void;
}

export default function StudioAccountProfilePanel({
  teacher,
  focusRequest,
  onUpdated,
}: StudioAccountProfilePanelProps) {
  // Display name editing state
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(teacher.name);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameError, setNameError] = useState("");
  const [nameNotice, setNameNotice] = useState("");
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  // Email editing state
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState("");
  const [emailPin, setEmailPin] = useState("");
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailError, setEmailError] = useState("");

  // Submission code editing state
  const [editingCode, setEditingCode] = useState(false);
  const [codeDraft, setCodeDraft] = useState(teacher.report_code);
  const [codeSaving, setCodeSaving] = useState(false);
  const [codeGenerating, setCodeGenerating] = useState(false);
  const [codeChecking, setCodeChecking] = useState(false);
  const [asyncCodeCheck, setAsyncCodeCheck] = useState<{
    code: string;
    result: CodeCheckResponse;
  } | null>(null);
  const [codeError, setCodeError] = useState("");
  const [codeNotice, setCodeNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  // Track last handled quick-edit focus request using React's render-time state sync.
  const [handledFocusSeq, setHandledFocusSeq] = useState(0);
  if (focusRequest && focusRequest.seq !== handledFocusSeq) {
    setHandledFocusSeq(focusRequest.seq);
    if (focusRequest.field === "name") {
      setNameDraft(teacher.name);
      setNameError("");
      setNameNotice("");
      setEditingName(true);
    } else if (focusRequest.field === "code") {
      setCodeDraft(teacher.report_code);
      setCodeError("");
      setCodeNotice("");
      setAsyncCodeCheck(null);
      setEditingCode(true);
    }
  }

  // Focus the input after quick-edit opens the corresponding form.
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.field === "name") {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    } else if (focusRequest.field === "code") {
      codeInputRef.current?.focus();
      codeInputRef.current?.select();
    }
  }, [focusRequest]);

  // Derive synchronous format validation without touching state in an effect.
  const normalizedDraft = codeDraft.toUpperCase();
  let syncCodeCheck: CodeCheckResponse | null = null;
  let shouldServerCheck = false;
  if (editingCode && normalizedDraft) {
    if (/\s/.test(normalizedDraft) || /[^A-Z0-9]/.test(normalizedDraft)) {
      syncCodeCheck = {
        normalized: normalizedDraft,
        valid: false,
        available: false,
        message: "Không được chứa khoảng trắng hoặc ký tự đặc biệt.",
      };
    } else if (normalizedDraft.length < 5) {
      syncCodeCheck = {
        normalized: normalizedDraft,
        valid: false,
        available: false,
        message: `Cần đúng 5 ký tự (hiện tại ${normalizedDraft.length}/5).`,
      };
    } else if (!CODE_REGEX.test(normalizedDraft)) {
      syncCodeCheck = {
        normalized: normalizedDraft,
        valid: false,
        available: false,
        message:
          "Mã nộp bài phải có ít nhất 1 chữ cái (A–Z) và 1 chữ số (0–9).",
      };
    } else if (normalizedDraft === teacher.report_code) {
      syncCodeCheck = {
        normalized: normalizedDraft,
        valid: true,
        available: true,
        isCurrent: true,
        message: "Đây là mã nộp bài hiện tại của bạn.",
      };
    } else {
      shouldServerCheck = true;
    }
  }

  const codeCheck: CodeCheckResponse | null =
    syncCodeCheck ??
    (shouldServerCheck && asyncCodeCheck?.code === normalizedDraft
      ? asyncCodeCheck.result
      : null);

  // Live server availability check while editing a valid new 5-char code.
  useEffect(() => {
    if (!shouldServerCheck) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCodeChecking(true);
      try {
        const res = await fetch(
          `/api/studio/account/code/check?code=${encodeURIComponent(normalizedDraft)}`,
          { cache: "no-store" },
        );
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as CodeCheckResponse;
        if (!cancelled) {
          setAsyncCodeCheck({ code: normalizedDraft, result: payload });
        }
      } catch {
        // Ignore transient network errors during live check; server validates on save.
      } finally {
        if (!cancelled) setCodeChecking(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [shouldServerCheck, normalizedDraft]);

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(teacher.report_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-secure context.
    }
  }

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nameSaving) return;
    setNameError("");
    setNameNotice("");

    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError("Vui lòng nhập tên giáo viên.");
      return;
    }
    if (trimmed.length > 120) {
      setNameError("Tên giáo viên tối đa 120 ký tự.");
      return;
    }

    setNameSaving(true);
    try {
      const response = await fetch(
        "/api/studio/me",
        jsonRequest("PATCH", { name: trimmed }),
      );
      if (!response.ok) {
        setNameError(
          await readApiError(response, "Không lưu được tên giáo viên."),
        );
        return;
      }
      const payload = (await response.json()) as TeacherResponse;
      onUpdated(payload.teacher);
      setNameDraft(payload.teacher.name);
      setEditingName(false);
      setNameNotice("Đã cập nhật tên giáo viên.");
    } catch {
      setNameError(STUDIO_NETWORK_ERROR);
    } finally {
      setNameSaving(false);
    }
  }

  async function handleRequestEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailSaving) return;
    setEmailError("");

    const nextEmail = emailDraft.trim().toLowerCase();
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
      setEmailError("Vui lòng nhập địa chỉ email mới hợp lệ.");
      return;
    }
    if (!PIN_REGEX.test(emailPin)) {
      setEmailError("Vui lòng nhập mã PIN hiện tại (4 chữ số) để xác thực.");
      return;
    }

    setEmailSaving(true);
    try {
      const response = await fetch(
        "/api/studio/account/email",
        jsonRequest("POST", { newEmail: nextEmail, currentPin: emailPin }),
      );
      const message = await readApiError(
        response,
        "Không thể đổi email đăng nhập lúc này.",
      );
      if (!response.ok) {
        setEmailError(message);
        return;
      }
      setEditingEmail(false);
      setEmailDraft("");
      setEmailPin("");
    } catch {
      setEmailError(STUDIO_NETWORK_ERROR);
    } finally {
      setEmailSaving(false);
    }
  }

  async function handleGenerateCode() {
    if (codeGenerating) return;
    setCodeError("");
    setCodeGenerating(true);
    try {
      const response = await fetch("/api/studio/account/code/generate", {
        method: "POST",
      });
      if (!response.ok) {
        setCodeError(
          await readApiError(response, "Không tạo được mã nộp bài ngẫu nhiên."),
        );
        return;
      }
      const payload = (await response.json()) as { code?: string };
      if (payload.code) {
        setCodeDraft(payload.code);
      }
    } catch {
      setCodeError(STUDIO_NETWORK_ERROR);
    } finally {
      setCodeGenerating(false);
    }
  }

  async function handleSaveCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (codeSaving) return;
    setCodeError("");
    setCodeNotice("");

    const normalized = codeDraft.toUpperCase();
    if (!CODE_REGEX.test(normalized)) {
      setCodeError(
        "Mã nộp bài phải gồm đúng 5 ký tự (A–Z, 0–9), có ít nhất 1 chữ cái và 1 chữ số.",
      );
      return;
    }

    if (normalized === teacher.report_code) {
      setEditingCode(false);
      return;
    }

    setCodeSaving(true);
    try {
      const response = await fetch(
        "/api/studio/me",
        jsonRequest("PATCH", { reportCode: normalized }),
      );
      if (!response.ok) {
        setCodeError(
          await readApiError(response, "Không lưu được mã nộp bài."),
        );
        return;
      }
      const payload = (await response.json()) as TeacherResponse;
      onUpdated(payload.teacher);
      setCodeDraft(payload.teacher.report_code);
      setEditingCode(false);
      setAsyncCodeCheck(null);
      setCodeNotice("Đã cập nhật mã nộp bài mới.");
    } catch {
      setCodeError(STUDIO_NETWORK_ERROR);
    } finally {
      setCodeSaving(false);
    }
  }

  return (
    <section className={`${swissCardClass} space-y-5`}>
      <header className="space-y-1 border-b border-hub-border pb-3">
        <p
          className={`${swissMonoClass} text-[10px] tracking-[0.16em] text-hub-accent`}
        >
          01 · Hồ sơ giáo viên
        </p>
        <h2 className="text-base font-semibold tracking-tight text-hub-text">
          Thông tin cá nhân
        </h2>
      </header>

      <div className="divide-y divide-hub-border">
        {/* 1. Display Name */}
        <div className="space-y-3 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className={swissLabelClass}>Tên giáo viên</p>
              {!editingName && (
                <p className="text-sm font-medium text-hub-text">
                  {teacher.name}
                </p>
              )}
            </div>
            {!editingName && (
              <button
                type="button"
                onClick={() => {
                  setNameDraft(teacher.name);
                  setNameError("");
                  setNameNotice("");
                  setEditingName(true);
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] tracking-[0.1em] text-hub-muted uppercase transition-colors hover:border-hub-accent hover:text-hub-text ${swissFocusRing}`}
              >
                <PencilIcon className="h-3.5 w-3.5" />
                Chỉnh sửa
              </button>
            )}
          </div>

          {editingName && (
            <form onSubmit={handleSaveName} noValidate className="space-y-3">
              <input
                ref={nameInputRef}
                type="text"
                autoComplete="name"
                value={nameDraft}
                onChange={(event) => {
                  setNameDraft(event.target.value);
                  if (nameError) setNameError("");
                }}
                aria-label="Tên giáo viên"
                className={swissInputClass}
              />
              {nameError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {nameError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <SlideButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  arrow="none"
                  disabled={nameSaving}
                >
                  {nameSaving ? "Đang lưu…" : "Lưu tên"}
                </SlideButton>
                <SlideButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  arrow="none"
                  disabled={nameSaving}
                  onClick={() => {
                    setEditingName(false);
                    setNameDraft(teacher.name);
                    setNameError("");
                  }}
                >
                  Hủy
                </SlideButton>
              </div>
            </form>
          )}

          {nameNotice && (
            <p role="status" className="text-xs font-medium text-emerald-400">
              {nameNotice}
            </p>
          )}
        </div>

        {/* 2. Login Email */}
        <div className="space-y-3 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className={swissLabelClass}>Email đăng nhập</p>
              <p className="truncate font-mono text-sm text-hub-text">
                {teacher.email}
              </p>
            </div>
            {!editingEmail && (
              <button
                type="button"
                onClick={() => {
                  setEmailDraft("");
                  setEmailPin("");
                  setEmailError("");
                  setEditingEmail(true);
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] tracking-[0.1em] text-hub-muted uppercase transition-colors hover:border-hub-accent hover:text-hub-text ${swissFocusRing}`}
              >
                <PencilIcon className="h-3.5 w-3.5" />
                Đổi email
              </button>
            )}
          </div>

          {editingEmail && (
            <form
              onSubmit={handleRequestEmailChange}
              noValidate
              className={`${swissSubPanelClass} space-y-3`}
            >
              <p className="text-xs leading-relaxed text-amber-300">
                Đổi email đăng nhập yêu cầu xác thực mã PIN hiện tại và xác minh
                hộp thư mới. Hiện tại môi trường này chưa cấu hình dịch vụ gửi
                email xác minh nên thay đổi sẽ không được áp dụng tự động.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="account-new-email" className={swissLabelClass}>
                    Email mới
                  </label>
                  <input
                    id="account-new-email"
                    type="email"
                    autoComplete="email"
                    value={emailDraft}
                    onChange={(event) => {
                      setEmailDraft(event.target.value);
                      if (emailError) setEmailError("");
                    }}
                    className={swissInputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="account-email-pin" className={swissLabelClass}>
                    Mã PIN hiện tại (4 số)
                  </label>
                  <input
                    id="account-email-pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete="current-password"
                    maxLength={4}
                    value={emailPin}
                    onChange={(event) => {
                      setEmailPin(event.target.value.replace(/\D/g, "").slice(0, 4));
                      if (emailError) setEmailError("");
                    }}
                    className={`${swissInputClass} font-mono tracking-[0.25em]`}
                  />
                </div>
              </div>

              {emailError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {emailError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <SlideButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  arrow="none"
                  disabled={emailSaving}
                >
                  {emailSaving ? "Đang gửi yêu cầu…" : "Gửi xác minh email"}
                </SlideButton>
                <SlideButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  arrow="none"
                  disabled={emailSaving}
                  onClick={() => {
                    setEditingEmail(false);
                    setEmailDraft("");
                    setEmailPin("");
                    setEmailError("");
                  }}
                >
                  Hủy
                </SlideButton>
              </div>
            </form>
          )}
        </div>

        {/* 3. Submission Code */}
        <div className="space-y-3 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className={swissLabelClass}>Mã nộp bài</p>
              {!editingCode && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-semibold tracking-[0.2em] text-hub-accent tabular-nums">
                    {teacher.report_code}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    aria-label="Sao chép mã nộp bài"
                    title="Sao chép mã nộp bài"
                    className={`inline-flex h-7 items-center gap-1 rounded-[2px] border border-hub-border bg-hub-bg px-2 font-mono text-[10px] tracking-[0.1em] text-hub-muted uppercase transition-colors hover:border-hub-accent hover:text-hub-text ${swissFocusRing}`}
                  >
                    {copied ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Đã chép</span>
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3.5 w-3.5" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {!editingCode && (
              <button
                type="button"
                onClick={() => {
                  setCodeDraft(teacher.report_code);
                  setCodeError("");
                  setCodeNotice("");
                  setAsyncCodeCheck(null);
                  setEditingCode(true);
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] tracking-[0.1em] text-hub-muted uppercase transition-colors hover:border-hub-accent hover:text-hub-text ${swissFocusRing}`}
              >
                <PencilIcon className="h-3.5 w-3.5" />
                Đổi mã
              </button>
            )}
          </div>

          {editingCode && (
            <form
              onSubmit={handleSaveCode}
              noValidate
              className={`${swissSubPanelClass} space-y-3`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  ref={codeInputRef}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={5}
                  value={codeDraft}
                  onChange={(event) => {
                    setCodeDraft(event.target.value.toUpperCase().slice(0, 5));
                    if (codeError) setCodeError("");
                  }}
                  aria-label="Mã nộp bài (5 ký tự)"
                  placeholder="VD: AMO27"
                  className={`${swissInputClass} max-w-[200px] font-mono tracking-[0.26em] uppercase`}
                />

                <button
                  type="button"
                  disabled={codeGenerating || codeSaving}
                  onClick={handleGenerateCode}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[2px] border border-hub-border bg-hub-surface px-3 font-mono text-[11px] tracking-[0.1em] text-hub-text uppercase transition-colors hover:border-hub-accent disabled:opacity-50 ${swissFocusRing}`}
                >
                  <RefreshIcon className="h-3.5 w-3.5" />
                  {codeGenerating ? "Đang tạo…" : "Tạo mã ngẫu nhiên"}
                </button>
              </div>

              {codeChecking ? (
                <p className="font-mono text-[11px] text-hub-muted">
                  Đang kiểm tra tính khả dụng…
                </p>
              ) : codeCheck ? (
                <p
                  className={`text-xs font-medium ${
                    codeCheck.valid && codeCheck.available
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {codeCheck.message}
                </p>
              ) : null}

              <p className="border-l-2 border-amber-400/60 pl-2.5 text-xs leading-relaxed text-hub-muted">
                Lưu ý: Sau khi đổi mã nộp bài, học sinh cần sử dụng mã mới cho
                các lượt nộp bài tiếp theo. Các bài thi đang diễn ra và kết quả
                cũ vẫn được liên kết chính xác với tài khoản của bạn.
              </p>

              {codeError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {codeError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <SlideButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  arrow="none"
                  disabled={
                    codeSaving ||
                    codeChecking ||
                    !CODE_REGEX.test(codeDraft.toUpperCase()) ||
                    (codeCheck !== null && !codeCheck.available)
                  }
                >
                  {codeSaving ? "Đang lưu…" : "Lưu mã nộp bài"}
                </SlideButton>
                <SlideButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  arrow="none"
                  disabled={codeSaving}
                  onClick={() => {
                    setEditingCode(false);
                    setCodeDraft(teacher.report_code);
                    setAsyncCodeCheck(null);
                    setCodeError("");
                  }}
                >
                  Hủy
                </SlideButton>
              </div>
            </form>
          )}

          {codeNotice && (
            <p role="status" className="text-xs font-medium text-emerald-400">
              {codeNotice}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
