import "server-only";

function required(name: string, fallback?: string): string {
  const v = process.env[name] || fallback;
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const env = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get region() {
    return process.env.AWS_REGION || "eu-central-1";
  },
  get bucket() {
    return required("S3_BUCKET", "docintel-uploads");
  },
  /** Endpoint used by the server (inside docker this is http://localstack:4566). Empty = real AWS. */
  get s3Endpoint() {
    return process.env.S3_ENDPOINT_URL || undefined;
  },
  /** Endpoint baked into presigned URLs, i.e. the one the browser can reach. */
  get s3PublicEndpoint() {
    return process.env.S3_PUBLIC_ENDPOINT_URL || process.env.S3_ENDPOINT_URL || undefined;
  },
  get nlpServiceUrl() {
    return required("NLP_SERVICE_URL", "http://localhost:8000");
  },
  get internalToken() {
    return process.env.INTERNAL_API_TOKEN || "";
  },
  get maxUploadBytes() {
    return Number(process.env.MAX_UPLOAD_MB || 15) * 1024 * 1024;
  },
};
