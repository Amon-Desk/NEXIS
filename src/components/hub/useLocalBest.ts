"use client";

import { useSyncExternalStore } from "react";
import {
  EMPTY_LOCAL_BEST,
  readLocalBestMap,
  subscribeLocalBest,
  type LocalBestMap,
} from "@/lib/hubLocal";

/** SSR has no localStorage, so the server snapshot is always empty. */
function getServerSnapshot(): LocalBestMap {
  return EMPTY_LOCAL_BEST;
}

/**
 * Best local attempt per exam without hydration mismatches: the snapshot is
 * cached by raw storage string, and the server snapshot is the empty map.
 */
export function useLocalBest(): LocalBestMap {
  return useSyncExternalStore(
    subscribeLocalBest,
    readLocalBestMap,
    getServerSnapshot,
  );
}
