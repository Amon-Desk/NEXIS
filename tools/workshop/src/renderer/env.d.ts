import type { WorkshopApi } from "../shared/types.ts";

declare global {
  interface Window {
    workshop: WorkshopApi & {
      getPathForFile: (file: File) => string;
    };
  }
}

export {};
