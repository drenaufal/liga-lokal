"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { dspPrintTemplates as templates } from "@/lib/db/schema";
import { getT } from "@/lib/i18n/server";
import { isUuid } from "@/lib/media";
import { dspFits, parseDspLayout } from "@/lib/print/dsp";
import { loadDspPrintData, printableSubmissions, templateScope } from "@/lib/queries/dsp-print";

/** Re-read the selection at export time in case a submission or its lineup changed. */
export async function prepareDspPrint(id: string, imageId: string | null) {
  const t = await getT();
  const [dsp] = typeof id === "string" ? await printableSubmissions(id) : [];
  if (!dsp) return { error: t("DSP tidak tersedia untuk dicetak.") };
  const data = await loadDspPrintData(dsp);
  const template = imageId === null ? data.builtin : data.custom;
  if (!template || template.imageId !== imageId) return { error: t("Template sudah berubah. Muat ulang halaman.") };
  if (!data.sheet.rows.length) return { error: t("DSP tidak tersedia untuk dicetak.") };
  if (!dspFits(data.sheet, template.layout)) return {
    error: t("DSP berisi {count} pemain. Template ini hanya memuat {capacity} pemain. Pilih atau unggah template yang sesuai.", {
      count: data.sheet.rows.length, capacity: template.layout.table.capacity,
    }),
  };
  return { sheet: data.sheet, template };
}

export async function saveDspLayout(id: string, imageId: string | null, raw: unknown) {
  const t = await getT();
  const [dsp] = typeof id === "string" ? await printableSubmissions(id) : [];
  if (!dsp) throw new Error(t("DSP tidak tersedia untuk dicetak."));
  if (imageId !== null && (typeof imageId !== "string" || !isUuid(imageId))) throw new Error(t("Tata letak tidak valid."));
  const layout = parseDspLayout(raw, imageId === null);
  if (!layout) throw new Error(t("Tata letak tidak valid."));
  const update = { updatedBy: dsp.actorId, updatedAt: new Date() };
  if (imageId === null) {
    const set = { ...update, builtinLayout: layout };
    await db.insert(templates).values({ clubId: dsp.clubId, competitionId: dsp.competitionId, ...set })
      .onDuplicateKeyUpdate({ set });
  } else {
    const [result] = await db.update(templates).set({ ...update, customLayout: layout })
      .where(and(templateScope(dsp), eq(templates.imageId, imageId)));
    if (!result.affectedRows) throw new Error(t("Template sudah berubah. Muat ulang halaman."));
  }
  revalidatePath("/dsp/cetak");
}
