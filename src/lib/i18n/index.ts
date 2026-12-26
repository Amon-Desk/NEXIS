import { enDictionary } from "./en";
import type { HubDictionary, HubLocale } from "./types";
import { viDictionary } from "./vi";

export {
  DEFAULT_HUB_LOCALE,
  HUB_LOCALE_STORAGE_KEY,
  type HubDictionary,
  type HubLocale,
} from "./types";

const DICTIONARIES: Record<HubLocale, HubDictionary> = {
  en: enDictionary,
  vi: viDictionary,
};

export function isHubLocale(value: unknown): value is HubLocale {
  return value === "en" || value === "vi";
}

export function getHubDictionary(locale: HubLocale): HubDictionary {
  return DICTIONARIES[locale] ?? enDictionary;
}

export function formatLocaleNumber(value: number, locale: HubLocale): string {
  const tag = locale === "vi" ? "vi-VN" : "en-US";
  return new Intl.NumberFormat(tag).format(value);
}

export function formatLocaleDate(
  epochMsOrIso: number | string,
  locale: HubLocale,
): string {
  const date =
    typeof epochMsOrIso === "number"
      ? new Date(epochMsOrIso)
      : new Date(epochMsOrIso);
  if (Number.isNaN(date.getTime())) return "—";
  const tag = locale === "vi" ? "vi-VN" : "en-US";
  return new Intl.DateTimeFormat(tag, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatLocaleShortDay(iso: string, locale: HubLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const tag = locale === "vi" ? "vi-VN" : "en-US";
  return new Intl.DateTimeFormat(tag, {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}
