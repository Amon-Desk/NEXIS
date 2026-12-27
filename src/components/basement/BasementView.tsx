"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import { swissFocusRing } from "@/components/ui/swissStyles";

/** Static single-file game module vendored under `public/` (see swarm.LICENSE.txt). */
const GAME_HTML_PATH = "/basement/swarm.html";

/**
 * NEXIS · The Basement — hidden Easter egg route that hosts the SWARM game.
 *
 * The game is a self-contained static HTML module; the iframe is mounted only
 * after the visitor is actually on this route (client-side), so no game bytes
 * are fetched from anywhere else in the app.
 *
 * iframe security notes:
 * - `allow-same-origin` is required so the game keeps its own `swarm_*`
 *   localStorage progress (an opaque sandbox origin throws on storage access).
 * - `allow-scripts` runs the single inline game script; the vendored file makes
 *   no external requests and uses no `eval`, network calls, popups or modals.
 * - `allow-top-navigation-by-user-activation` lets the two in-game back links
 *   (`target="_top"`) navigate back to NEXIS.
 * - Because the game is same-origin, the sandbox is defense-in-depth (it still
 *   blocks popups, forms, downloads and modal dialogs), not a full boundary.
 */
export default function BasementView() {
  const { t } = useLocale();
  const [entered, setEntered] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Lazy-load: mount the iframe only once the client has entered the route.
  useEffect(() => {
    setEntered(true);
  }, []);

  return (
    <div className="fixed inset-0 z-0 bg-[#0b0e14]">
      {entered && (
        <iframe
          src={GAME_HTML_PATH}
          title="SWARM"
          onLoad={() => setLoaded(true)}
          sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"
          allow="autoplay"
          referrerPolicy="no-referrer"
          className={`h-full w-full border-0 bg-[#0b0e14] transition-opacity duration-300 motion-reduce:transition-none ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      <Link
        href="/review"
        className={`absolute bottom-2 left-2 z-10 inline-flex min-h-[36px] items-center px-2 font-mono text-[10px] tracking-[0.16em] text-[#cdd6e4] uppercase opacity-30 transition-opacity duration-300 hover:opacity-80 focus-visible:opacity-90 motion-reduce:transition-none ${swissFocusRing}`}
      >
        {t.basement.backToNexis}
      </Link>
    </div>
  );
}
