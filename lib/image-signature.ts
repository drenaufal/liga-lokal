/** Checks the leading bytes so the stored payload really is what its MIME type claims. */
export function matchesSignature(bytes: Uint8Array, mime: string) {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  switch (mime) {
    case "image/jpeg":
      return starts(0xff, 0xd8, 0xff);
    case "image/png":
      return starts(0x89, 0x50, 0x4e, 0x47);
    case "image/gif":
      return starts(0x47, 0x49, 0x46, 0x38);
    case "image/webp":
      return starts(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    case "application/pdf":
      return starts(0x25, 0x50, 0x44, 0x46);
    default:
      return false;
  }
}
