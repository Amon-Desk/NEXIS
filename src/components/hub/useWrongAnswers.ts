"use client";

import { useSyncExternalStore } from "react";
import {
  EMPTY_WRONG_ANSWERS,
  readWrongAnswers,
  subscribeWrongAnswers,
  type WrongAnswerRecord,
} from "@/lib/wrongAnswers";

function getServerSnapshot(): readonly WrongAnswerRecord[] {
  return EMPTY_WRONG_ANSWERS;
}

/** Reactive snapshot of the device's local wrong-answer review queue. */
export function useWrongAnswers(): readonly WrongAnswerRecord[] {
  return useSyncExternalStore(
    subscribeWrongAnswers,
    readWrongAnswers,
    getServerSnapshot,
  );
}
