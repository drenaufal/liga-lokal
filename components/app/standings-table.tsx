import { cn } from "@/lib/utils";
import { ClubCrest } from "./club-crest";
import { MemberLink } from "./member-link";
import { getT } from "@/lib/i18n/server";
import { formatClubName } from "@/lib/club-display";

export type StandingRowData = {
  clubId: string;
  name: string;
  short: string;
  logo?: string | null;
  group: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  form: string[];
  rank: number;
};

const FORM_TONE: Record<string, string> = {
  M: "bg-success/20 text-success",
  S: "bg-warn/20 text-warn",
  K: "bg-danger/20 text-danger",
};

export async function StandingsTable({
  rows,
  advancePerGroup = 0,
}: {
  rows: StandingRowData[];
  advancePerGroup?: number;
}) {
  const t = await getT();
  const groups = [...new Set(rows.map((r) => r.group))].sort();

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g}>
          {g !== "-" && (
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              {t("Grup {label}", { label: g })}
            </h4>
          )}
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-surface-2/40 text-[10px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-2 py-2 text-left">#</th>
                  <th className="px-2 py-2 text-left">{t("Klub")}</th>
                  <th className="px-2 py-2 text-right">{t("M")}</th>
                  <th className="px-2 py-2 text-right">{t("Mn")}</th>
                  <th className="px-2 py-2 text-right">{t("S")}</th>
                  <th className="px-2 py-2 text-right">{t("K")}</th>
                  <th className="px-2 py-2 text-right">{t("GM")}</th>
                  <th className="px-2 py-2 text-right">{t("GK")}</th>
                  <th className="px-2 py-2 text-right">{t("SG")}</th>
                  <th className="px-2 py-2 text-right font-bold text-ink-secondary">{t("Poin")}</th>
                  <th className="hidden px-2 py-2 text-center sm:table-cell">{t("5 Terakhir")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {rows
                  .filter((r) => r.group === g)
                  .map((r) => {
                    const advancing = advancePerGroup > 0 && r.rank <= advancePerGroup;
                    return (
                      <tr key={r.clubId} className="hover:bg-surface-2/40">
                        <td className="px-2 py-2">
                          <span
                            className={cn(
                              "inline-flex size-5 items-center justify-center rounded text-[10px] font-semibold tabular-nums",
                              advancing
                                ? "bg-brand/15 text-brand"
                                : "text-ink-muted",
                            )}
                          >
                            {r.rank}
                          </span>
                        </td>
                        <td className="px-2 py-2">
                          <MemberLink
                            href={`/registry/klub/${r.clubId}`}
                            title={formatClubName(r.name, r.short)}
                            className="flex items-center gap-2 hover:text-brand"
                          >
                            <ClubCrest logoUrl={r.logo} short={r.short} size={28} />
                            <span className="truncate font-medium text-ink">
                              {formatClubName(r.name, r.short)}
                            </span>
                          </MemberLink>
                        </td>
                        <Cell>{r.played}</Cell>
                        <Cell>{r.won}</Cell>
                        <Cell>{r.drawn}</Cell>
                        <Cell>{r.lost}</Cell>
                        <Cell>{r.goalsFor}</Cell>
                        <Cell>{r.goalsAgainst}</Cell>
                        <Cell>
                          {r.goalsFor - r.goalsAgainst > 0 ? "+" : ""}
                          {r.goalsFor - r.goalsAgainst}
                        </Cell>
                        <td className="px-2 py-2 text-right font-bold tabular-nums text-ink">
                          {r.points}
                        </td>
                        <td className="hidden px-2 py-2 sm:table-cell">
                          <div className="flex justify-center gap-0.5">
                            {r.form.slice(-5).map((f, i) => (
                              <span
                                key={i}
                                className={cn(
                                  "grid size-4 place-items-center rounded text-[9px] font-bold",
                                  FORM_TONE[f] ?? "bg-surface-2 text-ink-muted",
                                )}
                              >
                                {f === "M" ? t("M::menang") : t.dyn(f)}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          {advancePerGroup > 0 && g !== "-" && (
            <p className="mt-1.5 text-[10px] text-ink-muted">
              <span className="mr-1 inline-block size-2 rounded-full bg-brand/40 align-middle" />
              {t("{n} tim teratas lolos ke babak gugur", { n: advancePerGroup })}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function Cell({ children }: { children: React.ReactNode }) {
  return <td className="px-2 py-2 text-right tabular-nums text-ink-secondary">{children}</td>;
}
