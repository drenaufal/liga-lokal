"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/client";
import type { PublicMatchStats } from "@/lib/queries/public-match";
import { ClubCrest } from "./club-crest";
import { MatchStatisticsBody } from "./match-statistics-body";

type State = { status: "idle" | "loading" | "error" } | { status: "ready"; data: PublicMatchStats };

/**
 * A finished match on the open competition pages, for a visitor without an account: the card (or
 * row) becomes a button that opens the match statistics in a pop-up. Nothing else of the match
 * console is shown. The numbers are fetched on the first open from `/api/matches/<id>/statistik`.
 */
export function PublicMatchStats({
  matchId,
  className,
  children,
  label,
}: {
  matchId: string;
  className?: string;
  children: React.ReactNode;
  /** Accessible name of the trigger, e.g. "PSB vs GAR". */
  label?: string;
}) {
  const { t, fmt } = useI18n();
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState<State>({ status: "idle" });

  const load = React.useCallback(async () => {
    setState({ status: "loading" });
    try {
      const res = await fetch(`/api/matches/${matchId}/statistik`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setState({ status: "ready", data: (await res.json()) as PublicMatchStats });
    } catch {
      setState({ status: "error" });
    }
  }, [matchId]);

  const show = () => {
    setOpen(true);
    if (state.status === "idle" || state.status === "error") void load();
  };

  const d = state.status === "ready" ? state.data : null;
  const shootout = d && d.homeScore === d.awayScore && d.homePenalties != null && d.awayPenalties != null
    ? t("{home}–{away} pen", { home: d.homePenalties, away: d.awayPenalties })
    : null;

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-label={label ? t("Statistik pertandingan {match}", { match: label }) : t("Statistik Pertandingan")}
        title={t("Lihat statistik pertandingan")}
        onClick={show}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            show();
          }
        }}
        className={cn("cursor-pointer", className)}
      >
        {children}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={t("Statistik Pertandingan")} description={d ? [d.competition, d.ku, fmt.date(d.scheduledAt, { dateStyle: "medium" })].filter(Boolean).join(" · ") : undefined} className="max-w-md">
          {state.status === "ready" && d ? (
            <div className="space-y-5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-surface-2/70 p-3">
                <Team club={d.home} fallback={t("Tuan rumah")} />
                <div className="flex flex-col items-center">
                  <span className="whitespace-nowrap font-display text-3xl leading-none tabular-nums">
                    {d.homeScore}<span className="mx-1 text-ink-muted">–</span>{d.awayScore}
                  </span>
                  {shootout && <span className="mt-1 text-[10px] font-semibold text-ink-muted">{shootout}</span>}
                  <span className="mt-1.5 rounded-full bg-night px-2 py-0.5 text-[9px] font-bold text-white">{t("Selesai")}</span>
                </div>
                <Team club={d.away} fallback={t("Tamu")} />
              </div>
              <MatchStatisticsBody stats={d.stats} possession={d.possession} homeShort={d.home?.short ?? null} awayShort={d.away?.short ?? null} t={t} />
            </div>
          ) : state.status === "error" ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center text-xs text-ink-muted">
              <p>{t("Statistik tidak dapat dimuat.")}</p>
              <button type="button" onClick={() => void load()} className="rounded-full bg-surface-2 px-3 py-1.5 font-semibold text-ink hover:bg-elevated">
                {t("Coba lagi")}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-muted">
              <Loader2 className="size-4 animate-spin" /> {t("Memuat statistik…")}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Team({ club, fallback }: { club: PublicMatchStats["home"]; fallback: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      <ClubCrest logoUrl={club?.logo} short={club?.short} size={44} />
      <span className="line-clamp-2 text-xs font-semibold text-ink">{club?.name ?? fallback}</span>
    </div>
  );
}
