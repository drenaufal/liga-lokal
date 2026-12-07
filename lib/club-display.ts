/** Format `"Nama Klub (SINGKATAN)"` when a club short code is present. */
export function formatClubName(name: string, short?: string | null): string {
  const code = short?.trim();
  return code ? `${name} (${code})` : name;
}
