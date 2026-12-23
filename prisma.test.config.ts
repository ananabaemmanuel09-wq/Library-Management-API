import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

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

  return value;
};

const testDatabaseUrl = requireTestDatabaseUrl();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: testDatabaseUrl,
  },
});
