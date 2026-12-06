import { notFound } from "next/navigation";
import { PaymentDataSettings } from "@/components/PaymentDataSettings";
import { AppearanceSettings, PersonalSettings, SecuritySettings } from "@/components/Settings";

export function generateStaticParams() {
  return [{ section: "personal-info" }, { section: "appearance" }, { section: "security" }, { section: "payment-data" }];
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  switch (section) {
    case "personal-info": return <PersonalSettings />;
    case "appearance": return <AppearanceSettings />;
    case "payment-data": return <PaymentDataSettings />;
    case "security": return <SecuritySettings />;
    default: notFound();
  }
}
