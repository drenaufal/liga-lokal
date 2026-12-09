"use client";

import { useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { refreshMatchPlayers } from "./actions";
import { useT } from "@/lib/i18n/client";

/** One button that pulls the players of this match again from the registry (numbers, new cadangan). */
export function RefreshPlayersButton({ matchId }: { matchId: string }) {
  const t = useT();
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      try {
        const r = await refreshMatchPlayers(matchId);
        toast.success(
          t("Data pemain ditarik ulang"),
          r.updated + r.added + r.removed === 0
            ? t("Semua data pemain sudah terbaru.")
            : t("{updated} diperbarui · {added} ditambahkan · {removed} dikeluarkan", r),
        );
      } catch (e) {
        toast.error(t("Gagal menarik data pemain"), e instanceof Error ? e.message : undefined);
      }
    });

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={run}
      disabled={pending}
      title={t("Ambil ulang nomor punggung dan daftar pemain dari master pemain")}
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
      {t("Tarik ulang data pemain")}
    </Button>
  );
}
