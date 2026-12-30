import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const PRODUCTION_BUCKET = "brightline-accounting-private-prod";
const DEVELOPMENT_BUCKET = "brightline-accounting-private-dev";
const PHOTOGRAPHY_BUCKET = "brightline-main";

function normalize(value: string | undefined): string {
  if (!value) return "";
  return value
    .replace(/\r\n|\r|\n/g, "")
    .replace(/[\u201C\u201D\u2018\u2019]/g, "")
    .replace(/^["']|["']$/g, "")
    .trim();
}

function productionStorage(): boolean {
  return process.env.VERCEL_ENV === "production";
}

export function expectedAccountingBucket(): string {
  return productionStorage() ? PRODUCTION_BUCKET : DEVELOPMENT_BUCKET;
}

export type AccountingR2Config = {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export function accountingR2Config(): AccountingR2Config {
  const bucket = normalize(process.env.ACCOUNTING_R2_BUCKET).replace(/\/$/, "");
  const endpoint = (normalize(process.env.ACCOUNTING_R2_ENDPOINT) || normalize(process.env.R2_ENDPOINT)).replace(/\/$/, "");
  const region = normalize(process.env.ACCOUNTING_R2_REGION) || "auto";
  const accessKeyId = normalize(process.env.ACCOUNTING_R2_ACCESS_KEY_ID);
  const secretAccessKey = normalize(process.env.ACCOUNTING_R2_SECRET_ACCESS_KEY);
  const photographyBucket = normalize(process.env.R2_BUCKET).replace(/\/$/, "");

  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("Private accounting storage is not configured.");
  }
  if (bucket === PHOTOGRAPHY_BUCKET || (photographyBucket && bucket === photographyBucket)) {
    throw new Error("Accounting documents cannot use the public photography bucket.");
  }
  if (bucket !== expectedAccountingBucket()) {
    throw new Error("Accounting storage bucket does not match this environment.");
  }
  if (normalize(process.env.ACCOUNTING_R2_PUBLIC_URL) || normalize(process.env.NEXT_PUBLIC_ACCOUNTING_R2_PUBLIC_URL)) {
    throw new Error("Accounting storage cannot use a public URL.");
  }
  if (accessKeyId === normalize(process.env.R2_ACCESS_KEY_ID)) {
    throw new Error("Accounting storage must use credentials scoped to the private accounting bucket.");
  }

  return { bucket, endpoint, region, accessKeyId, secretAccessKey };
}

let cached: { key: string; client: S3Client } | null = null;

function clientFor(config: AccountingR2Config): S3Client {
  const key = `${config.endpoint}:${config.bucket}:${config.accessKeyId}`;
  if (cached?.key === key) return cached.client;
  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  cached = { key, client };
  return client;
}

export async function putAccountingObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const config = accountingR2Config();
  await clientFor(config).send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
}

export async function getAccountingObject(key: string): Promise<Buffer> {
  const config = accountingR2Config();
  const response = await clientFor(config).send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
  if (!response.Body) throw new Error("The accounting object is empty.");
  return Buffer.from(await response.Body.transformToByteArray());
}

export async function signAccountingGet(key: string, expiresIn: number): Promise<string> {
  const config = accountingR2Config();
  return getSignedUrl(clientFor(config), new GetObjectCommand({ Bucket: config.bucket, Key: key }), { expiresIn });
}

export async function signAccountingPut(key: string, contentType: string, expiresIn: number): Promise<string> {
  const config = accountingR2Config();
  return getSignedUrl(
    clientFor(config),
    new PutObjectCommand({ Bucket: config.bucket, Key: key, ContentType: contentType }),
    { expiresIn }
  );
}

export async function deleteAccountingObject(key: string): Promise<void> {
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const config = accountingR2Config();
  await clientFor(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}
