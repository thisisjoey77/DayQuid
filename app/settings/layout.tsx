import type { ReactNode } from "react";
import { SettingsNavigation } from "@/components/SettingsNavigation";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <main className="page settings-page">
      <h1>Settings</h1>
      <div className="settings-layout">
        <SettingsNavigation />
        <div className="settings-content">{children}</div>
      </div>
    </main>
  );
}
