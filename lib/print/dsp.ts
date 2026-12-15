import { z } from "zod";
import { fieldSchema, type PrintFieldKey, type PrintLayout, type PrintTextField, type PrintValues } from "./layout";

export const BUILTIN_DSP = { imageUrl: "/testdspb.jpeg", width: 1050, height: 1498 };
export type DspLayout = PrintLayout & { table: NonNullable<PrintLayout["table"]> };
export type DspTemplate = { imageId: string | null; imageUrl: string; width: number; height: number; layout: DspLayout };
export type DspSheet = { id: string; values: PrintValues; rows: PrintValues[] };
export type DspPrintData = { sheet: DspSheet; builtin: DspTemplate; custom: DspTemplate | null };
export type DspPlayer = { name: string; position: string; shirtNumber: number | null; role: "starter" | "substitute" };

export const DSP_GRID = { top: 484, bottom: 1194, rows: 30 };
const rowHeight = (DSP_GRID.bottom - DSP_GRID.top) / DSP_GRID.rows;
const columns: PrintFieldKey[] = ["name", "position", "status", "starter", "substitute"];

export function defaultDspLayout(builtin: boolean): DspLayout {
  const { width, height } = BUILTIN_DSP;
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
        field("club", 172, 321, 834, 20),
        field("ku", 380, 351, 206, 18),
        field("kickoff", 804, 352, 204, 16),
        field("round", 229, 381, 52, 18, "center"),
        field("venue", 660, 381, 347, 17),
        field("opponent", 140, 410, 741, 19),
        field("name", 100, first, 416, 16),
        field("position", 594, first, 126, 16, "center"),
        field("status", 750, first, 156, 15, "center"),
        field("headCoach", 36, 1304, 295, 19),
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
  ).map((p) => ({ name: p.name, position: p.position, status: p.role === "starter" ? "INTI" : "CADANGAN", [p.role]: "✓" }));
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
