"use client";

import * as React from "react";
import { useActionState } from "react";
import {
  BookOpen,
  GraduationCap,
  IdCard,
  Loader2,
  Save,
  ScrollText,
  UserPlus,
  Users,
} from "lucide-react";
import { checkNisn, createPlayer, updatePlayer, type PlayerFormState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Select, Field } from "@/components/ui/input";
import { ImageUpload } from "@/components/app/image-upload";
import { DocumentUpload, type DocumentMeta } from "@/components/app/document-upload";
import { FootPicker, type Foot } from "@/components/app/foot-icon";
import { POSITION_LINES, POSITION_NAME } from "@/lib/positions";
import { PLAYER_DOCUMENTS, type PlayerDocumentKey } from "@/lib/player-documents";
import { AGE_CATEGORY_TOLERANCE_YEARS, playerBirthYear, suggestAgeCategory, unmetCategoryBirthYear } from "@/lib/player-age-category";
import type { Player } from "@/lib/db/schema";
import { rich } from "@/lib/i18n/rich";
import { useT } from "@/lib/i18n/client";

type AgeOption = {
  id: string;
  code: string;
  /** Birth-year cutoff before the assignment tolerance. */
  birthYearFrom: number | null;
};

const DOC_ICON: Record<PlayerDocumentKey, React.ComponentType<{ className?: string }>> = {
  kiaUrl: IdCard,
  kkUrl: Users,
  aktaUrl: ScrollText,
  ijazahUrl: GraduationCap,
  raporUrl: BookOpen,
};

