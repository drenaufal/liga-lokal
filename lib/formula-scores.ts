import { eq } from "drizzle-orm";
import type { db } from "@/lib/db";
import { playerStats, scoringFormulas, type FormulaWeights } from "@/lib/db/schema";
import { computeRating, computeScore, normalizeWeights } from "@/lib/scoring";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function lockScoringFormulas(tx: Transaction) {
  return tx.select().from(scoringFormulas).for("update");
}

// Take the formula lock before writing player stats so a concurrent formula change
// cannot leave freshly written rows scored with the previous weights.
export async function lockActiveFormulaWeights(tx: Transaction) {
  const formulas = await lockScoringFormulas(tx);
  return normalizeWeights(formulas.find((formula) => formula.isActive)?.weights);
}

export async function rescorePlayerStats(tx: Transaction, weights: FormulaWeights) {
  const rows = await tx.select().from(playerStats).for("update");
  let changed = 0;
  for (const row of rows) {
    const score = computeScore(row, weights);
    const rating = computeRating(row, row.appearances || 1, weights);
    if (score === row.score && rating === row.rating) continue;
    await tx.update(playerStats).set({ score, rating }).where(eq(playerStats.id, row.id));
    changed++;
  }
  return { changed, rowCount: rows.length };
}
