import { createDocument } from "@/lib/documents";
import { env } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { presignUpload } from "@/lib/s3";
import { sanitizeFilename, uploadRequestSchema } from "@/lib/validation";

/** Create a documents row and return a presigned S3 POST the browser uploads to directly. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = uploadRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues.map((i) => i.message).join("; "));
  }
  const { filename, size } = parsed.data;
  if (size > env.maxUploadBytes) {
    return jsonError(413, `File is larger than ${env.maxUploadBytes / 1024 / 1024} MB`);
  }

  const id = crypto.randomUUID();
  const key = `uploads/${id}/${sanitizeFilename(filename)}`;
  const upload = await presignUpload(key);
  await createDocument(id, filename, key);

  return Response.json({ id, upload }, { status: 201 });
}
