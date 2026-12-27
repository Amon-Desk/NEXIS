"use client";

import type { ReactNode } from "react";
import { useCategoryNav } from "@/components/shared/CategoryContext";

interface CategoryShellProps {
  className: string;
  children: ReactNode;
}

/**
 * Client shell wrapper that binds the shared `data-mode` theme attribute onto
 * server-rendered pages (such as Studio Login) so headers and cards always stay
 * synchronized with the active Assessment (Jade) / Vocabulary (Copper Orange) accent.
 */
export default function CategoryShell({
  className,
  children,
}: CategoryShellProps) {
  const { mode } = useCategoryNav();
  return (
    <div className={className} data-mode={mode}>
      {children}
    </div>
  );
}
