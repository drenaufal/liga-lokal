"use client";

import { TypedDeleteDialog } from "../../../kompetisi/typed-delete-dialog";
import { deletePlayer } from "../actions";
import type { PlayerDeleteImpact } from "@/lib/queries/registry";
import { useT } from "@/lib/i18n/client";

/**
 * t("Hapus pemain"): sits next to "Ubah data" on the profile. Spells out what goes with the
 * player and asks for his name before anything is deleted. Blocked while he is in a match in play.
 */
export function DeletePlayer({ playerId, name, impact }: { playerId: string; name: string; impact: PlayerDeleteImpact }) {
  const t = useT();
  return (
    <TypedDeleteDialog
      triggerLabel={t("Hapus")}
      title={t("Hapus pemain ini?")}
      name={name}
      confirmText={name.trim()}
      confirmLabel={t("Ketik nama pemain untuk konfirmasi")}
      items={[
        [t("pertandingan yang diikuti"), impact.matches],
        [t("kejadian pertandingan"), impact.events],
        [t("skuad KU"), impact.squads],
        [t("lencana"), impact.badges],
      ]}
      note={t("Statistik, riwayat, foto, dan dokumen pemain ikut terhapus. Kejadian pertandingan tetap tercatat tanpa nama pemain, sehingga skor tidak berubah.")}
      blockedReason={
        impact.live > 0 ? t("Pemain ini sedang bermain di pertandingan yang berlangsung. Akhiri pertandingan dahulu.") : null
      }
      errorTitle={t("Gagal menghapus pemain")}
      onDelete={(typed) => {
        const fd = new FormData();
        fd.set("id", playerId);
        fd.set("confirm", typed);
        return deletePlayer(fd); // redirects to the list when done
      }}
    />
  );
}
