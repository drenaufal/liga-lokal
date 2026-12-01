import { and, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db } from "@/lib/db";
import { ageCategories, clubs, competitions, matchEvents, matches, tournaments } from "@/lib/db/schema";
import { buildMatchStatistics, buildPossession, type MatchStatistic } from "@/lib/match-statistics";

/**
 * The statistics pop-up a visitor gets on the open competition pages when they click a finished
 * match. Only what those pages already show (clubs, score, KU) plus the team totals — no player
 * names, no officials, no recorder. A match that is not finished returns `null`.
 */
export type PublicMatchStats = {
  id: string;
  scheduledAt: string;
  competitionId: string;
  competition: string;
  ku: string | null;
  home: { name: string; short: string; logo: string | null } | null;
  away: { name: string; short: string; logo: string | null } | null;
  homeScore: number;
  awayScore: number;
  homePenalties: number | null;
  awayPenalties: number | null;
  stats: MatchStatistic[];
  possession: { home: number; away: number } | null;
};

const home = alias(clubs, "home_club");
const away = alias(clubs, "away_club");

export async function getPublicMatchStats(matchId: string): Promise<PublicMatchStats | null> {
  const [m] = await db
    .select({
      id: matches.id,
      status: matches.status,
      scheduledAt: matches.scheduledAt,
      homeClubId: matches.homeClubId,
      awayClubId: matches.awayClubId,
      homeScore: matches.homeScore,
      awayScore: matches.awayScore,
      homePenalties: matches.homePenalties,
      awayPenalties: matches.awayPenalties,
      competitionId: competitions.id,
      competition: competitions.name,
      ku: ageCategories.code,
      homeName: home.name,
      homeShort: home.shortName,
      homeLogo: home.logoUrl,
      awayName: away.name,
      awayShort: away.shortName,
      awayLogo: away.logoUrl,
    })
    .from(matches)
    .innerJoin(tournaments, eq(tournaments.id, matches.tournamentId))
    .innerJoin(competitions, eq(competitions.id, tournaments.competitionId))
    .leftJoin(ageCategories, eq(ageCategories.id, tournaments.ageCategoryId))
    .leftJoin(home, eq(home.id, matches.homeClubId))
    .leftJoin(away, eq(away.id, matches.awayClubId))
    .where(eq(matches.id, matchId));
  if (!m || m.status !== "completed") return null;

  const events = await db
    .select({ type: matchEvents.type, clubId: matchEvents.clubId, minute: matchEvents.minute })
    .from(matchEvents)
    .where(and(eq(matchEvents.matchId, matchId), eq(matchEvents.voided, false)));

  return {
    id: m.id,
    scheduledAt: new Date(m.scheduledAt).toISOString(),
    competitionId: m.competitionId,
    competition: m.competition,
    ku: m.ku,
    home: m.homeName ? { name: m.homeName, short: m.homeShort ?? "", logo: m.homeLogo } : null,
    away: m.awayName ? { name: m.awayName, short: m.awayShort ?? "", logo: m.awayLogo } : null,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    homePenalties: m.homePenalties,
    awayPenalties: m.awayPenalties,
    stats: buildMatchStatistics(events, m.homeClubId, m.awayClubId),
    possession: buildPossession(events, m.homeClubId, m.awayClubId),
  };
}
