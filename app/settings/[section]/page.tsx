import { notFound } from "next/navigation";
import { AppearanceSettings, PersonalSettings, SecuritySettings } from "@/components/Settings";

export function generateStaticParams() {
  return [{ section: "personal-info" }, { section: "appearance" }, { section: "security" }];
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  switch (section) {
    case "personal-info": return <PersonalSettings />;
    case "appearance": return <AppearanceSettings />;
    case "security": return <SecuritySettings />;
    default: notFound();
  }
}
