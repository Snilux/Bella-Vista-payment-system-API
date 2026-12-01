import { describe, expect, it } from 'vitest';
import { loadTestSeedEnv } from '../../../src/db/seed/cli-support.js';
import {
  assertDevSeedAllowed,
  DEV_PASSWORD,
  DevSeedRefusedError,
  devSeedPassword,
} from '../../../src/db/seed/dev-data.js';

describe('assertDevSeedAllowed (test data only outside production, or with SEED_DEMO=true)', () => {
  it.each([
    { nodeEnv: 'development', seedDemo: undefined, allowed: true },
    { nodeEnv: 'test', seedDemo: false, allowed: true },
    { nodeEnv: 'development', seedDemo: true, allowed: true },
    { nodeEnv: 'production', seedDemo: undefined, allowed: false },
    { nodeEnv: 'production', seedDemo: false, allowed: false },
    { nodeEnv: 'production', seedDemo: true, allowed: true },
  ])(
    'NODE_ENV=$nodeEnv, SEED_DEMO=$seedDemo → allowed: $allowed',
    ({ nodeEnv, seedDemo, allowed }) => {
      const run = () =>
        assertDevSeedAllowed({ nodeEnv, ...(seedDemo !== undefined && { seedDemo }) });
      if (allowed) expect(run).not.toThrow();
      else expect(run).toThrow(DevSeedRefusedError);
    },
  );

  it('names the command and the way out in the refusal', () => {
    expect(() => assertDevSeedAllowed({ nodeEnv: 'production' }, 'pnpm db:seed:demo')).toThrow(
      /pnpm db:seed:demo .*SEED_DEMO=true/,
    );
  });
});

describe('loadTestSeedEnv', () => {
  it.each([
    [{}, false],
    [{ SEED_DEMO: '' }, false],
    [{ SEED_DEMO: 'false' }, false],
    [{ SEED_DEMO: 'true' }, true],
  ])('%o → SEED_DEMO %s', (source, expected) => {
    expect(loadTestSeedEnv(source).SEED_DEMO).toBe(expected);
  });

  it('refuses anything other than true or false', () => {
    expect(() => loadTestSeedEnv({ SEED_DEMO: 'yes' })).toThrow(/SEED_DEMO/);
  });

  it('reads DEMO_PASSWORD only when present and long enough', () => {
    expect(loadTestSeedEnv({}).DEMO_PASSWORD).toBeUndefined();
    expect(loadTestSeedEnv({ DEMO_PASSWORD: '' }).DEMO_PASSWORD).toBeUndefined();
    expect(loadTestSeedEnv({ DEMO_PASSWORD: 'a'.repeat(16) }).DEMO_PASSWORD).toBe('a'.repeat(16));
    expect(() => loadTestSeedEnv({ DEMO_PASSWORD: 'short' })).toThrow(/DEMO_PASSWORD/);
  });
});

describe('devSeedPassword', () => {
  it('uses DEMO_PASSWORD when given, the development password otherwise', () => {
    expect(devSeedPassword({})).toBe(DEV_PASSWORD);
    expect(devSeedPassword({ password: 'otra-contrasena-larga' })).toBe('otra-contrasena-larga');
  });
});
