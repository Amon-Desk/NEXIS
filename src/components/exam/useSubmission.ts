"use client";

import { useCallback, useRef, useState } from "react";
import {
  submitOfficialResult,
  type OfficialSubmitInput,
  type SubmitStatus,
} from "@/lib/submit";
import type { VerifiedRankedResult } from "@/lib/types/studio";

export interface UseSubmissionResult {
  submitStatus: SubmitStatus;
  /** Message returned by the API for the current status, when present. */
  submitMessage: string | null;
  /** Server-verified score & eligibility for Ranked Test submissions. */
  verifiedResult: VerifiedRankedResult | null;
  send: (input: OfficialSubmitInput) => Promise<void>;
  retry: () => void;
  reset: () => void;
}

/** Sends an official exam result to Teacher Studio and tracks its status. */
export function useSubmission(): UseSubmissionResult {
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>("idle");
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [verifiedResult, setVerifiedResult] =
    useState<VerifiedRankedResult | null>(null);
  const inputRef = useRef<OfficialSubmitInput | null>(null);

  const send = useCallback(async (input: OfficialSubmitInput) => {
    inputRef.current = input;
    setSubmitMessage(null);
    setVerifiedResult(null);
    setSubmitStatus("sending");

    const outcome = await submitOfficialResult(input);
    setSubmitStatus(outcome.status);
    setSubmitMessage(outcome.message ?? null);
    setVerifiedResult(outcome.verifiedResult ?? null);
  }, []);

  const retry = useCallback(() => {
    const input = inputRef.current;
    if (input) void send(input);
  }, [send]);

  const reset = useCallback(() => {
    inputRef.current = null;
    setSubmitMessage(null);
    setVerifiedResult(null);
    setSubmitStatus("idle");
  }, []);

  return { submitStatus, submitMessage, verifiedResult, send, retry, reset };
}

