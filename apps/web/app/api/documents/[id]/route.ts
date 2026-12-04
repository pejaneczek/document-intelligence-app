import { deleteDocument, getDocument, getS3Key } from "@/lib/documents";
import { jsonError } from "@/lib/http";
import { deleteObject } from "@/lib/s3";
import { uuidSchema } from "@/lib/validation";

export async function GET(_req: Request, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return jsonError(404, "Not found");
  const doc = await getDocument(id);
  return doc ? Response.json(doc) : jsonError(404, "Not found");
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return jsonError(404, "Not found");
  const doc = await getS3Key(id);
  if (!doc) return jsonError(404, "Not found");
  await deleteObject(doc.s3_key).catch(() => undefined);
  await deleteDocument(id);
  return new Response(null, { status: 204 });
}
