/**
 * Application configuration.
 * Reads from environment variables with sensible defaults for local/demo mode.
 * All values are validated at startup via the validation schema.
 */

export interface AppConfig {
  port: number;
  host: string;
  /** Proxies between the visitor and the API; decides which address req.ip reports. */
  trustProxyHops: number;
  /** Shared with the site; when set, the API refuses calls that did not come through it. */
  proxySecret?: string;
  /** Shows the proposal link to the requester, for demos that do not deliver e-mail. */
  proposalLinkOnScreen: boolean;
  nodeEnv: string;
  apiUrl: string;
  webUrl: string;
  databaseUrl: string;
  redisUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  refreshTokenSecret: string;
  allowedOrigins: string[];
  logLevel: string;
  awsRegion?: string;
  awsS3Bucket?: string;
  awsSesRegion?: string;
  awsSesFromEmail?: string;
  turnstileSecretKey?: string;
  sentryDsn?: string;
}

function env(key: string, defaultValue?: string): string | undefined {
  const value = process.env[key];
  if (value !== undefined && value !== "") {
    return value;
  }
  return defaultValue;
}

export const configuration = (): AppConfig => {
  const rawOrigins = env("ALLOWED_ORIGINS", "http://localhost:3000")?.split(",") ?? [
    "http://localhost:3000",
  ];

  return {
    port: parseInt(env("PORT", "3333") ?? "3333", 10),
    host: env("HOST", "127.0.0.1") ?? "127.0.0.1",
    trustProxyHops: parseInt(env("TRUST_PROXY_HOPS", "0") ?? "0", 10),
    proxySecret: env("PROXY_SECRET"),
    proposalLinkOnScreen: env("PROPOSAL_LINK_ON_SCREEN") === "1",
    nodeEnv: env("NODE_ENV", "development") ?? "development",
    apiUrl: env("API_URL", "http://localhost:3333") ?? "http://localhost:3333",
    webUrl: env("WEB_URL", "http://localhost:3000") ?? "http://localhost:3000",
    databaseUrl: env("DATABASE_URL") ?? "",
    redisUrl: env("REDIS_URL", "redis://localhost:6379") ?? "redis://localhost:6379",
    jwtSecret: env("JWT_SECRET", "change-me-in-production") ?? "change-me-in-production",
    jwtExpiresIn: env("JWT_EXPIRES_IN", "15m") ?? "15m",
    refreshTokenSecret:
      env("REFRESH_TOKEN_SECRET", "change-me-in-production") ?? "change-me-in-production",
    allowedOrigins: rawOrigins.filter(Boolean),
    logLevel: env("LOG_LEVEL", "info") ?? "info",
    awsRegion: env("AWS_REGION"),
    awsS3Bucket: env("AWS_S3_BUCKET"),
    awsSesRegion: env("AWS_SES_REGION"),
    awsSesFromEmail: env("AWS_SES_FROM_EMAIL"),
    turnstileSecretKey: env("TURNSTILE_SECRET_KEY"),
    sentryDsn: env("SENTRY_DSN"),
  };
};

export type ConfigurationType = AppConfig;