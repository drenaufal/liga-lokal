"use client";

import * as React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ChevronDown,
  Ellipsis,
  Flag,
  Goal,
  Minus,
  Sparkles,
  Users,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { MATCH_EVENT_STYLE } from "@/components/app/match-event-style";
import { ClubCrest } from "@/components/app/club-crest";
import { cn } from "@/lib/utils";
import { EVENT_LABEL } from "@/lib/status";
import { positionText } from "@/lib/positions";
import { useT } from "@/lib/i18n/client";
import { msg, type MessageId } from "@/lib/i18n/translate";
import { emptyTeamCounts, type QuickType, type TeamCounterType, type TeamCounts } from "@/lib/quick-events";
import { emptyTally, type PlayerTally } from "@/lib/match-tally";
import { EventForm, type ClubMini, type MatchClock, type RosterPlayer } from "./event-entry";
import { quickEvent, teamEvent, undoEvent, undoTeamEvent } from "./actions";

export type TeamSheet = {
  club: ClubMini;
  side: "home" | "away";
  players: RosterPlayer[];
};

export type { PlayerTally };

const GROUP_LABEL = { playing: msg("Di lapangan"), bench: msg("Cadangan"), subbed: msg("Sudah diganti"), off: msg("Dikeluarkan") };

/** Show the tap immediately; the server's numbers replace it a moment later. */
function applyQuick(cur: Record<string, PlayerTally>, a: { playerId: string; type: QuickType }) {
  const tally = { ...(cur[a.playerId] ?? emptyTally()) };
  switch (a.type) {
    case "goal":
      tally.goals++;
      break;
    case "assist":
      tally.assists++;
      break;
    case "shot_on":
      tally.shotsOn++;
      break;
    case "shot_off":
      tally.shotsOff++;
      break;
    case "interception":
      tally.interceptions++;
      break;
  }
  return { ...cur, [a.playerId]: tally };
}

/** Same idea for the team counters: +1 / −1 shows at once, the server's count follows. */
function applyTeam(cur: Record<string, TeamCounts>, a: { clubId: string; type: TeamCounterType; delta: 1 | -1 }) {
  const counts = { ...(cur[a.clubId] ?? emptyTeamCounts()) };
  counts[a.type] = Math.max(0, counts[a.type] + a.delta);
  return { ...cur, [a.clubId]: counts };
}

type QuickButtonDef = {
  type: QuickType;
  label: MessageId;
  full: MessageId;
  icon: React.ComponentType<{ className?: string }>;
  tile: string;
  count: (tally: PlayerTally) => number;
};

/**
 * Saves are derived from opposing shots and have no recording button. Cards are recorded through
 * the ⋯ button only, so a card is never given by a stray tap. Labels are message ids.
 */
const QUICK: QuickButtonDef[] = [
  { type: "goal", label: msg("Gol"), full: msg("Gol"), ...MATCH_EVENT_STYLE.goal, count: (x) => x.goals },
  { type: "assist", label: msg("Assist"), full: msg("Assist"), ...MATCH_EVENT_STYLE.assist, count: (x) => x.assists },
  { type: "shot_on", label: msg("Tepat"), full: msg("Tembakan tepat sasaran"), ...MATCH_EVENT_STYLE.shot_on, count: (x) => x.shotsOn },
  { type: "interception", label: msg("Intersep::tombol"), full: msg("Intersep"), ...MATCH_EVENT_STYLE.interception, count: (x) => x.interceptions },
  { type: "shot_off", label: msg("Meleset"), full: msg("Tembakan meleset"), ...MATCH_EVENT_STYLE.shot_off, count: (x) => x.shotsOff },
];

/** Team counters: they count for the match only, never for a player. */
const TEAM_COUNTERS: { type: TeamCounterType; label: MessageId; icon: React.ComponentType<{ className?: string }>; tile: string }[] = [
  { type: "foul", label: msg("Pelanggaran"), ...MATCH_EVENT_STYLE.foul },
  { type: "corner", label: msg("Sudut"), ...MATCH_EVENT_STYLE.corner },
  { type: "pass", label: msg("Passing"), ...MATCH_EVENT_STYLE.pass },
];

