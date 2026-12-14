"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, ImageUp, Loader2, Move, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Label, Select } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { useT } from "@/lib/i18n/client";
import { MAX_UPLOAD_BYTES } from "@/lib/media";
import { dspFits, type DspPrintData } from "@/lib/print/dsp";
import { printFileName } from "@/lib/print/layout";
import { prepareTemplateFile, printDsp } from "@/lib/print/render";
import { PrintPreview } from "../../generate/print-preview";
import { TemplateEditor } from "../../generate/template-editor";
import { prepareDspPrint, saveDspLayout } from "./actions";

export function PrintPanel({ data }: { data: DspPrintData }) {
  const t = useT();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState(!!data.custom);
  const [editing, setEditing] = useState(false);
  const [busy, start] = useTransition();
  const { sheet } = data;
  const template = custom && data.custom ? data.custom : data.builtin;
  const builtin = template.imageId === null;
  const capacity = template.layout.table.capacity;
  const fits = dspFits(sheet, template.layout);

  const upload = (file: File) => start(async () => {
    try {
      const ready = await prepareTemplateFile(file, MAX_UPLOAD_BYTES);
      const form = new FormData();
      form.set("file", ready.file);
      form.set("width", String(ready.width));
      form.set("height", String(ready.height));
      const response = await fetch(`/dsp/cetak/template/${sheet.id}`, { method: "POST", body: form });
      if (!response.ok) throw new Error();
      setCustom(true);
      router.refresh();
      toast.success(t("Template diunggah"));
    } catch {
      toast.error(t("Gagal mengunggah template."));
    }
  });

  const output = (pdf: boolean) => start(async () => {
    try {
      const current = await prepareDspPrint(sheet.id, template.imageId);
      if (!current.sheet) {
        router.refresh();
        toast.error(current.error);
        return;
      }
      const values = current.sheet.values;
      const name = printFileName("DSP", values.club, values.ku, values.opponent, values.kickoff);
      await printDsp(current.sheet, current.template, pdf ? name : undefined);
      router.refresh();
    } catch {
      router.refresh();
      toast.error(t("Gagal mencetak DSP"));
    }
  });

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card className="lg:col-start-2 lg:row-start-1">
        <CardHeader>
          <CardTitle>{sheet.values.club} · {sheet.values.ku}</CardTitle>
          {busy && <Loader2 className="size-4 animate-spin" />}
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="dsp-template">{t("Template DSP")}</Label>
            <Select id="dsp-template" value={builtin ? "builtin" : "custom"} disabled={busy}
              onChange={(e) => setCustom(e.target.value === "custom")}>
              <option value="builtin">{t("Template bawaan")}</option>
              <option value="custom" disabled={!data.custom}>{t("Template sendiri")}</option>
            </Select>
            <p className="mt-2 text-xs text-ink-muted">
              A4 · {t("{count} pemain · {capacity} baris", { count: sheet.rows.length, capacity })}
            </p>
          </div>
          <input type="file" hidden accept="image/jpeg,image/png,image/webp" ref={fileInput}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) upload(file);
            }} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => fileInput.current?.click()}>
              <ImageUp /> {data.custom ? t("Ganti template") : t("Unggah template")}
            </Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing(true)}>
              <Move /> {t("Atur posisi isian")}
            </Button>
          </div>
          <p className="text-xs text-ink-muted">{t("Template dan posisi isian dipakai bersama untuk semua KU di SSB dan turnamen ini.")}</p>
          {!fits && <p className="rounded-xl bg-warn/10 p-3 text-sm text-ink" role="alert">
            {sheet.rows.length ? t("DSP berisi {count} pemain. Template ini hanya memuat {capacity} pemain. Pilih atau unggah template yang sesuai.",
              { count: sheet.rows.length, capacity }) : t("DSP tidak tersedia untuk dicetak.")}
          </p>}
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button disabled={busy || !fits} onClick={() => output(false)}><Printer /> {t("Cetak")}</Button>
            <Button variant="outline" disabled={busy || !fits} onClick={() => output(true)}><Download /> {t("Unduh PDF")}</Button>
          </div>
        </CardContent>
      </Card>
      <div className="relative mx-auto aspect-[210/297] w-full max-w-[42rem] bg-white shadow-sm">
        <div className="absolute inset-0 flex items-center justify-center">
          <div style={{ width: `${Math.min(1, (template.width / template.height) * (297 / 210)) * 100}%` }}>
            <PrintPreview {...template} className="rounded-none shadow-none ring-0" record={sheet} />
          </div>
        </div>
      </div>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent title={t("Atur posisi isian · {kind}", { kind: "DSP" })} className="max-w-6xl">
          {editing && <TemplateEditor kind="dsp" builtin={builtin} template={template} sample={sheet}
            onDone={() => setEditing(false)}
            onSave={(layout) => saveDspLayout(sheet.id, template.imageId, layout)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
