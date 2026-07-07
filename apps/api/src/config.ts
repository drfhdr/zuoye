export type ApiConfig = {
  appEnv: string;
  apiPublicBaseUrl: string;
  betterAuthSecret: string;
  betterAuthTrustedOrigins: string[];
  betterAuthUrl: string;
  databaseUrl: string;
  downloadTokenSecret: string;
  maintenanceIntervalSeconds: number;
  objectStorageEndpoint: string;
  objectStorageRegion: string;
  objectStorageBucket: string;
  objectStorageAccessKeyId: string;
  objectStorageSecretAccessKey: string;
  port: number;
};

const requiredEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const parsePort = (baseUrl: string): number => {
  const explicit = process.env.API_PORT;
  if (explicit) {
    return Number.parseInt(explicit, 10);
  }

  const url = new URL(baseUrl);
  if (url.port) {
    return Number.parseInt(url.port, 10);
  }
  return url.protocol === "https:" ? 443 : 80;
};

const parseCommaSeparated = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export const loadConfig = (): ApiConfig => {
  const apiPublicBaseUrl = requiredEnv("API_PUBLIC_BASE_URL");

  return {
    appEnv: requiredEnv("APP_ENV"),
    apiPublicBaseUrl,
    betterAuthSecret: requiredEnv("BETTER_AUTH_SECRET"),
    betterAuthTrustedOrigins: parseCommaSeparated(process.env.BETTER_AUTH_TRUSTED_ORIGINS),
    betterAuthUrl: process.env.BETTER_AUTH_URL?.trim() || apiPublicBaseUrl,
    databaseUrl: requiredEnv("DATABASE_URL"),
    downloadTokenSecret: requiredEnv("DOWNLOAD_TOKEN_SECRET"),
    maintenanceIntervalSeconds: Number.parseFloat(
      process.env.MAINTENANCE_INTERVAL_SECONDS ?? "30"
    ),
    objectStorageEndpoint: requiredEnv("OBJECT_STORAGE_ENDPOINT"),
    objectStorageRegion: requiredEnv("OBJECT_STORAGE_REGION"),
    objectStorageBucket: requiredEnv("OBJECT_STORAGE_BUCKET"),
    objectStorageAccessKeyId: requiredEnv("OBJECT_STORAGE_ACCESS_KEY_ID"),
    objectStorageSecretAccessKey: requiredEnv("OBJECT_STORAGE_SECRET_ACCESS_KEY"),
    port: parsePort(apiPublicBaseUrl)
  };
};
