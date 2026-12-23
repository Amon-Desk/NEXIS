"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  cardClass,
  focusRingClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/ui/styles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type { TeacherResponse } from "@/lib/types/studio";

type AuthMode = "login" | "register";

const TABS: { mode: AuthMode; label: string }[] = [
  { mode: "login", label: "Đăng nhập" },
  { mode: "register", label: "Đăng ký" },
];

const PIN_PATTERN = /^\d{4}$/;
const FALLBACK_ERROR = "Không thể xác thực. Vui lòng thử lại.";

/** Login / register card for Teacher Studio, switching with two tabs. */
export default function StudioAuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isRegister = mode === "register";

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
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
      setError("Mã PIN phải gồm đúng 4 chữ số.");
      return;
    }
    if (isRegister && !trimmedInvite) {
      setError("Vui lòng nhập mã giới thiệu.");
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
        setError(await readApiError(response, FALLBACK_ERROR));
        return;
      }

      const payload = (await response.json()) as TeacherResponse;
      if (!payload.teacher) {
        setError(FALLBACK_ERROR);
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
    <div className={`${cardClass} space-y-5 p-5 sm:p-6`}>
      <div className="flex gap-2">
        {TABS.map((tab) => {
          const active = tab.mode === mode;
          return (
            <button
              key={tab.mode}
              type="button"
              aria-pressed={active}
              onClick={() => switchMode(tab.mode)}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition ${focusRingClass} ${
                active
                  ? "border-emerald-500 bg-emerald-600 text-white"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {isRegister && (
          <div className="space-y-1.5">
            <label htmlFor="studio-name" className={labelClass}>
              Tên giáo viên
            </label>
            <input
              id="studio-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="studio-email" className={labelClass}>
            Email
          </label>
          <input
            id="studio-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="studio-pin" className={labelClass}>
            Mã PIN (4 số)
          </label>
          <input
            id="studio-pin"
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete={isRegister ? "new-password" : "current-password"}
            maxLength={4}
            placeholder="••••"
            value={pin}
            onChange={(event) =>
              setPin(event.target.value.replace(/\D/g, "").slice(0, 4))
            }
            className={`${inputClass} tracking-[0.4em] placeholder:tracking-normal`}
          />
        </div>

        {isRegister && (
          <div className="space-y-1.5">
            <label htmlFor="studio-invite" className={labelClass}>
              Mã giới thiệu
            </label>
            <input
              id="studio-invite"
              name="inviteCode"
              type="text"
              autoComplete="off"
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value)}
              className={inputClass}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm font-medium text-rose-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={`${primaryButtonClass} w-full`}
        >
          {submitting ? "Đang xử lý..." : isRegister ? "Đăng ký" : "Đăng nhập"}
        </button>
      </form>
    </div>
  );
}
