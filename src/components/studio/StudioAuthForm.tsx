"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useCategoryNav } from "@/components/shared/CategoryContext";
import SlideButton from "@/components/ui/SlideButton";
import SlidingTabs from "@/components/ui/SlidingTabs";
import {
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissPanelClass,
  swissTagMutedClass,
} from "@/components/ui/swissStyles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type { TeacherResponse } from "@/lib/types/studio";

type AuthMode = "login" | "register";

const MODES: readonly { id: AuthMode; label: string }[] = [
  { id: "login", label: "Đăng nhập" },
  { id: "register", label: "Đăng ký" },
];

const PIN_LENGTH = 4;
const EMPTY_PIN: readonly string[] = ["", "", "", ""];
const FALLBACK_ERROR = "Không đăng nhập được. Vui lòng thử lại.";
const PIN_PATTERN = /^\d{4}$/;

/** Crosshair marks pinned to the four corners of the auth card. */
const CORNER_MARKS = [
  "-top-[6px] -left-[5px]",
  "-top-[6px] -right-[5px]",
  "-bottom-[6px] -left-[5px]",
  "-bottom-[6px] -right-[5px]",
];

function CornerMarks() {
  return (
    <>
      {CORNER_MARKS.map((position) => (
        <span
          key={position}
          aria-hidden="true"
          className={`pointer-events-none absolute ${position} font-mono text-[10px] leading-none text-hub-muted/60 select-none`}
        >
          +
        </span>
      ))}
    </>
  );
}

function subscribeQuery(): () => void {
  return () => {};
}

function readDeletedQueryFlag(): boolean {
  return new URLSearchParams(window.location.search).get("deleted") === "1";
}

function getServerDeletedFlag(): boolean {
  return false;
}

