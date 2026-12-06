"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

const sections = [
  { id: "personal-info", label: "Personal info", icon: "M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-6 6v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1" },
  { id: "appearance", label: "Appearance", icon: "M10 3a7 7 0 1 0 0 14h1.2a1.5 1.5 0 0 0 1.1-2.5 1.5 1.5 0 0 1 1.1-2.5h1.1A2.5 2.5 0 0 0 17 9.5 6.8 6.8 0 0 0 10 3ZM6.5 9h.01M9 6.5h.01M12.5 7h.01" },
  { id: "payment-data", label: "Payment data", icon: "M4 4h12v12H4zM4 8h12M8 11h4m-4 3h4" },
  { id: "security", label: "Security", icon: "M10 3 4.5 5v4.5c0 3.2 2.1 5.7 5.5 7.5 3.4-1.8 5.5-4.3 5.5-7.5V5L10 3Zm-2.4 7 1.6 1.6 3.2-3.2" },
];

export function SettingsNavigation() {
  const active = useSelectedLayoutSegment();
  return (
    <nav className="settings-nav" aria-label="Settings sections">
      {sections.map(({ id, label, icon }) => (
        <Link key={id} href={`/settings/${id}`} aria-current={id === active ? "page" : undefined}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
