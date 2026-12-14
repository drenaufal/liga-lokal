import Link from "next/link";
import { requireCapability } from "@/lib/auth/session";
import { canPrintDsp } from "@/lib/auth/rbac";
import { getT } from "@/lib/i18n/server";

/** The mobile bottom bar opens the parent route directly. */
export default async function DspLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCapability("dsp:view");
  const t = await getT();
  return (
    <>
      {canPrintDsp(user) && (
        <nav aria-label="DSP" className="mb-4 flex gap-2 lg:hidden">
          <Link className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold" href="/dsp">{t("Isi DSP")}</Link>
          <Link className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold" href="/dsp/cetak">{t("Cetak DSP")}</Link>
        </nav>
      )}
      {children}
    </>
  );
}
