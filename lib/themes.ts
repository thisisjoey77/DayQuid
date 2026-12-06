export const themes = [
  { id: "default", name: "Default", description: "Clean white and DayQuid green" },
  { id: "midnight", name: "Midnight", description: "Charcoal with a soft mint accent" },
  { id: "paper", name: "Paper", description: "Warm ivory and terracotta" },
  { id: "glacier", name: "Glacier", description: "Cool gray-blue and ink" },
  { id: "rose", name: "Rose", description: "Dusty pink and berry" },
  { id: "y2k", name: "Y2K", description: "Chrome trim and translucent violet controls" },
  { id: "aero", name: "Frutiger Aero", description: "Dewy meadow, glossy glass, and bubbles" },
  { id: "pulse", name: "Pulse", description: "Dark circuitry with cyan light trails" },
] as const;

export type Theme = typeof themes[number]["id"];

export function readTheme(value: string | null): Theme {
  return themes.find((theme) => theme.id === value)?.id ?? "default";
}

export function supportsAmbientMotion(theme: Theme) {
  return theme === "aero" || theme === "y2k" || theme === "pulse";
}
