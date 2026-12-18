"use client";

import { useSyncExternalStore } from "react";
import { LANG_KEY } from "./boot";

/**
 * Site chrome language (header, menus, footer). Page bodies stay Korean.
 * Kept in localStorage rather than a cookie so pages stay statically rendered:
 * the server always renders "ko", and the client switches after hydration.
 */
export type Lang = "ko" | "en";
export { LANG_KEY };

const EVENT = "langchange";
// Used when storage is unavailable (blocked or full), so the switch still works for this visit.
let memory: Lang | null = null;

function read(): Lang {
  if (memory) return memory;
  try {
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "ko";
  } catch {
    return "ko";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, read, () => "ko");
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(LANG_KEY, lang);
    memory = null;
  } catch {
    memory = lang;
  }
  document.documentElement.lang = lang;
  window.dispatchEvent(new Event(EVENT));
}
