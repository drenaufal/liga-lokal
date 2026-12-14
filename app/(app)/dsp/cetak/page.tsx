import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/misc";
import { canPrintDsp } from "@/lib/auth/rbac";
import { getClubScope, requireCapability } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { loadDspPrintData, printableSubmissions } from "@/lib/queries/dsp-print";
import { GeneratePicker } from "../../generate/picker";
import { PrintPanel } from "./print-panel";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("Cetak DSP") };
}

type Filters = { klub?: string; turnamen?: string; ku?: string; dsp?: string };

export default async function PrintDspPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const actor = await requireCapability("dsp:view");
  if (!canPrintDsp(actor)) redirect("/dsp");
  const { t, fmt } = await getI18n();
  const sp = await searchParams;
  const rows = await printableSubmissions();
  if (!rows.length && actor.role === "coach" && (await getClubScope())?.length === 0)
    return <EmptyState title={t("Klub pelatih belum diatur")} description={t("Admin perlu menghubungkan akun pelatih dengan SSB pada profil pelatih.")} />;

  const clubs = new Map(rows.map((r) => [r.clubId, r.club]));
  const club = sp.klub ?? (clubs.size === 1 ? rows[0].clubId : "");
  const byClub = rows.filter((r) => r.clubId === club);
  const competitions = new Map(byClub.map((r) => [r.competitionId, `${r.competition} · ${r.season}`]));
  const byCompetition = byClub.filter((r) => r.competitionId === sp.turnamen);
  const kus = new Map(byCompetition.map((r) => [r.kuId, r.ku ?? "KU"]));
  const fixtures = byCompetition.filter((r) => r.kuId === sp.ku);
  const selected = fixtures.find((r) => r.id === sp.dsp);
  const data = selected ? await loadDspPrintData(selected) : null;
  const options = (map: Map<string, string>) => Array.from(map, ([value, label]) => ({ value, label }));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={t("Cetak DSP")} />
      <div className="space-y-5">
        {rows.length ? (
          <GeneratePicker steps={[
            { param: "klub", label: t("SSB"), value: byClub.length ? club : "", placeholder: t("Pilih SSB…"), options: options(clubs) },
            { param: "turnamen", label: t("Turnamen"), value: byCompetition[0]?.competitionId ?? "", placeholder: t("Pilih turnamen…"), options: options(competitions) },
            { param: "ku", label: "KU", value: fixtures[0]?.kuId ?? "", placeholder: t("Pilih KU…"), options: options(kus) },
            {
              param: "dsp", label: t("Pertandingan::tunggal"), value: selected?.id ?? "", placeholder: t("Pilih pertandingan…"),
              options: fixtures.map((r) => ({ value: r.id, label: `${r.opponent ?? "TBD"} · ${fmt.dateTime(r.scheduledAt)}` })),
            },
          ]} />
        ) : <EmptyState title={t("Belum ada DSP yang disubmit")} />}
        {data && <PrintPanel key={data.sheet.id} data={data} />}
        {sp.dsp && !selected && <p role="alert" className="text-sm text-danger">{t("DSP tidak tersedia untuk dicetak.")}</p>}
      </div>
    </div>
  );
}
