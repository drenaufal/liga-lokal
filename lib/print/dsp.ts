import { z } from "zod";
import { fieldSchema, type PrintFieldKey, type PrintLayout, type PrintTextField, type PrintValues } from "./layout";

export const BUILTIN_DSP = { imageUrl: "/tdsp.jpeg", width: 1050, height: 1498 };
export type DspLayout = PrintLayout & { table: NonNullable<PrintLayout["table"]> };
export type DspTemplate = { imageId: string | null; imageUrl: string; width: number; height: number; layout: DspLayout };
export type DspSheet = { id: string; values: PrintValues; rows: PrintValues[] };
export type DspPrintData = { sheet: DspSheet; builtin: DspTemplate; custom: DspTemplate | null };
export type DspPlayer = { name: string; position: string; shirtNumber: number | null; role: "starter" | "substitute" };

// The printed grid on tdsp.jpeg gets slightly tighter toward the bottom.
const centers = [559, 594, 628, 662, 697, 731, 765, 799, 833, 867, 901, 935, 968, 1001, 1035, 1068, 1100, 1131];
const columns: PrintFieldKey[] = ["name", "position", "starter", "substitute"];
const spacing = 34 / BUILTIN_DSP.height;

function rowOffset(table: DspLayout["table"], index: number) {
  if (table.calibrated) return ((centers[index] - centers[0]) / 34) * table.spacing;
  return index * table.spacing;
}

export function defaultDspLayout(builtin: boolean): DspLayout {
  const { width, height } = BUILTIN_DSP;
  const field = (key: PrintFieldKey, x: number, y: number, w: number, size: number, align: PrintTextField["align"] = "left"): PrintTextField => ({
    key, x: x / width, y: y / height, w: w / width, size: size / height, align,
    color: "#111111", font: "sans", bold: true, upper: false, visible: true,
  });
  return {
    version: 1, widthMm: 210, photo: null,
    table: { capacity: centers.length, spacing, calibrated: builtin },
    fields: [
      field("club", 178, 334, 822, 21),
      field("ku", 385, 375, 202, 19),
      field("kickoff", 812, 375, 196, 17),
      field("round", 234, 412, 51, 19, "center"),
      field("venue", 665, 412, 340, 18),
      field("opponent", 225, 451, 125, 16),
      field("name", 100, centers[0], 311, 17),
      field("position", 486, centers[0], 112, 17, "center"),
      field("starter", 622, centers[0], 120, 21, "center"),
      field("substitute", 771, centers[0], 137, 21, "center"),
      field("headCoach", 36, 1246, 291, 19),
    ],
  };
}

export function parseDspLayout(raw: unknown, builtin: boolean): DspLayout | null {
  const base = defaultDspLayout(builtin);
  const parsed = z.object({
    fields: z.array(fieldSchema).length(base.fields.length),
    table: z.object({
      capacity: builtin ? z.literal(centers.length) : z.number().int().min(1).max(200),
      spacing: z.number().min(0.005).max(0.15),
    }),
  }).safeParse(raw);
  if (!parsed.success) return null;
  const { fields, table } = parsed.data;
  if (base.fields.some((f) => !fields.some((s) => s.key === f.key))) return null;
  const layout = { ...base, fields, table: { ...table, calibrated: builtin } };
  const last = rowOffset(layout.table, table.capacity - 1);
  if (fields.some((f) => f.visible && columns.includes(f.key) && f.y + last + f.size / 2 > 1)) return null;
  return layout;
}

export function dspRows(players: DspPlayer[]): PrintValues[] {
  return [...players].sort((a, b) =>
    Number(a.role === "substitute") - Number(b.role === "substitute")
    || (a.shirtNumber ?? Infinity) - (b.shirtNumber ?? Infinity)
    || a.name.localeCompare(b.name, "id"),
  ).map((p) => ({ name: p.name, position: p.position, [p.role]: "✓" }));
}

export function dspFits(sheet: DspSheet, layout: DspLayout) {
  return sheet.rows.length > 0 && sheet.rows.length <= layout.table.capacity;
}

/** Resolve the repeated cells for the preview and both print formats. */
export function dspCells(fields: PrintTextField[], table: DspLayout["table"], values: PrintValues, rows: PrintValues[]) {
  const cells: { field: PrintTextField; text: string }[] = [];
  function add(field: PrintTextField, text?: string) {
    if (text) cells.push({ field, text: field.upper ? text.toLocaleUpperCase("id-ID") : text });
  }
  for (const field of fields) {
    if (!field.visible) continue;
    if (columns.includes(field.key)) {
      rows.slice(0, table.capacity).forEach((row, index) => {
        add({ ...field, y: field.y + rowOffset(table, index) }, row[field.key]);
      });
    } else {
      add(field, values[field.key]);
    }
  }
  return cells;
}
