import { and, desc, eq, or } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { getClubScope, getCompetitionScope, getCurrentUser } from "@/lib/auth/session";
import { clubScopeFilter } from "@/lib/club-scope";
import { competitionScopeFilter } from "@/lib/competition-scope";
import { canPrintDsp } from "@/lib/auth/rbac";
import { db } from "@/lib/db";
import {
  ageCategories, clubs, competitions, dspPrintTemplates as templates,
  matchDspSubmissions as submissions, matchLineups, matches, players, tournaments, venues,
} from "@/lib/db/schema";
import { makeFormatters } from "@/lib/i18n/format";
import { isUuid } from "@/lib/media";
import { BUILTIN_DSP, defaultDspLayout, dspRows, parseDspLayout, type DspPrintData } from "@/lib/print/dsp";

const home = alias(clubs, "home");
const away = alias(clubs, "away");

/** Authorize the submitting side, including when the same coach looks after both teams. */
export async function printableSubmissions(id?: string) {
  const actor = await getCurrentUser();
  if (!actor || !canPrintDsp(actor) || (id !== undefined && !isUuid(id))) return [];
  const [clubsAllowed, competitionsAllowed] = await Promise.all([getClubScope(), getCompetitionScope()]);
  const rows = await db.select({
    id: submissions.id, coachName: submissions.coachName, clubId: submissions.clubId,
    club: clubs.name, competitionId: competitions.id, competition: competitions.name, season: competitions.season,
    kuId: tournaments.id, ku: ageCategories.code, matchId: matches.id, scheduledAt: matches.scheduledAt,
    round: matches.round, venue: venues.name, homeId: matches.homeClubId, home: home.name, away: away.name,
  }).from(submissions)
    .innerJoin(matches, eq(matches.id, submissions.matchId))
    .innerJoin(clubs, eq(clubs.id, submissions.clubId))
    .innerJoin(tournaments, eq(tournaments.id, matches.tournamentId))
    .innerJoin(competitions, eq(competitions.id, tournaments.competitionId))
    .leftJoin(ageCategories, eq(ageCategories.id, tournaments.ageCategoryId))
    .leftJoin(venues, eq(venues.id, matches.venueId))
    .leftJoin(home, eq(home.id, matches.homeClubId))
    .leftJoin(away, eq(away.id, matches.awayClubId))
    .where(and(
      id ? eq(submissions.id, id) : undefined,
      clubScopeFilter(submissions.clubId, clubsAllowed),
      competitionScopeFilter(competitions.id, competitionsAllowed),
      or(eq(submissions.clubId, matches.homeClubId), eq(submissions.clubId, matches.awayClubId)),
    )).orderBy(desc(matches.scheduledAt));
  return rows.map((row) => ({
    ...row, actorId: actor.id, opponent: row.clubId === row.homeId ? row.away : row.home,
  }));
}

export type PrintableSubmission = Awaited<ReturnType<typeof printableSubmissions>>[number];

export function templateScope(dsp: PrintableSubmission) {
  return and(eq(templates.clubId, dsp.clubId), eq(templates.competitionId, dsp.competitionId));
}

export async function loadDspPrintData(dsp: PrintableSubmission): Promise<DspPrintData> {
  const [lineup, [saved]] = await Promise.all([
    db.select({
      name: players.fullName, position: players.position, role: matchLineups.role, shirtNumber: matchLineups.shirtNumber,
    }).from(matchLineups)
      .innerJoin(players, eq(players.id, matchLineups.playerId))
      .innerJoin(submissions, and(eq(submissions.matchId, matchLineups.matchId), eq(submissions.clubId, matchLineups.clubId)))
      .where(and(eq(submissions.id, dsp.id), eq(submissions.clubId, dsp.clubId), eq(submissions.matchId, dsp.matchId))),
    db.select({
      imageId: templates.imageId, width: templates.width, height: templates.height,
      builtin: templates.builtinLayout, custom: templates.customLayout,
    }).from(templates).where(templateScope(dsp)),
  ]);
  return {
    sheet: {
      id: dsp.id,
      values: {
        club: dsp.club, ku: dsp.ku ?? "", kickoff: makeFormatters("id").dateTime(dsp.scheduledAt) + " WIB",
        round: String(dsp.round), venue: dsp.venue ?? "", opponent: dsp.opponent ?? "", headCoach: dsp.coachName,
      },
      rows: dspRows(lineup),
    },
    builtin: { ...BUILTIN_DSP, imageId: null, layout: parseDspLayout(saved?.builtin, true) ?? defaultDspLayout(true) },
    custom: saved?.imageId && saved.width && saved.height ? {
      imageId: saved.imageId,
      imageUrl: `/dsp/cetak/template/${dsp.id}?image=${saved.imageId}`,
      width: saved.width, height: saved.height,
      layout: parseDspLayout(saved.custom, false) ?? defaultDspLayout(false),
    } : null,
  };
}