export function PlayerList({
  matchId,
  clock,
  home,
  away,
  tallies,
  teamCounts,
  canRecord,
  canQuick,
  hint,
  headerAction,
}: {
  matchId: string;
  clock: MatchClock;
  home: TeamSheet;
  away: TeamSheet;
  tallies: Record<string, PlayerTally>;
  /** Fouls, corners and passes per club (team counters). */
  teamCounts: Record<string, TeamCounts>;
  /** May open the full "Catat Kejadian" form (role allows it and the match has kicked off). */
  canRecord: boolean;
  /** May use the one-tap buttons: the match is in play. */
  canQuick: boolean;
  /** Shown instead of the usage hint when recording is unavailable. */
  hint?: string;
  /** Extra control in the card header (e.g. pulling the players again). */
  headerAction?: React.ReactNode;
}) {
  const t = useT();
  // undefined = closed · null = team-level event · object = a specific player
  const [target, setTarget] = React.useState<{ id: string; clubId: string } | null | undefined>(undefined);
  const [side, setSide] = React.useState<"home" | "away">("home");
  const [benchOpen, setBenchOpen] = React.useState(false);
  const [initialType, setInitialType] = React.useState<string | undefined>();
  const [, start] = React.useTransition();
  const [inFlight, setInFlight] = React.useState<ReadonlySet<string>>(new Set());
  const [shown, addOptimistic] = React.useOptimistic(tallies, applyQuick);
  const [teamShown, addTeamOptimistic] = React.useOptimistic(teamCounts, applyTeam);

  const rosters = React.useMemo(
    () => ({ [home.club.id]: home.players, [away.club.id]: away.players }),
    [home, away],
  );
  const team = side === "home" ? home : away;

  const undo = (eventId: string) =>
    start(async () => {
      try {
        await undoEvent({ matchId, eventId });
        toast.success(t("Kejadian dibatalkan"));
      } catch (e) {
        toast.error(t("Gagal membatalkan"), e instanceof Error ? e.message : undefined);
      }
    });

  /** The goal pop-up: which scorer it is for (direct / non direct + assister is asked there). */
  const [goalFor, setGoalFor] = React.useState<{ sheet: TeamSheet; p: RosterPlayer } | null>(null);

  /**
   * One tap. A goal is only sent from the goal pop-up, with `assist`: `null` = direct, a team-mate
   * = non direct (the assist is recorded with it).
   */
  const fire = (sheet: TeamSheet, p: RosterPlayer, def: QuickButtonDef, assist?: RosterPlayer | null) => {
    const key = `${p.id}:${def.type}`;
    if (inFlight.has(key)) return; // ignore a double tap on the same button
    setInFlight((s) => new Set(s).add(key));
    start(async () => {
      addOptimistic({ playerId: p.id, type: def.type });
      if (def.type === "goal" && assist) addOptimistic({ playerId: assist.id, type: "assist" });
      try {
        const r = await quickEvent({
          matchId,
          clubId: sheet.club.id,
          playerId: p.id,
          type: def.type,
          ...(def.type === "goal" ? { assistPlayerId: assist?.id ?? null } : {}),
        });
        const label = EVENT_LABEL[r.type] ? t.dyn(EVENT_LABEL[r.type]) : t(def.full);
        const how = def.type !== "goal"
          ? r.linked ? ` · ${t("terhubung dengan gol/assist")}` : ""
          : assist
            ? ` · ${t("assist {name}", { name: `${assist.number ? `#${assist.number} ` : ""}${assist.name}` })}`
            : ` · ${t("Direct")}`;
        toast.success(
          t("{label} · menit {minute}'", { label, minute: r.minute }),
          `${p.number ? `#${p.number} ` : ""}${p.name} (${sheet.club.short})${how}`,
          { duration: 8000, action: { label: t("Batalkan"), onClick: () => undo(r.eventId) } },
        );
      } catch (e) {
        toast.error(t("Gagal mencatat"), e instanceof Error ? e.message : undefined);
      } finally {
        setInFlight((s) => {
          const n = new Set(s);
          n.delete(key);
          return n;
        });
      }
    });
  };

  /** +1 on a team counter. Rapid taps are fine (passes): each one is sent, in order. */
  const fireTeam = (sheet: TeamSheet, type: TeamCounterType, label: string) =>
    start(async () => {
      addTeamOptimistic({ clubId: sheet.club.id, type, delta: 1 });
      try {
        const r = await teamEvent({ matchId, clubId: sheet.club.id, type });
        // passes are tapped constantly — the number on the button is the feedback
        if (type !== "pass") toast.success(t("{label} · menit {minute}'", { label, minute: r.minute }), sheet.club.name);
      } catch (e) {
        toast.error(t("Gagal mencatat"), e instanceof Error ? e.message : undefined);
      }
    });

  /** −1 on a team counter: removes that club's latest one. */
  const undoTeam = (sheet: TeamSheet, type: TeamCounterType, label: string) => {
    const key = `${sheet.club.id}:${type}:undo`;
    if (inFlight.has(key)) return;
    setInFlight((s) => new Set(s).add(key));
    start(async () => {
      addTeamOptimistic({ clubId: sheet.club.id, type, delta: -1 });
      try {
        await undoTeamEvent({ matchId, clubId: sheet.club.id, type });
        toast.success(t("{label} dikurangi satu", { label }), sheet.club.name);
      } catch (e) {
        toast.error(t("Gagal membatalkan"), e instanceof Error ? e.message : undefined);
      } finally {
        setInFlight((s) => {
          const n = new Set(s);
          n.delete(key);
          return n;
        });
      }
    });
  };

  const groups = (["playing", "bench", "subbed", "off"] as const)
    .map((role) => ({ role, players: team.players.filter((p) => p.state === role) }))
    .filter((g) => g.players.length);
  // The team counters sit between the players on the pitch and the substitutes.
  const showTeam = canRecord && groups.length > 0;
  const teamPanel = showTeam ? (
    <TeamCounterPanel
      key="team"
      club={team.club}
      counts={teamShown[team.club.id] ?? emptyTeamCounts()}
      inFlight={inFlight}
      onAdd={(type, label) => fireTeam(team, type, label)}
      onUndo={(type, label) => undoTeam(team, type, label)}
    />
  ) : null;
  const pitchFirst = groups[0]?.role === "playing";

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-4" /> {t("Daftar Pemain")}
          </CardTitle>
          <CardDescription className="mt-1">
            {canQuick
              ? t("Pilih klub, lalu ketuk tombol di samping nomor punggung — kejadian langsung masuk lini masa pada menit berjalan. Kartu dicatat lewat tombol ⋯.")
              : canRecord
                ? t("Pertandingan tidak sedang berjalan. Gunakan “Catat kejadian” untuk menambah atau mengoreksi.")
                : hint}
          </CardDescription>
        </div>
        {(canRecord || headerAction) && (
          <div className="flex flex-wrap items-center gap-2">
            {headerAction}
            {canRecord && (
              <Button size="sm" variant="outline" onClick={() => { setInitialType(undefined); setTarget(null); }}>
                <Flag className="size-3.5" /> {t("Kejadian Tim")}
              </Button>
            )}
          </div>
        )}
      </CardHeader>

      <CardContent className="@container space-y-3">
        {/* Club filter */}
        <div role="tablist" aria-label={t("Pilih klub")} className="grid grid-cols-2 gap-2">
          {[home, away].map((sheet) => {
            const active = side === sheet.side;
            return (
              <button
                key={sheet.club.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSide(sheet.side)}
                className={cn(
                  "flex min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition-colors",
                  active ? "border-night bg-night text-white" : "border-line bg-surface hover:border-ink/30",
                )}
              >
                <ClubCrest logoUrl={sheet.club.logo} short={sheet.club.short} size={56} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{sheet.club.name}</span>
                  <span className={cn("block text-[11px]", active ? "text-white/65" : "text-ink-muted")}>
                    {sheet.side === "home" ? t("Tuan rumah") : t("Tamu")} · {t("{n} pemain", { n: sheet.players.length })}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {groups.length === 0 && (
          <div className="rounded-2xl bg-surface-2 px-3 py-10 text-center text-xs text-ink-muted">
            <p>{t("Belum ada pemain dipilih untuk {club} pada pertandingan ini.", { club: team.club.name })}</p>
            <p className="mt-2">{t("Pilih pemain di bagian “Pilih pemain pertandingan” sebelum kick-off.")}</p>
          </div>
        )}

        {!pitchFirst && teamPanel}
        {groups.map((g) => {
          const collapsible = g.role === "bench";
          const open = !collapsible || benchOpen;
          const heading = `${t.dyn(GROUP_LABEL[g.role])} · ${g.players.length}`;
          return (
          <React.Fragment key={g.role}>
          <section>
            {collapsible ? (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setBenchOpen((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl px-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted transition-colors hover:text-ink"
              >
                {heading}
                <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
              </button>
            ) : (
              <p className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">{heading}</p>
            )}
            {open && <ul className="space-y-2">
              {g.players.map((p) => (
                <li key={p.id}>
                  <PlayerCard
                    p={p}
                    tally={shown[p.id]}
                    canQuick={canQuick}
                    canRecord={canRecord}
                    inFlight={inFlight}
                    onQuick={(def) => (def.type === "goal" ? setGoalFor({ sheet: team, p }) : fire(team, p, def))}
                    onMore={() => { setInitialType(undefined); setTarget({ id: p.id, clubId: team.club.id }); }}
                    onSubstitute={() => { setInitialType("substitution"); setTarget({ id: p.id, clubId: team.club.id }); }}
                  />
                </li>
              ))}
            </ul>}
          </section>
          {g.role === "playing" && teamPanel}
          </React.Fragment>
          );
        })}
      </CardContent>

      <Dialog
        open={target !== undefined}
        onOpenChange={(v) => {
          if (!v) setTarget(undefined);
        }}
      >
        <DialogContent
          title={t("Catat Kejadian")}
          description={
            target === null
              ? t("Kejadian tim seperti tendangan sudut atau offside — atau pilih pemain secara manual.")
              : t("Untuk kartu kuning / merah dan kejadian lain: pergantian, penalti, gol bunuh diri, pelanggaran.")
          }
          className="max-w-md"
        >
          {target !== undefined && (
            <EventForm
              matchId={matchId}
              clock={clock}
              homeClub={home.club}
              awayClub={away.club}
              rosters={rosters}
              player={target}
              initialType={initialType}
              onDone={() => setTarget(undefined)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={goalFor !== null} onOpenChange={(v) => { if (!v) setGoalFor(null); }}>
        <DialogContent
          title={t("Catat Gol")}
          description={goalFor ? t("Gol {name} ({club}) — direct atau non direct?", { name: `${goalFor.p.number ? `#${goalFor.p.number} ` : ""}${goalFor.p.name}`, club: goalFor.sheet.club.short }) : undefined}
          className="max-w-md"
        >
          {goalFor && (
            <GoalChoice
              key={goalFor.p.id}
              teamMates={goalFor.sheet.players.filter((x) => x.id !== goalFor.p.id && x.state === "playing" && !((shown[x.id]?.red ?? 0) > 0))}
              onSave={(assist) => {
                const { sheet, p } = goalFor;
                setGoalFor(null);
                fire(sheet, p, QUICK[0], assist);
              }}
              onCancel={() => setGoalFor(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/**
 * The goal pop-up: "Direct" saves the goal at once; "Non direct" asks who gave the assist (a
 * team-mate on the pitch) and the goal is only saved once one is picked.
 */
function GoalChoice({
  teamMates,
  onSave,
  onCancel,
}: {
  teamMates: RosterPlayer[];
  onSave: (assist: RosterPlayer | null) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [mode, setMode] = React.useState<"assisted" | null>(null);
  const [assist, setAssist] = React.useState<RosterPlayer | null>(null);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onSave(null)}
          className={cn(
            "flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl text-sm font-bold outline-none transition-all focus-visible:ring-2 focus-visible:ring-brand/50 active:scale-95",
            MATCH_EVENT_STYLE.goal.tile,
          )}
        >
          <Goal className="size-6" />
          {t("Direct")}
          <span className="text-[10px] font-medium opacity-80">{t("Tanpa assist — langsung simpan")}</span>
        </button>
        <button
          type="button"
          aria-pressed={mode === "assisted"}
          onClick={() => setMode("assisted")}
          className={cn(
            "flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl text-sm font-bold outline-none transition-all focus-visible:ring-2 focus-visible:ring-brand/50 active:scale-95",
            mode === "assisted" ? "bg-block-blue text-white ring-2 ring-night" : MATCH_EVENT_STYLE.assist.tile,
          )}
        >
          <Sparkles className="size-6" />
          {t("Non direct")}
          <span className="text-[10px] font-medium opacity-80">{t("Dengan assist — pilih pemberinya")}</span>
        </button>
      </div>

      {mode === "assisted" && (
        <section aria-label={t("Pemberi assist")} className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">{t("Pemberi assist (wajib)")}</p>
          {teamMates.length === 0 ? (
            <p className="rounded-xl bg-surface-2 px-3 py-4 text-center text-xs text-ink-muted">
              {t("Tidak ada rekan setim di lapangan yang bisa dipilih. Catat sebagai gol direct.")}
            </p>
          ) : (
            <ul className="grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
              {teamMates.map((x) => {
                const picked = assist?.id === x.id;
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      aria-pressed={picked}
                      onClick={() => setAssist(x)}
                      className={cn(
                        "flex w-full min-w-0 items-center gap-2.5 rounded-xl p-2 text-left ring-1 transition-colors",
                        picked ? "bg-night text-white ring-night" : "bg-surface ring-line hover:bg-surface-2",
                      )}
                    >
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-full font-display text-base leading-none", picked ? "bg-white text-night" : "bg-night text-white")}>
                        {x.number ?? "–"}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold">{x.name}</span>
                        <span className={cn("block truncate text-[10px]", picked ? "text-white/70" : "text-ink-muted")}>{positionText(x.position, t)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel}>{t("Batal")}</Button>
        {mode === "assisted" && (
          <Button size="sm" disabled={!assist} onClick={() => assist && onSave(assist)}>
            <Goal className="size-3.5" /> {t("Simpan gol")}
          </Button>
        )}
      </div>
    </div>
  );
}

function PlayerCard({
  p,
  tally,
  canQuick,
  canRecord,
  inFlight,
  onQuick,
  onMore,
  onSubstitute,
}: {
  p: RosterPlayer;
  tally?: PlayerTally;
  canQuick: boolean;
  canRecord: boolean;
  inFlight: ReadonlySet<string>;
  onQuick: (def: QuickButtonDef) => void;
  onMore: () => void;
  onSubstitute: () => void;
}) {
  const t = useT();
  const tl = tally ?? emptyTally();
  const sentOff = tl.red > 0;
  const inactive = sentOff || p.state !== "playing";

  const positionLabel = positionText(p.position, t);
  const sideButtons = canQuick && (
    <>
      <button type="button" disabled={inactive} onClick={onSubstitute} title={t("Pergantian")} aria-label={t("Ganti {name}", { name: p.name })} className="grid size-10 shrink-0 place-items-center rounded-full bg-block-pink text-ink disabled:opacity-40"><ArrowLeftRight className="size-4" /></button>
      <MoreButton name={p.name} onClick={onMore} disabled={inactive} />
    </>
  );

  return (
    <div className={cn("rounded-2xl bg-surface-2/70 p-3", sentOff && "bg-brand/5 ring-1 ring-brand/20")}>
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-center">
        <div className="flex min-w-0 items-center gap-3 @2xl:w-60 @2xl:flex-none">
          <span
            className={cn(
              "relative grid size-12 shrink-0 place-items-center rounded-full font-display text-xl leading-none",
              p.state === "bench" ? "bg-elevated text-ink-secondary" : "bg-night text-white",
            )}
          >
            {p.number ?? "–"}
            {p.captain && (
              <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-brand text-[8px] font-bold text-white">
                C
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold">{p.name}</p>
            <p className="text-[11px] text-ink-muted">
              <span aria-hidden="true" title={positionLabel}>{p.position || "—"}</span>
              <span className="sr-only">{positionLabel}</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted empty:hidden">
              {tl.saves > 0 && <span className="font-semibold text-success">{t("{n} save", { n: tl.saves })}</span>}
              <Tags tally={tl} full={!canQuick} />
            </div>
          </div>
          {/* On phones, substitution and ⋯ stay next to the player details. */}
          {sideButtons && <span className="flex shrink-0 gap-1.5 @2xl:hidden">{sideButtons}</span>}
        </div>

        {canQuick ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <div className="grid flex-1 grid-cols-5 gap-1.5 @2xl:gap-1">
              {QUICK.map((def) => (
                <QuickButton
                  key={def.type}
                  def={def}
                  name={p.name}
                  count={def.count(tl)}
                  disabled={inactive || inFlight.has(`${p.id}:${def.type}`)}
                  onClick={() => onQuick(def)}
                />
              ))}
            </div>
            <span className="hidden shrink-0 gap-1.5 @2xl:flex">{sideButtons}</span>
          </div>
        ) : (
          canRecord && (
            <Button size="sm" variant="outline" disabled={inactive} onClick={onMore} className="self-start @4xl:self-center">
              <Ellipsis className="size-3.5" /> {t("Catat kejadian")}
            </Button>
          )
        )}
      </div>
      {sentOff && canQuick && (
        <p className="mt-2 text-[11px] font-medium text-brand">{t("Dikeluarkan dari lapangan — tombol dinonaktifkan.")}</p>
      )}
    </div>
  );
}

function QuickButton({
  def,
  name,
  count,
  disabled,
  onClick,
}: {
  def: QuickButtonDef;
  name: string;
  count: number;
  disabled: boolean;
  onClick: () => void;
}) {
  const t = useT();
  const Icon = def.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={t(def.full)}
      aria-label={`${t(def.full)} — ${name}${count ? ` (${count})` : ""}`}
      className={cn(
        "relative flex h-14 w-full min-w-0 select-none flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold leading-none outline-none transition-all focus-visible:ring-2 focus-visible:ring-brand/50 active:scale-95 disabled:pointer-events-none disabled:opacity-40",
        def.tile,
      )}
    >
      <Icon className="size-[18px]" />
      {t(def.label)}
      {count > 0 && (
        <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-night px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-surface-2">
          {count}
        </span>
      )}
    </button>
  );
}

/**
 * Fouls, corners and passes of the selected club. A tap adds one at the current minute; the small
 * "−" takes the latest one back. They count for the match only (statistics and ball possession).
 */
function TeamCounterPanel({
  club,
  counts,
  inFlight,
  onAdd,
  onUndo,
}: {
  club: ClubMini;
  counts: TeamCounts;
  inFlight: ReadonlySet<string>;
  onAdd: (type: TeamCounterType, label: string) => void;
  onUndo: (type: TeamCounterType, label: string) => void;
}) {
  const t = useT();
  return (
    <section aria-label={t("Catatan tim {club}", { club: club.name })} className="rounded-2xl border border-dashed border-line p-3">
      <p className="px-1 pb-2 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
        {t("Catatan tim · {club}", { club: club.short })}
        <span className="ml-1 font-normal normal-case tracking-normal">{t("— tidak masuk ke statistik pemain")}</span>
      </p>
      <div className="grid grid-cols-3 gap-2">
        {TEAM_COUNTERS.map((c) => {
          const label = t(c.label);
          const n = counts[c.type];
          const Icon = c.icon;
          return (
            <div key={c.type} className="relative">
              <button
                type="button"
                onClick={() => onAdd(c.type, label)}
                aria-label={t("Tambah {label} untuk {club} (sekarang {n})", { label, club: club.name, n })}
                className={cn(
                  "flex h-16 w-full select-none flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold leading-none outline-none transition-all focus-visible:ring-2 focus-visible:ring-brand/50 active:scale-95",
                  c.tile,
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Icon className="size-4" />
                  <span className="font-display text-xl tabular-nums leading-none">{n}</span>
                </span>
                {label}
              </button>
              <button
                type="button"
                onClick={() => onUndo(c.type, label)}
                disabled={n === 0 || inFlight.has(`${club.id}:${c.type}:undo`)}
                title={t("Kurangi satu")}
                aria-label={t("Kurangi {label} {club} satu", { label, club: club.name })}
                className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-surface text-ink-secondary shadow-sm ring-1 ring-line transition-colors hover:text-ink disabled:opacity-0"
              >
                <Minus className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function MoreButton({ name, onClick, disabled }: { name: string; onClick: () => void; disabled: boolean }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={t("Kartu kuning / merah dan kejadian lain (pergantian, penalti, gol bunuh diri, pelanggaran…)")}
      aria-label={t("Kejadian lain untuk {name}", { name })}
      className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-ink-secondary ring-1 ring-line transition-colors hover:bg-elevated hover:text-ink disabled:opacity-40"
    >
      <Ellipsis className="size-4" />
    </button>
  );
}

/**
 * Small status tags. While the one-tap buttons are shown they carry the goal / assist counts, so
 * then only cards, own goals and substitutions appear. Cards have no button, so they always show.
 */
function Tags({ tally, full }: { tally: PlayerTally; full: boolean }) {
  const t = useT();
  const items: React.ReactNode[] = [];
  if (full) {
    if (tally.goals)
      items.push(
        <Tag key="g" className="bg-brand text-white" title={t("{n} gol", { n: tally.goals })}>
          {tally.goals > 1 ? `${tally.goals} ` : ""}{t("Gol")}
        </Tag>,
      );
    if (tally.ownGoals)
      items.push(
        <Tag key="og" className="bg-night text-white" title={t("{n} gol bunuh diri", { n: tally.ownGoals })}>
          OG
        </Tag>,
      );
    if (tally.assists)
      items.push(
        <Tag key="a" className="bg-block-blue text-white" title={t("{n} assist", { n: tally.assists })}>
          {tally.assists > 1 ? `${tally.assists} ` : ""}A
        </Tag>,
      );
  } else if (tally.ownGoals) {
    items.push(
      <Tag key="og" className="bg-night text-white" title={t("{n} gol bunuh diri", { n: tally.ownGoals })}>
        OG
      </Tag>,
    );
  }
  for (let i = 0; i < tally.yellow; i++)
    items.push(
      <span key={`y${i}`} role="img" title={t("Kartu kuning")} aria-label={t("Kartu kuning")} className="h-3.5 w-2.5 rounded-[2px] bg-block-yellow ring-1 ring-black/10" />,
    );
  for (let i = 0; i < tally.red; i++)
    items.push(
      <span key={`r${i}`} role="img" title={t("Kartu merah")} aria-label={t("Kartu merah")} className="h-3.5 w-2.5 rounded-[2px] bg-brand ring-1 ring-black/10" />,
    );
  if (tally.subOn != null)
    items.push(
      <Tag key="in" className="bg-success/12 text-success" title={t("Masuk menit {n}", { n: tally.subOn })}>
        <ArrowDownLeft className="size-3" />
        {tally.subOn}&rsquo;
      </Tag>,
    );
  if (tally.subOff != null)
    items.push(
      <Tag key="out" className="bg-danger/10 text-danger" title={t("Keluar menit {n}", { n: tally.subOff })}>
        <ArrowUpRight className="size-3" />
        {tally.subOff}&rsquo;
      </Tag>,
    );
  if (!items.length) return null;
  return <span className="flex flex-wrap items-center gap-1">{items}</span>;
}

function Tag({
  children,
  className,
  title,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 text-[10px] font-bold tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}
