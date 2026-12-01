import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MatchStatistic } from "@/lib/match-statistics";
import { getT } from "@/lib/i18n/server";
import { MatchStatisticsBody } from "./match-statistics-body";

export async function MatchStatistics({ stats, possession, homeShort, awayShort }: {
  stats: MatchStatistic[];
  /** Ball possession in % (from passes); `null` while no pass is recorded. */
  possession: { home: number; away: number } | null;
  homeShort: string | null;
  awayShort: string | null;
}) {
  const t = await getT();
  return (
    <Card>
      <CardHeader><CardTitle>{t("Statistik Pertandingan")}</CardTitle></CardHeader>
      <CardContent>
        <MatchStatisticsBody stats={stats} possession={possession} homeShort={homeShort} awayShort={awayShort} t={t} />
      </CardContent>
    </Card>
  );
}
