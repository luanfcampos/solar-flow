/**
 * Configuration validation schema.
 * Validates environment variables at application startup.
 * Throws if required variables are missing or invalid.
 */

import * as Joi from "joi";

export const validationSchema = Joi.object({
  PORT: Joi.number().port().default(3333),
  HOST: Joi.string().default("127.0.0.1"),
  TRUST_PROXY_HOPS: Joi.number().integer().min(0).default(0),
  PROXY_SECRET: Joi.string().min(32).allow(""),
  PROPOSAL_LINK_ON_SCREEN: Joi.string().valid("", "0", "1"),
  NODE_ENV: Joi.string()
    .valid("development", "production", "test")
    .default("development"),
  API_URL: Joi.string().uri().default("http://localhost:3333"),
  WEB_URL: Joi.string().uri().default("http://localhost:3000"),
  STORAGE_PRIVATE_DIR: Joi.string().allow("").optional(),
  DATABASE_URL: Joi.string().uri().required(),
  REDIS_URL: Joi.string().uri().default("redis://localhost:6379"),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default("15m"),
  REFRESH_TOKEN_SECRET: Joi.string().min(32).required(),
  ALLOWED_ORIGINS: Joi.string().default("http://localhost:3000"),
  LOG_LEVEL: Joi.string()
    .valid("fatal", "error", "warn", "info", "debug", "trace")
    .default("info"),
  AWS_REGION: Joi.string().optional(),
  AWS_S3_BUCKET: Joi.string().optional(),
  AWS_SES_REGION: Joi.string().optional(),
  AWS_SES_FROM_EMAIL: Joi.string().email().optional(),
  RATE_LIMIT_WINDOW_SECONDS: Joi.number().integer().min(1).default(60),
  RATE_LIMIT_MAX_REQUESTS: Joi.number().integer().min(1).default(10),
  SIMULATION_RATE_LIMIT_MAX_REQUESTS: Joi.number().integer().min(1).default(60),
  TURNSTILE_SECRET_KEY: Joi.string().allow(""),
  SENTRY_DSN: Joi.string().uri().optional(),
});