import { NextResponse } from "next/server";
import { z } from "zod";
import { getCompetitionScope, getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/rbac";
import { inCompetitionScope } from "@/lib/competition-scope";
import { getPublicMatchStats } from "@/lib/queries/public-match";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Public, read-only: the team statistics of one FINISHED match, for the pop-up a visitor gets when
 * they click a finished match on the open competition pages (open in `isOpenApi`,
 * lib/auth/redirect.ts). A match that is scheduled or in play answers 404. A signed-in account is
 * held to its own competition permission and Turnamen scope, like the pages it would come from.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  try {
    const user = await getCurrentUser();
    if (user && !can(user, "competition:view")) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: NO_STORE });
    const data = await getPublicMatchStats(id);
    if (!data || (user && !inCompetitionScope(await getCompetitionScope(), data.competitionId)))
      return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
    return NextResponse.json(data, { headers: NO_STORE });
  } catch (e) {
    console.error("[api/matches/statistik]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}
