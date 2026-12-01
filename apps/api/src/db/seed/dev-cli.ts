import { businessDate } from '../../lib/dates.js';
import { createDb } from '../client.js';
import { createSeedLogger, loadSeedEnv, loadTestSeedEnv } from './cli-support.js';
import {
  applyDevClosings,
  applyDevOpeningFee,
  applyDevSuperadminPassword,
  assertDevSeedAllowed,
  DEV_PASSWORD,
  type DevSeedOptions,
  DevSeedRefusedError,
  runDevSeed,
} from './dev-data.js';

// `pnpm db:seed:dev`: development data on top of the bootstrap, and a known password for the
// superadmin (also on an already seeded database). Refuses NODE_ENV=production unless
// SEED_DEMO=true (a production build deployed only for testing).

const env = loadSeedEnv();
const log = createSeedLogger(env);
const testEnv = loadTestSeedEnv();
const options: DevSeedOptions = {
  nodeEnv: env.NODE_ENV,
  seedDemo: testEnv.SEED_DEMO,
  ...(testEnv.DEMO_PASSWORD !== undefined && { password: testEnv.DEMO_PASSWORD }),
};
// DEMO_PASSWORD is a secret of a deployed environment: its value never reaches the output.
const passwordLabel = testEnv.DEMO_PASSWORD === undefined ? DEV_PASSWORD : 'la de DEMO_PASSWORD';

try {
  assertDevSeedAllowed(options);
} catch (error) {
  if (!(error instanceof DevSeedRefusedError)) throw error;
  log.error(error.message);
  process.exit(1);
}

const { db, sql } = createDb(env.DATABASE_URL, { max: 1 });
try {
  const result = await runDevSeed(db, options);
  const superadmin = await applyDevSuperadminPassword(db, options);
  if (superadmin.changed) {
    log.info(
      `El superadministrador ${superadmin.username} ahora usa la contraseña de las cuentas de prueba.`,
    );
  }
  const openingFee = await applyDevOpeningFee(db, options);
  if (openingFee.changed) {
    log.info('La cuota de apertura ahora tiene el importe de desarrollo ($1,500.00).');
  }
  const closings = await applyDevClosings(db, {
    ...options,
    today: businessDate(new Date(), env.BUSINESS_TIMEZONE),
  });
  if (closings.closed > 0) {
    log.info(
      `Se cerraron ${closings.closed} cortes mensuales de desarrollo (hasta dos meses antes del actual), para poder hacer el del mes pasado.`,
    );
  }
  if (result.status === 'already_seeded') {
    log.warn('La base ya tiene secciones registradas; no se cargaron datos de desarrollo.');
    process.stdout.write(
      `\n  Cuentas de desarrollo (contraseña: ${passwordLabel}): vea "Cuentas de desarrollo" en el README.\n\n`,
    );
  } else {
    const { counts } = result;
    log.info(
      `Datos de desarrollo cargados: ${counts.people} personas, ${counts.connections} tomas, ${counts.units} familias y ${counts.payments} pagos.`,
    );
    process.stdout.write(
      [
        '',
        `  Cuentas de desarrollo (contraseña: ${passwordLabel})`,
        `  ${superadmin.username.padEnd(14)} superadmin`,
        ...result.accounts.map((a) => `  ${a.username.padEnd(14)} ${a.role}`),
        '',
        '',
      ].join('\n'),
    );
  }
} catch (error) {
  if (error instanceof DevSeedRefusedError) {
    log.error(error.message);
  } else {
    log.error({ err: error }, 'La carga de datos de desarrollo falló; no se guardó ningún cambio.');
  }
  process.exitCode = 1;
} finally {
  await sql.end();
}
