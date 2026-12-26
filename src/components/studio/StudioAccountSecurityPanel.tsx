"use client";

import { useState, type FormEvent } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
} from "@/components/ui/swissStyles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type { TeacherProfile } from "@/lib/types/studio";

const PIN_REGEX = /^\d{4}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface StudioAccountSecurityPanelProps {
  teacher: TeacherProfile;
  onUpdated: (teacher: TeacherProfile) => void;
}

export default function StudioAccountSecurityPanel({
  teacher,
  onUpdated,
}: StudioAccountSecurityPanelProps) {
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [newEmail, setNewEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [emailPin, setEmailPin] = useState("");
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailNotice, setEmailNotice] = useState("");

  async function handlePinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError("");
    setNotice("");

    if (!PIN_REGEX.test(currentPin)) {
      setError("Mã PIN hiện tại phải gồm đúng 4 chữ số.");
      return;
    }
    if (!PIN_REGEX.test(newPin)) {
      setError("Mã PIN mới phải gồm đúng 4 chữ số.");
      return;
    }
    if (newPin !== confirmPin) {
      setError("Xác nhận mã PIN mới không khớp.");
      return;
    }
    if (newPin === currentPin) {
      setError("Mã PIN mới phải khác mã PIN hiện tại.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        "/api/studio/account/pin",
        jsonRequest("POST", { currentPin, newPin, confirmPin }),
      );
      if (!response.ok) {
        setError(await readApiError(response, "Không đổi được mã PIN."));
        return;
      }

      const payload = (await response.json()) as {
        teacher?: TeacherProfile;
        message?: string;
      };
      if (payload.teacher) onUpdated(payload.teacher);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      setNotice(payload.message ?? "Đã đổi mã PIN thành công.");
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailSaving) return;

    setEmailError("");
    setEmailNotice("");

    const normalizedNew = newEmail.trim().toLowerCase();
    const normalizedConfirm = confirmEmail.trim().toLowerCase();

    if (!EMAIL_REGEX.test(normalizedNew)) {
      setEmailError("Địa chỉ email mới không hợp lệ.");
      return;
    }
    if (normalizedNew === teacher.email.toLowerCase()) {
      setEmailError("Email mới trùng với email đăng nhập hiện tại.");
      return;
    }
    if (normalizedConfirm !== normalizedNew) {
      setEmailError("Xác nhận email mới không khớp.");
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
        jsonRequest("POST", {
          newEmail: normalizedNew,
          confirmEmail: normalizedConfirm,
          currentPin: emailPin,
        }),
      );
      if (!response.ok) {
        setEmailError(
          await readApiError(response, "Không đổi được email đăng nhập."),
        );
        return;
      }

      const payload = (await response.json()) as {
        teacher?: TeacherProfile;
        message?: string;
      };
      if (payload.teacher) onUpdated(payload.teacher);
      setNewEmail("");
      setConfirmEmail("");
      setEmailPin("");
      setEmailNotice(payload.message ?? "Đã đổi email đăng nhập thành công.");
    } catch {
      setEmailError(STUDIO_NETWORK_ERROR);
    } finally {
      setEmailSaving(false);
    }
  }

  return (
    <section className={`${swissCardClass} space-y-5`}>
      <header className="space-y-1 border-b border-hub-border pb-3">
        <p
          className={`${swissMonoClass} text-[10px] tracking-[0.16em] text-hub-accent`}
        >
          02 · Xác thực &amp; Quyền truy cập
        </p>
        <h2 className="text-base font-semibold tracking-tight text-hub-text">
          Bảo mật
        </h2>
      </header>

      <form onSubmit={handlePinSubmit} noValidate className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-medium text-hub-text">
            Đổi mã PIN đăng nhập
          </h3>
          <p className="text-xs text-hub-muted">
            Mã PIN gồm 4 chữ số. Khi đổi thành công, các phiên đăng nhập trên
            thiết bị khác sẽ tự động đăng xuất.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="sec-current-pin" className={swissLabelClass}>
              Mã PIN hiện tại
            </label>
            <input
              id="sec-current-pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={4}
              value={currentPin}
              onChange={(event) => {
                setCurrentPin(event.target.value.replace(/\D/g, "").slice(0, 4));
                if (error) setError("");
              }}
              className={`${swissInputClass} font-mono tracking-[0.3em]`}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sec-new-pin" className={swissLabelClass}>
              Mã PIN mới
            </label>
            <input
              id="sec-new-pin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              value={newPin}
              onChange={(event) => {
                setNewPin(event.target.value.replace(/\D/g, "").slice(0, 4));
                if (error) setError("");
              }}
              className={`${swissInputClass} font-mono tracking-[0.3em]`}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sec-confirm-pin" className={swissLabelClass}>
              Xác nhận PIN mới
            </label>
            <input
              id="sec-confirm-pin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              value={confirmPin}
              onChange={(event) => {
                setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4));
                if (error) setError("");
              }}
              className={`${swissInputClass} font-mono tracking-[0.3em]`}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-xs font-medium text-emerald-400">
            {notice}
          </p>
        )}

        <SlideButton
          type="submit"
          variant="primary"
          size="sm"
          arrow="none"
          disabled={saving}
        >
          {saving ? "Đang cập nhật…" : "Cập nhật mã PIN"}
        </SlideButton>
      </form>

      <form
        onSubmit={handleEmailSubmit}
        noValidate
        className="space-y-4 border-t border-hub-border pt-5"
      >
        <div className="space-y-1">
          <h3 className="text-sm font-medium text-hub-text">
            Đổi email đăng nhập
          </h3>
          <p className="text-xs text-hub-muted">
            Email hiện tại:{" "}
            <span className="font-mono text-hub-text">{teacher.email}</span>.
            Khi đổi thành công, các phiên đăng nhập trên thiết bị khác sẽ tự
            động đăng xuất.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="sec-new-email" className={swissLabelClass}>
              Email mới
            </label>
            <input
              id="sec-new-email"
              type="email"
              autoComplete="email"
              placeholder="ten@gmail.com"
              value={newEmail}
              onChange={(event) => {
                setNewEmail(event.target.value);
                if (emailError) setEmailError("");
              }}
              className={swissInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sec-confirm-email" className={swissLabelClass}>
              Xác nhận email mới
            </label>
            <input
              id="sec-confirm-email"
              type="email"
              autoComplete="email"
              placeholder="Nhập lại email mới"
              value={confirmEmail}
              onChange={(event) => {
                setConfirmEmail(event.target.value);
                if (emailError) setEmailError("");
              }}
              className={swissInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sec-email-pin" className={swissLabelClass}>
              Mã PIN hiện tại
            </label>
            <input
              id="sec-email-pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={4}
              value={emailPin}
              onChange={(event) => {
                setEmailPin(event.target.value.replace(/\D/g, "").slice(0, 4));
                if (emailError) setEmailError("");
              }}
              className={`${swissInputClass} font-mono tracking-[0.3em]`}
            />
          </div>
        </div>

        {emailError && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {emailError}
          </p>
        )}
        {emailNotice && (
          <p role="status" className="text-xs font-medium text-emerald-400">
            {emailNotice}
          </p>
        )}

        <SlideButton
          type="submit"
          variant="primary"
          size="sm"
          arrow="none"
          disabled={emailSaving}
        >
          {emailSaving ? "Đang cập nhật…" : "Cập nhật email"}
        </SlideButton>
      </form>
    </section>
  );
}
