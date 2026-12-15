import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { dspPrintTemplates as templates } from "@/lib/db/schema";
import { matchesSignature } from "@/lib/image-signature";
import { MAX_UPLOAD_BYTES } from "@/lib/media";
import { printableSubmissions, templateScope } from "@/lib/queries/dsp-print";
import { isSameOrigin } from "@/lib/security/same-origin";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const [dsp] = await printableSubmissions((await params).id);
  const imageId = new URL(request.url).searchParams.get("image");
  if (!dsp || !imageId) return new Response(null, { status: 404 });
  const [row] = await db.select({ data: templates.imageData, mime: templates.mimeType })
    .from(templates).where(and(templateScope(dsp), eq(templates.imageId, imageId)));
  if (!row?.data || !row.mime) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.data, "base64")), {
    headers: { "Content-Type": row.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function POST(request: Request, { params }: Context) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const [dsp] = await printableSubmissions((await params).id);
  if (!dsp) return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > MAX_UPLOAD_BYTES + 65536) return new Response(null, { status: 413 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const width = Number(form?.get("width")), height = Number(form?.get("height"));
  if (!(file instanceof File) || !file.size || ![width, height].every((n) => Number.isInteger(n) && n >= 50 && n <= 20000))
    return new Response(null, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return new Response(null, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !matchesSignature(bytes, file.type))
    return new Response(null, { status: 415 });
  const set = {
    imageId: crypto.randomUUID(), imageData: Buffer.from(bytes).toString("base64"), mimeType: file.type, width, height,
    updatedBy: dsp.actorId, updatedAt: new Date(),
  };
  await db.insert(templates).values({ clubId: dsp.clubId, competitionId: dsp.competitionId, ...set })
    .onDuplicateKeyUpdate({ set });
  revalidatePath("/dsp/cetak");
  return new Response(null, { status: 204 });
}