/** Login / register card for Teacher Studio: sharp card, 4-box PIN entry. */
export default function StudioAuthForm() {
  const router = useRouter();
  const { mode: workspaceMode } = useCategoryNav();
  const accountDeletedNotice = useSyncExternalStore(
    subscribeQuery,
    readDeletedQueryFlag,
    getServerDeletedFlag,
  );
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pinDigits, setPinDigits] = useState<string[]>([...EMPTY_PIN]);
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pinRefs = useRef<Array<HTMLInputElement | null>>([]);
  const isRegister = mode === "register";
  const pin = pinDigits.join("");

  // The shake is a 200ms one-shot: clear it so the next bad PIN replays it.
  useEffect(() => {
    if (!shake) return;
    const timer = window.setTimeout(() => setShake(false), 220);
    return () => window.clearTimeout(timer);
  }, [shake]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
  }

  /** Invalid PIN: inline message, 200ms shake, focus back on the first box. */
  function rejectPin(message: string) {
    setError(message);
    setShake(true);
    pinRefs.current[0]?.focus();
  }

  function handlePinChange(index: number, raw: string) {
    const typed = raw.replace(/\D/g, "");
    setPinDigits((current) => {
      const next = [...current];
      next[index] = typed.slice(-1);
      return next;
    });
    if (error) setError("");
    if (typed && index < PIN_LENGTH - 1) pinRefs.current[index + 1]?.focus();
  }

  function handlePinKeyDown(
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) {
    const move = (target: number) => {
      event.preventDefault();
      pinRefs.current[target]?.focus();
    };

    if (event.key === "Backspace" && !pinDigits[index] && index > 0) {
      setPinDigits((current) => {
        const next = [...current];
        next[index - 1] = "";
        return next;
      });
      move(index - 1);
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) move(index - 1);
    if (event.key === "ArrowRight" && index < PIN_LENGTH - 1) {
      move(index + 1);
    }
  }

  function handlePinPaste(event: ClipboardEvent<HTMLInputElement>) {
    const digits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, PIN_LENGTH);
    if (!digits) return;
    event.preventDefault();
    setPinDigits(
      Array.from({ length: PIN_LENGTH }, (_, index) => digits[index] ?? ""),
    );
    pinRefs.current[Math.min(digits.length, PIN_LENGTH) - 1]?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedInvite = inviteCode.trim();

    if (isRegister && !trimmedName) {
      setError("Vui lòng nhập tên giáo viên.");
      return;
    }
    if (!trimmedEmail) {
      setError("Vui lòng nhập email.");
      return;
    }
    if (!PIN_PATTERN.test(pin)) {
      rejectPin("Mã PIN phải gồm đúng 4 chữ số.");
      return;
    }
    if (isRegister && !trimmedInvite) {
      setError("Vui lòng nhập mã mời.");
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const response = await fetch(
        isRegister ? "/api/studio/register" : "/api/studio/login",
        jsonRequest(
          "POST",
          isRegister
            ? {
                name: trimmedName,
                email: trimmedEmail,
                pin,
                inviteCode: trimmedInvite,
              }
            : { email: trimmedEmail, pin },
        ),
      );

      if (!response.ok) {
        rejectPin(await readApiError(response, FALLBACK_ERROR));
        return;
      }

      const payload = (await response.json()) as TeacherResponse;
      if (!payload.teacher) {
        rejectPin(FALLBACK_ERROR);
        return;
      }

      router.replace("/studio");
      router.refresh();
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative" data-mode={workspaceMode}>
      <CornerMarks />

      <section className={`${swissPanelClass} p-5 sm:p-6`}>
        <header className="flex items-center justify-between gap-3 border-b border-hub-border pb-4">
          <p
            className={`${swissMonoClass} text-[11px] tracking-[0.18em] text-hub-text`}
          >
            NEXIS <span className="text-hub-accent">{"//"}</span> STUDIO
          </p>
          <span className={swissTagMutedClass}>Giáo viên</span>
        </header>

        <div className="mt-5 space-y-5">
          {accountDeletedNotice && (
            <p
              role="status"
              className="border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[13px] font-medium text-emerald-300"
            >
              Tài khoản của bạn đã được xóa.
            </p>
          )}

          <SlidingTabs
            items={MODES}
            value={mode}
            onChange={switchMode}
            ariaLabel="Chế độ truy cập"
            role="toggle"
            size="md"
            bleed={false}
          />

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {isRegister && (
              <div className="space-y-1.5">
                <label htmlFor="studio-name" className={swissLabelClass}>
                  Tên giáo viên
                </label>
                <input
                  id="studio-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={swissInputClass}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="studio-email" className={swissLabelClass}>
                Email
              </label>
              <input
                id="studio-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={swissInputClass}
              />
            </div>

            <fieldset className="space-y-1.5">
              <legend className={swissLabelClass}>Mã PIN (4 số)</legend>
              <div
                className={`flex items-center gap-2 ${shake ? "studio-shake" : ""}`}
              >
                {pinDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(node) => {
                      pinRefs.current[index] = node;
                    }}
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={1}
                    value={digit}
                    aria-label={`Chữ số PIN thứ ${index + 1}`}
                    onChange={(event) =>
                      handlePinChange(index, event.target.value)
                    }
                    onKeyDown={(event) => handlePinKeyDown(index, event)}
                    onPaste={handlePinPaste}
                    onFocus={(event) => event.currentTarget.select()}
                    className={`h-12 w-12 rounded-[2px] border bg-hub-bg text-center font-mono text-lg leading-none tabular-nums text-hub-text transition-colors duration-150 focus:border-hub-accent focus:outline-none disabled:opacity-50 sm:h-14 sm:w-14 ${
                      error ? "border-rose-500/60" : "border-hub-border"
                    }`}
                  />
                ))}
              </div>
            </fieldset>

            {isRegister && (
              <div className="space-y-1.5">
                <label htmlFor="studio-invite" className={swissLabelClass}>
                  Mã mời
                </label>
                <input
                  id="studio-invite"
                  name="inviteCode"
                  type="text"
                  autoComplete="off"
                  value={inviteCode}
                  onChange={(event) => setInviteCode(event.target.value)}
                  className={swissInputClass}
                />
                <p className="text-[12px] text-hub-muted">
                  Mã mời do quản trị viên NEXIS cấp.
                </p>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[13px] leading-snug text-rose-300"
              >
                {error}
              </p>
            )}

            <SlideButton
              type="submit"
              variant="primary"
              size="md"
              disabled={submitting}
              arrow={submitting ? "none" : "right"}
              className="w-full justify-between"
            >
              {submitting
                ? "Đang xử lý…"
                : isRegister
                  ? "Tạo tài khoản"
                  : "Đăng nhập"}
            </SlideButton>

            <p className="font-mono text-[10px] leading-relaxed tracking-[0.1em] text-hub-muted uppercase">
              {isRegister
                ? "PIN 4 số dùng để đăng nhập lại trên thiết bị khác."
                : "Quên PIN? Liên hệ quản trị viên NEXIS để cấp lại."}
            </p>
          </form>
        </div>
      </section>
    </div>
  );
}

