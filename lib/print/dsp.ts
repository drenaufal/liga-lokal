import { z } from "zod";
import { fieldSchema, type PrintFieldKey, type PrintLayout, type PrintTextField, type PrintValues } from "./layout";

export const BUILTIN_DSP = { imageUrl: "/testdspbb.jpeg", width: 864, height: 1152 };
export type DspLayout = PrintLayout & { table: NonNullable<PrintLayout["table"]> };
export type DspTemplate = { imageId: string | null; imageUrl: string; width: number; height: number; layout: DspLayout };
export type DspSheet = { id: string; values: PrintValues; rows: PrintValues[] };
export type DspPrintData = { sheet: DspSheet; builtin: DspTemplate; custom: DspTemplate | null };
export type DspPlayer = { name: string; position: string; shirtNumber: number | null; role: "starter" | "substitute" };

export const DSP_GRID = { top: 375.5, bottom: 920.5, rows: 30 };
const rowHeight = (DSP_GRID.bottom - DSP_GRID.top) / DSP_GRID.rows;
const columns: PrintFieldKey[] = ["name", "position", "starter", "substitute"];

export function defaultDspLayout(builtin: boolean): DspLayout {
  const { width, height } = builtin ? BUILTIN_DSP : { width: 1050, height: 1498 };
  const field = (key: PrintFieldKey, x: number, y: number, w: number, size: number, align: PrintTextField["align"] = "left"): PrintTextField => ({
    key, x: x / width, y: y / height, w: w / width, size: size / height, align,
    color: "#111111", font: "sans", bold: true, upper: false, visible: true,
  });
  if (builtin) {
    const first = DSP_GRID.top + rowHeight / 2;
    return {
      version: 1, widthMm: 210, photo: null,
      table: { capacity: DSP_GRID.rows, spacing: rowHeight / height, calibrated: true },
      fields: [
        field("club", 141, 250, 687, 16),
        field("ku", 311, 273, 171, 15),
        field("kickoff", 661, 273, 168, 13),
        field("round", 188, 296, 42, 15, "center"),
        field("venue", 542, 296, 287, 14),
        field("opponent", 115, 318, 376, 15),
        field("name", 82, first, 342, 12.5),
        field("position", 488.5, first, 104, 12.5, "center"),
        field("starter", 574, first, 46, 14, "center"),
        field("substitute", 651, first, 88, 14, "center"),
        field("headCoach", 29, 1006, 243, 15),
      ],
    };
  }
  // Uploaded templates retain their original two checkmark columns.
  return {
    version: 1, widthMm: 210, photo: null,
    table: { capacity: 18, spacing: 34 / height, calibrated: false },
    fields: [
      field("club", 178, 334, 822, 21),
      field("ku", 385, 375, 202, 19),
      field("kickoff", 812, 375, 196, 17),
      field("round", 234, 412, 51, 19, "center"),
      field("venue", 665, 412, 340, 18),
      field("opponent", 225, 451, 125, 16),
      field("name", 100, 559, 311, 17),
      field("position", 486, 559, 112, 17, "center"),
      field("starter", 622, 559, 120, 21, "center"),
      field("substitute", 771, 559, 137, 21, "center"),
      field("headCoach", 36, 1246, 291, 19),
    ],
  };
}

export function parseDspLayout(raw: unknown, builtin: boolean): DspLayout | null {
  const base = defaultDspLayout(builtin);
  const parsed = z.object({
    fields: z.array(fieldSchema).length(base.fields.length),
    table: z.object({
      capacity: builtin ? z.literal(DSP_GRID.rows) : z.number().int().min(1).max(200),
      spacing: z.number().min(0.005).max(0.15),
    }),
  }).safeParse(raw);
  if (!parsed.success) return null;
  const { fields, table } = parsed.data;
  if (base.fields.some((f) => !fields.some((s) => s.key === f.key))) return null;
  const layout = { ...base, fields, table: { ...table, calibrated: builtin } };
  const last = (table.capacity - 1) * table.spacing;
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
        add({ ...field, y: field.y + index * table.spacing }, row[field.key]);
      });
    } else {
      add(field, values[field.key]);
    }
  }
  return cells;
}
