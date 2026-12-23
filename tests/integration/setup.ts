import dotenv from 'dotenv';

process.env.DOTENV_CONFIG_PATH = '.env.test.local';
dotenv.config({ path: '.env.test.local' });

const requireTestDatabaseUrl = (): string => {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) {
    throw new Error('TEST_DATABASE_URL is required in .env.test.local or the process environment');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid MySQL URL');
  }

  if (url.protocol !== 'mysql:' || !url.hostname) {
    throw new Error('TEST_DATABASE_URL must use mysql:// and include a host');
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error('TEST_DATABASE_URL has an invalid database path');
  }

  if (
    databaseName !== 'library_management_test' ||
    [...url.searchParams.keys()].some((key) =>
      ['database', 'db', 'schema'].includes(key.toLowerCase()),
    )
  ) {
    throw new Error('TEST_DATABASE_URL must target only library_management_test');
  }

  process.env.DATABASE_URL = value;
  process.env.JWT_SECRET = 'integration-test-secret-that-is-long-enough';
  process.env.JWT_EXPIRES_IN = '1d';
  process.env.MAINTENANCE = 'false';
  return value;
};

requireTestDatabaseUrl();
