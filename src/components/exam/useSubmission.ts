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
  const inFlightRef = useRef(false);

  const send = useCallback(async (input: OfficialSubmitInput) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    inputRef.current = input;
    setSubmitMessage(null);
    setVerifiedResult(null);
    setSubmitStatus("sending");

    try {
      const outcome = await submitOfficialResult(input);
      setSubmitStatus(outcome.status);
      setSubmitMessage(outcome.message ?? null);
      setVerifiedResult(outcome.verifiedResult ?? null);
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  const retry = useCallback(() => {
    if (inFlightRef.current) return;
    const input = inputRef.current;
    if (input) void send(input);
  }, [send]);

  const reset = useCallback(() => {
    inFlightRef.current = false;
    inputRef.current = null;
    setSubmitMessage(null);
    setVerifiedResult(null);
    setSubmitStatus("idle");
  }, []);

  return { submitStatus, submitMessage, verifiedResult, send, retry, reset };
}

