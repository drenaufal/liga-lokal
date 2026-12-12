import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

/**
 * Brings saved scoring formulas and every player's score & rating in line with the current
 * formula shape (match events and appearances; see lib/scoring.ts).
 *
 *   npm run db:recompute-scores
 *
 * 1. Each saved formula's weights are rewritten as a complete, current set: keys it already had
 *    are kept, new ones take their defaults, and retired ones are dropped.
 * 2. Every `player_stats` row is rescored under the active formula.
 *
 * Idempotent — running it again changes nothing. Only `weights`, `score` and `rating` are
 * written; no counter is touched.
 */
async function main() {
  const { eq } = await import("drizzle-orm");
  const { db } = await import("@/lib/db");
  const { scoringFormulas } = await import("@/lib/db/schema");
  const { normalizeWeights, WEIGHT_KEYS } = await import("@/lib/scoring");
  const { lockScoringFormulas, rescorePlayerStats } = await import("@/lib/formula-scores");

  const result = await db.transaction(async (tx) => {
    const formulas = await lockScoringFormulas(tx);
    let rewritten = 0;
    for (const f of formulas) {
      const weights = normalizeWeights(f.weights);
      // MySQL may return JSON keys in a different order from the editor.
      if (f.weights && Object.keys(f.weights).length === WEIGHT_KEYS.length && WEIGHT_KEYS.every((key) => f.weights[key] === weights[key])) continue;
      await tx.update(scoringFormulas).set({ weights }).where(eq(scoringFormulas.id, f.id));
      rewritten++;
    }

    const active = formulas.find((f) => f.isActive);
    const counts = await rescorePlayerStats(tx, normalizeWeights(active?.weights));
    return { rewritten, formulaCount: formulas.length, ...counts, activeName: active?.name ?? "default weights" };
  });
  console.log(`Formulas: ${result.rewritten} of ${result.formulaCount} rewritten.`);
  console.log(`Player stats: ${result.changed} of ${result.rowCount} rows rescored (${result.activeName}).`);
  process.exit(0);
}

main().catch((err) => {
  console.error("✗ Recompute failed:", err);
  process.exit(1);
});
