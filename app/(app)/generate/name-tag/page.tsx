import type { Metadata } from "next";
import { getClubScope, getCompetitionScope, requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/auth/rbac";
import { PageHeader } from "@/components/app/page-header";
import { getI18n } from "@/lib/i18n/server";
import { getNameTagRecords, getPrintClubs, getPrintCompetitions, getPrintKus, getPrintTemplate } from "@/lib/queries/print";
import { printFileName } from "@/lib/print/layout";
import { GeneratePicker } from "../picker";
import { TemplatePanel } from "../template-panel";
import { ExportList } from "../export-list";
import { sampleRecord } from "../sample";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Name Tag") };
}
export const dynamic = "force-dynamic";

/** Generate → Name Tag: Turnamen → KU → SSB → its players in that KU and coaches → one PDF. */
export default async function NameTagPage({ searchParams }: { searchParams: Promise<{ turnamen?: string; ku?: string; klub?: string }> }) {
  const { t, fmt } = await getI18n();
  const user = await requireCapability("generate.nametag:view");
  const { turnamen, ku: kuId, klub } = await searchParams;
  const [competitionScope, clubScope] = await Promise.all([getCompetitionScope(), getClubScope()]);
  const competitions = await getPrintCompetitions(competitionScope, clubScope);
  const competition = competitions.find((c) => c.id === turnamen) ?? null;
  const [template, kus] = competition
    ? await Promise.all([getPrintTemplate(competition.id, "name_tag"), getPrintKus(competition.id, clubScope)])
    : [null, []];
  const ku = kus.find((k) => k.id === kuId) ?? null;
  const clubs = competition && ku ? await getPrintClubs(competition.id, clubScope, ku.id) : [];
  // A coach usually has one SSB in the KU: no need to pick it.
  const club = clubs.find((c) => c.id === klub) ?? (!klub && clubScope && clubs.length === 1 ? clubs[0] : null);
  const records = competition && ku && club ? await getNameTagRecords(competition, ku, club, { t, fmt }) : [];
  const players = records.filter((r) => r.kind === "player").length;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t("Name Tag")}
        description={t("Name tag pemain dan pelatih dari template tiap turnamen, diunduh sebagai PDF siap cetak.")}
      />
      <div className="space-y-4">
        <GeneratePicker
          steps={[
            {
              param: "turnamen",
              label: t("Turnamen"),
              value: competition?.id ?? "",
              placeholder: competitions.length ? t("Pilih turnamen…") : t("Belum ada turnamen"),
              options: competitions.map((c) => ({ value: c.id, label: `${c.name} · ${c.season}` })),
            },
            {
              param: "ku",
              label: "KU",
              value: ku?.id ?? "",
              placeholder: kus.length ? t("Pilih KU…") : t("Belum ada KU"),
              disabledText: t("Pilih turnamen dahulu"),
              options: kus.map((k) => ({ value: k.id, label: k.code ?? "KU" })),
            },
            {
              param: "klub",
              label: t("SSB"),
              value: club?.id ?? "",
              placeholder: clubs.length ? t("Pilih SSB…") : t("Belum ada SSB peserta"),
              disabledText: t("Pilih KU dahulu"),
              options: clubs.map((c) => ({ value: c.id, label: c.name })),
            },
          ]}
        />

        {competition && (
          <TemplatePanel
            kind="name_tag"
            competition={competition}
            template={template && { imageUrl: template.imageUrl, width: template.width, height: template.height, layout: template.layout }}
            canManage={can(user, "generate.nametag:template")}
            sample={records[0] ?? sampleRecord("name_tag", competition, t, fmt)}
          />
        )}

        {competition && ku && club && (
          <ExportList
            key={`${ku.id}:${club.id}`}
            groups
            title={t("Pemain & pelatih · {club} · {ku}", { club: club.name, ku: ku.code ?? "KU" })}
            description={t("{players} pemain dan {coaches} pelatih. Satu halaman per orang.", { players, coaches: records.length - players })}
            records={records}
            template={template && { imageUrl: template.imageUrl, width: template.width, height: template.height, layout: template.layout }}
            fileName={printFileName("name-tag", club.short || club.name, competition.name, ku.code)}
            emptyText={t("SSB ini belum memiliki pemain terdaftar di KU turnamen ini maupun pelatih.")}
          />
        )}
      </div>
    </div>
  );
}
