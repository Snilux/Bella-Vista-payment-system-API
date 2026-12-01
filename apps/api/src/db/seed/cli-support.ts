import { pino } from 'pino';
import { z } from 'zod';
import { envSchema } from '../../config/env.js';
import { loggerOptions } from '../../config/logger.js';

// Shared pieces of the database command-line scripts (seeds and migrate). They only need the
// database and a few settings, not the whole API environment (JWT secrets, ports).

const seedEnvSchema = envSchema.pick({
  NODE_ENV: true,
  LOG_LEVEL: true,
  BUSINESS_TIMEZONE: true,
  DATABASE_URL: true,
});

export type SeedEnv = z.infer<typeof seedEnvSchema>;

/**
 * Variables of the test-data seeds (db:seed:dev and db:seed:demo), not of the API.
 * SEED_DEMO=true lets them run on a NODE_ENV=production build deployed only for testing;
 * DEMO_PASSWORD replaces the development password of the test accounts (never printed).
 */
export const testSeedEnvSchema = z.object({
  SEED_DEMO: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  DEMO_PASSWORD: z.string().min(16).optional(),
});

export type TestSeedEnv = z.infer<typeof testSeedEnvSchema>;

export function loadTestSeedEnv(
  source: Record<string, string | undefined> = process.env,
): TestSeedEnv {
  return parseCliEnv(testSeedEnvSchema, source);
}

export function loadSeedEnv(source: Record<string, string | undefined> = process.env): SeedEnv {
  return parseCliEnv(seedEnvSchema, source);
}

/** Validates the variables a command-line script needs; empty values count as missing. */
export function parseCliEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined> = process.env,
): z.infer<T> {
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    throw new Error(
      `Variables de entorno inválidas:\n${result.error.issues
        .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
        .join('\n')}`,
    );
  }
  return result.data;
}

export function createSeedLogger(env: Pick<SeedEnv, 'NODE_ENV' | 'LOG_LEVEL'>) {
  return pino(loggerOptions(env));
}

/**
 * Directory the user ran `pnpm` from: pnpm sets INIT_CWD, while the script itself runs
 * inside apps/api.
 */
export function invocationDir(): string {
  return process.env.INIT_CWD ?? process.cwd();
}
