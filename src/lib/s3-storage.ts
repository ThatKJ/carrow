import crypto from "node:crypto";
import path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  MAX_UPLOAD_BYTES,
  validateUploadFile,
  savePrivateBlob,
  readPrivateBlobForOrg,
  deletePrivateBlob,
} from "./storage";

export interface S3StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
  sseAlgorithm?: "AES256" | "aws:kms";
  kmsKeyId?: string;
}

export function getS3ConfigFromEnv(): S3StorageConfig | null {
  const bucket = process.env.CARROW_S3_BUCKET;
  const accessKeyId = process.env.CARROW_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CARROW_S3_SECRET_ACCESS_KEY;
  if (!bucket || !accessKeyId || !secretAccessKey) return null;

  return {
    bucket,
    region: process.env.CARROW_S3_REGION || "us-east-1",
    endpoint: process.env.CARROW_S3_ENDPOINT || undefined,
    accessKeyId,
    secretAccessKey,
    forcePathStyle: process.env.CARROW_S3_FORCE_PATH_STYLE === "true",
    sseAlgorithm:
      process.env.CARROW_S3_SSE === "aws:kms"
        ? "aws:kms"
        : process.env.CARROW_S3_SSE === "AES256"
          ? "AES256"
          : undefined,
    kmsKeyId: process.env.CARROW_S3_KMS_KEY_ID || undefined,
  };
}

export function assertTenantStorageKey(orgId: string, storageKey: string): void {
  const safeOrg = orgId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (
    !safeOrg ||
    !storageKey ||
    storageKey.includes("..") ||
    path.isAbsolute(storageKey) ||
    !storageKey.startsWith(`${safeOrg}/`)
  ) {
    throw new Error("Cross-tenant or invalid object storage key blocked");
  }
}

async function withRetries<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 80 * Math.pow(2, attempt - 1)));
      }
    }
  }
  throw lastErr;
}

export class S3ObjectStorageAdapter {
  private client: S3Client;
  private config: S3StorageConfig;

  constructor(config: S3StorageConfig) {
    this.config = config;
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async putObjectForOrg(params: {
    orgId: string;
    buffer: Buffer;
    filename: string;
    declaredMime?: string;
    ext?: string;
  }): Promise<{ storageKey: string; mimeType: string; sha256: string }> {
    if (params.buffer.length > MAX_UPLOAD_BYTES) {
      throw new Error("File exceeds 20 MB upload limit.");
    }
    const check = validateUploadFile(params.buffer, params.filename, params.declaredMime);
    if (!check.ok) {
      throw new Error(check.error);
    }

    const safeOrg = params.orgId.replace(/[^a-zA-Z0-9_-]/g, "");
    const rawExt = params.ext || path.extname(params.filename) || ".bin";
    const safeExt = rawExt.replace(/[^a-zA-Z0-9.]/g, "") || ".bin";
    const storageKey = `${safeOrg}/${crypto.randomUUID()}${
      safeExt.startsWith(".") ? safeExt : `.${safeExt}`
    }`;
    assertTenantStorageKey(params.orgId, storageKey);

    await withRetries(() =>
      this.client.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: storageKey,
          Body: params.buffer,
          ContentType: check.mimeType,
          // Strictly private — never set public-read ACL
          ServerSideEncryption: this.config.sseAlgorithm,
          SSEKMSKeyId:
            this.config.sseAlgorithm === "aws:kms" ? this.config.kmsKeyId : undefined,
          Metadata: {
            "carrow-org-id": safeOrg,
            "carrow-sha256": check.sha256,
          },
        })
      )
    );

    return { storageKey, mimeType: check.mimeType, sha256: check.sha256 };
  }

  async getObjectForOrg(orgId: string, storageKey: string): Promise<Buffer> {
    assertTenantStorageKey(orgId, storageKey);
    const out = await withRetries(() =>
      this.client.send(
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: storageKey,
        })
      )
    );
    if (!out.Body) throw new Error("Empty object body returned from S3.");
    const bytes = await out.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async headObjectForOrg(orgId: string, storageKey: string): Promise<boolean> {
    assertTenantStorageKey(orgId, storageKey);
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.config.bucket,
          Key: storageKey,
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  async deleteObjectForOrg(orgId: string, storageKey: string): Promise<void> {
    assertTenantStorageKey(orgId, storageKey);
    await withRetries(() =>
      this.client.send(
        new DeleteObjectCommand({
          Bucket: this.config.bucket,
          Key: storageKey,
        })
      )
    );
  }

  /**
   * Generates a short-lived (60s–900s, default 300s) pre-signed GET URL
   * scoped strictly to an object owned by `orgId`.
   */
  async getSignedDownloadUrlForOrg(
    orgId: string,
    storageKey: string,
    expiresInSec = 300
  ): Promise<{ url: string; expiresInSec: number }> {
    assertTenantStorageKey(orgId, storageKey);
    const clamped = Math.max(60, Math.min(900, Math.floor(expiresInSec)));
    const url = await getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.config.bucket,
        Key: storageKey,
      }),
      { expiresIn: clamped }
    );
    return { url, expiresInSec: clamped };
  }

  destroy(): void {
    this.client.destroy();
  }
}

/**
 * Unified async storage facade: uses S3-compatible object storage when
 * CARROW_S3_BUCKET + credentials are configured, otherwise falls back
 * transparently to local private filesystem storage (.data/storage).
 */
export async function saveBlobAuto(params: {
  orgId: string;
  buffer: Buffer;
  filename: string;
  declaredMime?: string;
  ext: string;
}): Promise<{ storageKey: string; backend: "s3" | "local" }> {
  const s3Cfg = getS3ConfigFromEnv();
  if (s3Cfg) {
    const adapter = new S3ObjectStorageAdapter(s3Cfg);
    try {
      const out = await adapter.putObjectForOrg(params);
      return { storageKey: out.storageKey, backend: "s3" };
    } finally {
      adapter.destroy();
    }
  }
  const key = savePrivateBlob(params.orgId, params.buffer, params.ext);
  return { storageKey: key, backend: "local" };
}

export async function readBlobAuto(orgId: string, storageKey: string): Promise<Buffer> {
  const s3Cfg = getS3ConfigFromEnv();
  if (s3Cfg) {
    const adapter = new S3ObjectStorageAdapter(s3Cfg);
    try {
      return await adapter.getObjectForOrg(orgId, storageKey);
    } finally {
      adapter.destroy();
    }
  }
  return readPrivateBlobForOrg(orgId, storageKey);
}

export async function deleteBlobAuto(orgId: string, storageKey: string): Promise<void> {
  assertTenantStorageKey(orgId, storageKey);
  const s3Cfg = getS3ConfigFromEnv();
  if (s3Cfg) {
    const adapter = new S3ObjectStorageAdapter(s3Cfg);
    try {
      await adapter.deleteObjectForOrg(orgId, storageKey);
      return;
    } finally {
      adapter.destroy();
    }
  }
  deletePrivateBlob(storageKey);
}
