import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url().default("postgresql://agentdock:agentdock@localhost:5432/agentdock?schema=public"),
  JWT_SECRET: z.string().min(16).default("change-me-super-long-random-string"),
  AGENT_TOKEN_PEPPER: z.string().min(16).default("change-me-agent-token-pepper"),
  INTEGRATION_ENCRYPTION_KEY: z.string().min(16).default("change-me-32-byte-minimum-key-material"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  ALLOW_QUERY_AGENT_TOKEN: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  COOKIE_DOMAIN: z.string().optional(),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),
  RATE_LIMIT_WINDOW: z.string().default("1 minute")
});

export const config = EnvSchema.parse(process.env);
export const isProduction = config.NODE_ENV === "production";
