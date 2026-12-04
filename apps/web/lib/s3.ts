import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env";

const clients = new Map<string, S3Client>();

function client(endpoint: string | undefined): S3Client {
  const key = endpoint ?? "aws";
  let c = clients.get(key);
  if (!c) {
    c = new S3Client({ region: env.region, endpoint, forcePathStyle: Boolean(endpoint) });
    clients.set(key, c);
  }
  return c;
}

const internal = () => client(env.s3Endpoint);
const publicFacing = () => client(env.s3PublicEndpoint);

const UPLOAD_EXPIRY_SECONDS = 5 * 60;
const DOWNLOAD_EXPIRY_SECONDS = 5 * 60;

/**
 * Presigned POST rather than PUT: the policy lets S3 itself enforce the size limit and content type.
 */
export async function presignUpload(key: string) {
  return createPresignedPost(publicFacing(), {
    Bucket: env.bucket,
    Key: key,
    Expires: UPLOAD_EXPIRY_SECONDS,
    Conditions: [
      ["content-length-range", 1, env.maxUploadBytes],
      ["eq", "$Content-Type", "application/pdf"],
    ],
    Fields: { "Content-Type": "application/pdf" },
  });
}

export async function presignDownload(key: string, filename: string) {
  return getSignedUrl(
    publicFacing(),
    new GetObjectCommand({
      Bucket: env.bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${filename.replace(/["\\]/g, "")}"`,
      ResponseContentType: "application/pdf",
    }),
    { expiresIn: DOWNLOAD_EXPIRY_SECONDS },
  );
}

/** Returns the object size, or null if it does not exist. */
export async function headObject(key: string): Promise<number | null> {
  try {
    const res = await internal().send(new HeadObjectCommand({ Bucket: env.bucket, Key: key }));
    return res.ContentLength ?? 0;
  } catch (e) {
    if ((e as { name?: string }).name === "NotFound") return null;
    throw e;
  }
}

/** Reads the first bytes of the object to verify the PDF signature server-side. */
export async function readHead(key: string, bytes = 1024): Promise<Uint8Array> {
  const res = await internal().send(
    new GetObjectCommand({ Bucket: env.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }),
  );
  return res.Body ? await res.Body.transformToByteArray() : new Uint8Array();
}

export async function deleteObject(key: string) {
  await internal().send(new DeleteObjectCommand({ Bucket: env.bucket, Key: key }));
}
