import Link from "next/link";
import { PayeeCategories } from "@/components/PayeeCategories";

export default function Page() {
  return <main className="page">
    <div className="tags-page organize-page">
      <div className="organize-heading">
        <h1>Payee categories</h1>
        <Link href="/tags" className="btn organize-tool"><span aria-hidden="true">‹</span> Organize</Link>
      </div>
      <PayeeCategories />
    </div>
  </main>;
}
