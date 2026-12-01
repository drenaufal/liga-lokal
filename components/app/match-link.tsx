import Link from "next/link";
import { isGuest } from "@/lib/auth/session";
import { PublicMatchStats } from "./public-match-stats";

/**
 * Where a match card or row leads. A signed-in person opens the match console. A visitor without
 * an account cannot (it needs a login): a finished match opens its statistics in a pop-up instead,
 * any other match is plain, unclickable content. Server component: it reads the request's session.
 */
export async function MatchLink({
  match,
  className,
  title,
  children,
}: {
  match: { id: string; status: string };
  className?: string;
  title?: string;
  children: React.ReactNode;
}) {
  if (await isGuest()) {
    if (match.status === "completed")
      return (
        <PublicMatchStats matchId={match.id} className={className} label={title}>
          {children}
        </PublicMatchStats>
      );
    return <div className={className}>{children}</div>;
  }
  return (
    <Link href={`/match-ops/${match.id}`} className={className} title={title}>
      {children}
    </Link>
  );
}
