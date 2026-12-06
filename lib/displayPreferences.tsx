"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { readTheme, type Theme } from "./themes";
import type { TagAppearance } from "@/components/TagVisual";

const KEY = "dayquid:minimal-calendar-tags";
const THEME_KEY = "dayquid:theme";
const APPEARANCE_KEY = "dayquid:tag-appearance";
const Context = createContext<{
  theme: Theme;
  setTheme: (value: Theme) => void;
  compact: boolean;
  setCompact: (value: boolean) => void;
  appearance: TagAppearance;
  setAppearance: (value: TagAppearance) => void;
} | null>(null);

export function DisplayPreferences({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("default");
  const [compact, setCompact] = useState(false);
  const [appearance, setAppearance] = useState<TagAppearance>("markers");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setCompact(localStorage.getItem(KEY) === "true");
      const savedAppearance = localStorage.getItem(APPEARANCE_KEY);
      setAppearance(savedAppearance === "amount" || savedAppearance === "squares" ? savedAppearance : "markers");
      setTheme(readTheme(localStorage.getItem(THEME_KEY)));
    } catch { /* Use defaults when storage is unavailable. */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, String(compact));
      localStorage.setItem(APPEARANCE_KEY, appearance);
      localStorage.setItem(THEME_KEY, theme);
    } catch { /* Preferences still apply to the current session. */ }
  }, [appearance, compact, theme, ready]);

  useLayoutEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    root.dataset.theme = theme;
    return () => { delete root.dataset.theme; };
  }, [theme, ready]);

  return <Context.Provider value={{ theme, setTheme, compact, setCompact, appearance, setAppearance }}>{children}</Context.Provider>;
}

export function useDisplayPreferences() {
  const context = useContext(Context);
  if (!context) throw new Error("useDisplayPreferences outside DisplayPreferences");
  return context;
}
