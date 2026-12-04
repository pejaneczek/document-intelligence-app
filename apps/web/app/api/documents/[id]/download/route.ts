import { getS3Key } from "@/lib/documents";
import { jsonError } from "@/lib/http";
import { presignDownload } from "@/lib/s3";
import { uuidSchema } from "@/lib/validation";

/** Redirect to a short-lived presigned GET for the original PDF. */
export async function GET(_req: Request, ctx: RouteContext<"/api/documents/[id]/download">) {
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return jsonError(404, "Not found");
  const doc = await getS3Key(id);
  if (!doc) return jsonError(404, "Not found");
  return Response.redirect(await presignDownload(doc.s3_key, doc.filename), 302);
}