export function PlayerForm({
  clubs,
  ageCategories,
  player,
  docMeta,
}: {
  clubs: { id: string; name: string }[];
  ageCategories: AgeOption[];
  /** When present the form edits this player instead of registering a new one. */
  player?: Player;
  /** File name / size of already-uploaded documents (only loaded for people who may open them). */
  docMeta?: Partial<Record<PlayerDocumentKey, DocumentMeta | null>>;
}) {
  const t = useT();
  const action = player ? updatePlayer.bind(null, player.id) : createPlayer;
  const [state, formAction, pending] = useActionState<PlayerFormState, FormData>(
    action,
    undefined,
  );
  const fe = state?.fieldErrors ?? {};
  const sv = state?.values ?? {};
  const val = (key: keyof Player & string) => {
    if (key in sv) return sv[key];
    const v = player?.[key];
    return v == null ? "" : String(v);
  };

  const [dob, setDob] = React.useState(val("dob"));
  const [ageId, setAgeId] = React.useState(val("ageCategoryId"));
  const birthYear = playerBirthYear(dob);
  const suggested = birthYear === null ? undefined : suggestAgeCategory(ageCategories, birthYear);
  const selected = ageCategories.find((a) => a.id === ageId);
  const unmetCutoff = selected ? unmetCategoryBirthYear(birthYear, selected.birthYearFrom) : null;
  const ageHint = birthYear === null
    ? undefined
    : suggested
      ? t("Saran untuk kelahiran {year}: {code}. Kategori hingga {n} tahun lebih muda bisa dipilih.", { year: birthYear, code: suggested.code, n: AGE_CATEGORY_TOLERANCE_YEARS })
      : ageCategories.some((a) => unmetCategoryBirthYear(birthYear, a.birthYearFrom) === null)
        ? t("Pilih kategori yang tersedia secara manual.")
        : t("Belum ada kategori untuk kelahiran {year}", { year: birthYear });

  const onDob = (value: string) => {
    setDob(value);
    const year = playerBirthYear(value);
    if (year === null) return;
    const current = ageCategories.find((a) => a.id === ageId);
    if (!current || unmetCategoryBirthYear(year, current.birthYearFrom) !== null) {
      setAgeId(suggestAgeCategory(ageCategories, year)?.id ?? "");
    }
  };

  /* NISN — required and unique; checked against the registry while typing. */
  const [nisn, setNisn] = React.useState(val("nisn"));
  const [nisnCheck, setNisnCheck] = React.useState<{ value: string; ok: boolean; message?: string } | null>(null);
  React.useEffect(() => {
    if (!/^\d{10}$/.test(nisn)) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const r = await checkNisn(nisn, player?.id);
        if (!cancelled) setNisnCheck({ value: nisn, ...(r.ok ? { ok: true } : { ok: false, message: r.message }) });
      } catch {
        if (!cancelled) setNisnCheck(null);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [nisn, player?.id]);
  // a result only counts for the exact NISN it was computed for
  const nisnState = nisnCheck && nisnCheck.value === nisn ? nisnCheck : null;
  const nisnError = fe.nisn ?? (nisnState && !nisnState.ok ? nisnState.message : undefined);

  /* A player can be registered with at most two clubs. */
  const [clubId, setClubId] = React.useState(val("clubId"));
  const [secondClubId, setSecondClubId] = React.useState(val("secondClubId"));
  const onPrimaryClub = (id: string) => {
    setClubId(id);
    if (id && id === secondClubId) setSecondClubId("");
  };

  return (
    <form action={formAction} className="space-y-6">
      <Section title={t("Identitas pemain")}>
        <div className="sm:col-span-2">
          <ImageUpload
            name="photoUrl"
            label={t("Foto pemain")}
            displayName={player?.fullName ?? t("Pemain Baru")}
            shape="square"
            defaultValue={player?.photoUrl}
          />
          {fe.photoUrl && <p className="mt-1 text-[11px] text-danger">{fe.photoUrl}</p>}
        </div>
        <Field label={t("Nama lengkap")} error={fe.fullName} className="sm:col-span-2">
          <Input name="fullName" required defaultValue={val("fullName")} placeholder={t("mis. Arya Pratama")} />
        </Field>
        <Field label={t("Nama panggilan")} error={fe.nickname}>
          <Input name="nickname" defaultValue={val("nickname")} placeholder={t("Opsional")} />
        </Field>
        <Field
          label={t("NISN (wajib)")}
          error={nisnError}
          hint={t("Nomor Induk Siswa Nasional · 10 digit · tidak boleh sama dengan pemain lain")}
        >
          <Input
            name="nisn"
            required
            value={nisn}
            onChange={(e) => setNisn(e.target.value.replace(/\D/g, "").slice(0, 10))}
            inputMode="numeric"
            minLength={10}
            maxLength={10}
            pattern="\d{10}"
            title={t("10 digit angka")}
            placeholder="0123456789"
            aria-invalid={!!nisnError}
            className="font-mono tracking-wider"
          />
          {nisnState?.ok && <p className="mt-1 text-[11px] text-success">{t("✓ NISN tersedia")}</p>}
        </Field>
        <Field label={t("Tanggal lahir")} error={fe.dob}>
          <Input name="dob" type="date" required defaultValue={val("dob")} onChange={(e) => onDob(e.target.value)} />
        </Field>
        <Field label={t("Tempat lahir")} error={fe.birthPlace}>
          <Input name="birthPlace" defaultValue={val("birthPlace")} placeholder={t("Kota kelahiran")} />
        </Field>
      </Section>

      <Section title={t("Profil bermain")}>
        <Field label={t("Posisi")} error={fe.position} hint={t("13 peran: kiper, bek, gelandang, dan penyerang")}>
          <Select name="position" required defaultValue={val("position")}>
            <option value="" disabled>
              {t("Pilih posisi…")}
            </option>
            {POSITION_LINES.map((l) => (
              <optgroup key={l.line} label={t.dyn(l.label)}>
                {l.roles.map((r) => (
                  <option key={r} value={r}>
                    {r} — {t.dyn(POSITION_NAME[r])}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label={t("Nomor punggung")} error={fe.jerseyNumber}>
          <Input name="jerseyNumber" type="number" min={1} max={99} defaultValue={val("jerseyNumber")} />
        </Field>
        <Field label={t("Kaki dominan")} error={fe.foot} className="sm:col-span-2">
          <FootPicker name="foot" defaultValue={(val("foot") || "right") as Foot} />
        </Field>
        <Field label={t("Tinggi (cm)")} error={fe.heightCm}>
          <Input name="heightCm" type="number" min={90} max={220} defaultValue={val("heightCm")} />
        </Field>
        <Field label={t("Berat (kg)")} error={fe.weightKg}>
          <Input name="weightKg" type="number" min={20} max={150} defaultValue={val("weightKg")} />
        </Field>
      </Section>

      <Section title={t("Klub & kategori")}>
        <Field label={t("Klub utama")} error={fe.clubId}>
          <Select name="clubId" value={clubId} onChange={(e) => onPrimaryClub(e.target.value)}>
            <option value="">{t("Tanpa klub")}</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t("Klub kedua (opsional)")}
          error={fe.secondClubId}
          hint={
            clubId
              ? t("Maksimal 2 klub. Statistik pemain dapat difilter per klub.")
              : t("Pilih klub utama dahulu untuk menambah klub kedua.")
          }
        >
          <Select
            name="secondClubId"
            value={secondClubId}
            onChange={(e) => setSecondClubId(e.target.value)}
            disabled={!clubId}
          >
            <option value="">{t("Tidak ada")}</option>
            {clubs
              .filter((c) => c.id !== clubId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field
          label={t("Kategori usia")}
          error={
            fe.ageCategoryId ??
            (selected && unmetCutoff !== null
              ? t("{code} hanya untuk kelahiran {from} ke atas — pilih kategori lain.", { code: selected.code, from: unmetCutoff })
              : undefined)
          }
          className="sm:col-span-2"
          hint={ageHint}
        >
          <Select name="ageCategoryId" value={ageId} onChange={(e) => setAgeId(e.target.value)} aria-invalid={unmetCutoff !== null}>
            <option value="">{t("Belum ditentukan")}</option>
            {ageCategories.map((a) => {
              const minimum = unmetCategoryBirthYear(birthYear, a.birthYearFrom);
              return (
                // Keep the saved category submittable so server validation can report its cutoff.
                <option key={a.id} value={a.id} disabled={minimum !== null && a.id !== ageId}>
                  {a.code}
                  {minimum !== null ? ` — ${t("lahir {year} atau setelahnya", { year: minimum })}` : ""}
                </option>
              );
            })}
          </Select>
        </Field>
      </Section>

      <Section title={t("Orang tua / wali")}>
        <Field label={t("Nama wali")} error={fe.guardianName}>
          <Input name="guardianName" defaultValue={val("guardianName")} placeholder={t("Orang tua / wali")} />
        </Field>
        <Field label={t("Kontak wali")} error={fe.guardianPhone}>
          <Input name="guardianPhone" defaultValue={val("guardianPhone")} placeholder="08xx" />
        </Field>
      </Section>

      <Section title={t("Dokumen pemain")}>
        <p className="rounded-lg bg-surface-2/60 px-3 py-2 text-[11px] leading-relaxed text-ink-muted sm:col-span-2">
          {rich(t("Dokumen bersifat <b>privat</b> — hanya admin & operator yang dapat membukanya. Boleh diunggah bertahap; kelengkapannya tampil di profil dan daftar pemain."), {
            b: (c) => <strong className="text-ink-secondary">{c}</strong>,
          })}
        </p>
        {PLAYER_DOCUMENTS.map((d) => (
          <div key={d.key} className="sm:col-span-2">
            <DocumentUpload
              name={d.key}
              label={t.dyn(d.label)}
              hint={t.dyn(d.hint)}
              icon={DOC_ICON[d.key]}
              defaultValue={player?.[d.key]}
              defaultMeta={docMeta?.[d.key]}
              error={fe[d.key]}
            />
          </div>
        ))}
      </Section>

      {state?.error && (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {state.error}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending || nisnState?.ok === false}>
          {pending ? <Loader2 className="animate-spin" /> : player ? <Save /> : <UserPlus />}
          {player ? t("Simpan perubahan") : t("Daftarkan pemain")}
        </Button>
        {player && (
          <Button variant="ghost" href={`/registry/pemain/${player.id}`}>
            {t("Batal")}
          </Button>
        )}
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
        {title}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
