import { createHash, randomBytes, randomUUID } from "node:crypto";

export const makeId = (prefix: string): string => `${prefix}_${randomUUID()}`;

export const hashSha256 = (value: string | Buffer): string =>
  createHash("sha256").update(value).digest("hex");

export const randomUrlToken = (bytes = 24): string =>
  randomBytes(bytes).toString("base64url");
