import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { getGuestGrants } from "@/lib/auth/permissions";
import { homeHref } from "@/lib/nav";
import { logoutAction } from "@/app/(app)/actions";
import { EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Belum Ada Akses") };
}
export const dynamic = "force-dynamic";

/**
 * Where an account lands when its role has not been given access to any menu,
 * or where a guest lands when a public page has been turned off for visitors.
 */
export default async function NoAccessPage() {
  const { t } = await getI18n();
  const user = await getCurrentUser();

  if (!user) {
    const guestHome = homeHref({ role: "viewer", grants: await getGuestGrants() });
    return (
      <div className="mx-auto max-w-lg pt-10">
        <EmptyState
          icon={LockKeyhole}
          title={t("Halaman ini tidak tersedia tanpa login")}
          description={t("Akses publik untuk halaman ini sedang dibatasi. Silakan masuk ke akun Anda untuk melanjutkan.")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild size="sm">
                <Link href="/login">{t("Masuk")}</Link>
              </Button>
              {guestHome && (
                <Button asChild variant="outline" size="sm">
                  <Link href={guestHome}>{t("Lihat halaman publik")}</Link>
                </Button>
              )}
            </div>
          }
        />
      </div>
    );
  }

  const home = homeHref(user);
  if (home) redirect(home);

  return (
    <div className="mx-auto max-w-lg pt-10">
      <EmptyState
        icon={LockKeyhole}
        title={t("Peran Anda belum memiliki akses ke menu apa pun")}
        description={t("Hubungi Super Admin agar peran Anda diberi akses pada Pengaturan → Hak Akses Peran, lalu masuk kembali.")}
        action={
          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="sm">
              {t("Keluar")}
            </Button>
          </form>
        }
      />
    </div>
  );
}
