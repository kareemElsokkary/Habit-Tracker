// Reads configuration from environment variables. See .env.example.
import { fileURLToPath } from 'node:url';

function required(name, env) {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  }
  return value;
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  return {
    nodeEnv,
    isProduction,
    port: Number(env.PORT) || 3000,
    databaseUrl: required('DATABASE_URL', env),
    // Secure cookies need HTTPS; default to on in production only.
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProduction,
    sessionTtlDays: Number(env.SESSION_TTL_DAYS) || 14,
    // Max auth attempts per IP per 15 minutes.
    authRateLimit: Number(env.AUTH_RATE_LIMIT) || 20,
    // When set, Express serves the built React app from this directory.
    staticDir:
      env.SERVE_FRONTEND === 'true'
        ? fileURLToPath(new URL('../../../frontend/dist', import.meta.url))
        : null,
    // AI ideas in the mind coach. Without a key the built-in ideas are used.
    anthropicApiKey: env.ANTHROPIC_API_KEY?.trim() || null,
    aiModel: env.AI_MODEL?.trim() || 'claude-haiku-5-5',
    trustProxy: env.TRUST_PROXY === 'true',
  };
}
