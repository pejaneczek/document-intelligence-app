import { getS3Key, markFailed } from "@/lib/documents";
import { env } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { headObject, readHead } from "@/lib/s3";
import { isPdfSignature, uuidSchema } from "@/lib/validation";

/** Verify the uploaded object server-side, then hand it to the NLP service. Also used for retries. */
export async function POST(_req: Request, ctx: RouteContext<"/api/documents/[id]/process">) {
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return jsonError(404, "Not found");
  const doc = await getS3Key(id);
  if (!doc) return jsonError(404, "Not found");
  if (doc.status === "processing") return jsonError(409, "Already processing");

  const size = await headObject(doc.s3_key);
  if (size === null) return jsonError(400, "Upload not found in storage; upload the file first");
  if (size > env.maxUploadBytes) {
    await markFailed(id, "File exceeds the upload size limit");
    return jsonError(413, "File exceeds the upload size limit");
  }
  if (!isPdfSignature(await readHead(doc.s3_key))) {
    await markFailed(id, "File is not a valid PDF");
    return jsonError(415, "File is not a valid PDF");
  }

  let res: Response;
  try {
    res = await fetch(`${env.nlpServiceUrl}/process/${id}`, {
      method: "POST",
      headers: env.internalToken ? { "X-Internal-Token": env.internalToken } : {},
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return jsonError(503, "NLP service is unreachable; try again shortly");
  }
  const body = await res.json().catch(() => ({}));
  return Response.json(body, { status: res.status });
}
