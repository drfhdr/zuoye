import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";

import type { ApiConfig } from "../config.js";

export const signDownloadToken = (
  secret: string,
  jobId: string,
  outputExpiresAt: Date
): string =>
  createHmac("sha256", secret)
    .update(`${jobId}:${outputExpiresAt.getTime()}`)
    .digest("base64url");

export const verifyDownloadToken = (
  secret: string,
  jobId: string,
  outputExpiresAt: Date | null,
  token: string
): boolean => {
  if (!outputExpiresAt || !token) {
    return false;
  }

  const expected = Buffer.from(signDownloadToken(secret, jobId, outputExpiresAt));
  const provided = Buffer.from(token);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
};

export const buildDownloadUrl = (
  config: ApiConfig,
  jobId: string,
  outputExpiresAt: Date | null
): string => {
  const base = `${config.apiPublicBaseUrl}/v1/redactions/${jobId}/download`;
  if (!outputExpiresAt) {
    return base;
  }

  return `${base}?token=${signDownloadToken(config.downloadTokenSecret, jobId, outputExpiresAt)}`;
};
