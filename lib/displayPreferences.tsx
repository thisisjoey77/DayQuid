"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { readTheme, supportsAmbientMotion, type Theme } from "./themes";
import type { TagAppearance } from "@/components/TagVisual";

const KEY = "dayquid:minimal-calendar-tags";
const MOTION_KEY = "dayquid:theme-motion";
const THEME_KEY = "dayquid:theme";
const APPEARANCE_KEY = "dayquid:tag-appearance";
const Context = createContext<{
  theme: Theme;
  setTheme: (value: Theme) => void;
  themeMotion: boolean;
  setThemeMotion: (value: boolean) => void;
  compact: boolean;
  setCompact: (value: boolean) => void;
  appearance: TagAppearance;
  setAppearance: (value: TagAppearance) => void;
} | null>(null);

export function DisplayPreferences({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("default");
  const [themeMotion, setThemeMotion] = useState(true);
  const [compact, setCompact] = useState(false);
  const [appearance, setAppearance] = useState<TagAppearance>("markers");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setCompact(localStorage.getItem(KEY) === "true");
      const savedAppearance = localStorage.getItem(APPEARANCE_KEY);
      setAppearance(savedAppearance === "amount" || savedAppearance === "squares" ? savedAppearance : "markers");
      setTheme(readTheme(localStorage.getItem(THEME_KEY)));
      setThemeMotion(localStorage.getItem(MOTION_KEY) !== "false");
    } catch { /* Use defaults when storage is unavailable. */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, String(compact));
      localStorage.setItem(APPEARANCE_KEY, appearance);
      localStorage.setItem(THEME_KEY, theme);
      localStorage.setItem(MOTION_KEY, String(themeMotion));
    } catch { /* Preferences still apply to the current session. */ }
  }, [appearance, compact, theme, themeMotion, ready]);

  useLayoutEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    root.dataset.theme = theme;
    return () => { delete root.dataset.theme; };
  }, [theme, ready]);

  return (
    <Context.Provider value={{ theme, setTheme, themeMotion, setThemeMotion, compact, setCompact, appearance, setAppearance }}>
      {supportsAmbientMotion(theme) && (
        <div className="theme-atmosphere" aria-hidden="true" data-motion={themeMotion}>
          <i /><i /><i /><i /><i />
        </div>
      )}
      {children}
    </Context.Provider>
  );
}

export function useDisplayPreferences() {
  const context = useContext(Context);
  if (!context) throw new Error("useDisplayPreferences outside DisplayPreferences");
  return context;
}
