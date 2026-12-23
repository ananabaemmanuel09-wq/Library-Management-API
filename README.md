# Library Management API

A REST API for member registration, authentication, book borrowing, and book returns. The implementation uses Express 5, TypeScript, Prisma ORM 7, and MySQL/MariaDB.

## Technology and structure

- Node.js and TypeScript
- Express 5
- Prisma ORM 7 with its MariaDB driver adapter (for MySQL-compatible databases)
- JWT authentication and bcrypt password hashing
- Vitest and Supertest

```text
prisma/
  schema.prisma
  migrations/                 # SQL migration history
prisma.test.config.ts         # Test-only migration config
src/
  app.ts
  server.ts
  config/db.ts                # Shared Prisma client
  controllers/                # HTTP request/response handling
  middleware/                 # Authentication, authorization, errors, maintenance
  routes/                     # Auth, books, and health routes
  services/                   # Auth and book business rules
  types/                      # Express request extensions
  utils/                      # Async controller wrapper
tests/
  integration/
    setup.ts
    books.integration.test.ts
  setup.ts
  auth.test.ts
  books.borrow.test.ts
  books.return.test.ts
  maintenance.test.ts
vitest.integration.config.ts
```

## Install and configure

Use Node.js 20.19+, 22.12+, or 24+. Install packages:

```sh
npm install
```

Copy `.env.example` to `.env` and set your local values. Do not commit `.env`:

```env
DATABASE_URL="mysql://root:@localhost:3306/library_management"
JWT_SECRET="replace-with-a-long-random-secret-at-least-32-characters"
JWT_EXPIRES_IN="1d"
MAINTENANCE="false"
MAINTENANCE_RETRY_AFTER_SECONDS="60"
```

For XAMPP, start MySQL from the XAMPP Control Panel and create a database named `library_management` in phpMyAdmin. Update the connection string if your MySQL username, password, host, port, or database name differs. Prisma's MariaDB adapter reads this MySQL connection string; database access is centralized in `src/config/db.ts`.

Generate Prisma Client, then create and apply a migration:

```sh
npm run db:generate
npm run db:migrate
```

`npm run db:status` reports migration status. Do not use a development connection string for destructive test cleanup; test fixtures in this repository use an isolated in-memory Prisma test double and never connect to the configured database.

### Real MySQL integration tests

The regular `npm test` suite remains isolated and uses in-memory Prisma test doubles. Real database tests run separately and are restricted to the database named `library_management_test`.

1. Create a dedicated MySQL user that has permissions only on `library_management_test.*`. Do not reuse or copy development credentials.
2. Copy `.env.test.example` to `.env.test.local` and replace its placeholder with that user's connection string. The test URL must end in `/library_management_test`; the test setup rejects missing, malformed, or other database names before importing the application Prisma client. `.env.test.local` is ignored by Git. The existing `.env` is not used by test setup.
3. Check and apply the existing migration to the test database:

   ```sh
   npm run db:status:test
   npm run db:migrate:test
   ```

   These scripts use `prisma.test.config.ts`, which reads only `TEST_DATABASE_URL`. `db:migrate:test` uses `migrate deploy`; it does not run `migrate dev` or reset a database. Do not use `npm run db:migrate` for test setup.
4. Run the separate integration suite:

   ```sh
   npm run test:integration
   ```

Integration test cleanup is scoped to the unique records created by each test. It does not truncate tables or drop databases.

Start the development server or build and start the production server:

```sh
npm run dev
npm run build
npm start
```

The service listens on port `3000` by default; set `PORT` to override it.

## Authentication

Register a member with `POST /api/auth/register`:

```json
{
  "name": "Ada Member",
  "email": "ada@example.com",
  "password": "a-long-password"
}
```

Example registration response:

```json
{
  "user": {
    "id": 1,
    "name": "Ada Member",
    "email": "ada@example.com",
    "role": "MEMBER"
  }
}
```

Registration always creates a `MEMBER`; any role supplied by the client is ignored. Passwords are stored as bcrypt hashes. Log in using `POST /api/auth/login` with the same email and password. The response includes a signed JWT. Send it on protected routes as `Authorization: Bearer <token>`. Configure a private, random `JWT_SECRET` of at least 32 characters and choose the token lifetime with `JWT_EXPIRES_IN`.

Example login request:

```json
{
  "email": "ada@example.com",
  "password": "a-long-password"
}
```

Successful login returns `200`:

```json
{
  "token": "<signed-jwt>",
  "user": {
    "id": 1,
    "name": "Ada Member",
    "email": "ada@example.com",
    "role": "MEMBER"
  }
}
```

## API

| Method | Path | Access | Success |
|---|---|---|---|
| `GET` | `/health` | Public | `200 { "status": "healthy" }` |
| `POST` | `/api/auth/register` | Public | `201 { "user": ... }` |
| `POST` | `/api/auth/login` | Public | `200 { "token": "...", "user": ... }` |
| `POST` | `/api/books/:id/borrow` | MEMBER | `201 { "loan": ... }` |
| `POST` | `/api/books/:id/return` | Borrower or LIBRARIAN | `200 { "loan": ... }` |

Example borrow request:

```http
POST /api/books/12/borrow
Authorization: Bearer <token>
```

Successful borrowing returns `201` and a loan record:

```json
{
  "loan": {
    "id": 4,
    "userId": 1,
    "bookId": 12,
    "returnedAt": null,
    "book": {
      "id": 12,
      "title": "Example title",
      "author": "Example author",
      "isbn": "9780000000000",
      "stock": 1
    }
  }
}
```

Return with `POST /api/books/12/return` and the same Bearer token. A successful response is `200`:

```json
{
  "loan": {
    "id": 4,
    "userId": 1,
    "bookId": 12,
    "returnedAt": "2026-12-23T10:00:00.000Z"
  }
}
```

Librarians can return any active loan; members can return only their own.

A borrow returns `404` if the book does not exist and `409` if stock is unavailable or the member already has three active loans. Invalid IDs return `400`; missing/invalid authentication returns `401`; an authenticated user without permission receives `403`. Errors use `{ "message": "..." }`.

Borrowing rules live in `BooksService`, not in a route, because the active-loan limit and stock are database-state business rules that must apply to every caller. Borrow updates are transactional: a member row lock serializes concurrent borrowing by that member, stock is decremented with an atomic `stock > 0` condition, and the transaction uses serializable isolation. A serialization conflict is returned as `409`, not retried as a successful borrow.

Return requests do not accept a user ID from the client. The service authorizes the JWT identity and allows a librarian to return any active loan. It changes the active loan and increments book stock inside one Prisma `$transaction`; a conditional update of the still-active loan ensures duplicate return requests cannot increment stock twice.

## Maintenance mode

Set `MAINTENANCE=true` to make every request except `GET /health` return `503 Service Unavailable` with a `Retry-After` header. Configure `MAINTENANCE_RETRY_AFTER_SECONDS` as a positive integer; the header value is the number of seconds before a client should retry and defaults to `60`. Set `MAINTENANCE=false` to resume normal routing.

## Tests

Run the suite with:

```sh
npm test
```

Vitest uses Supertest against the real Express app and isolated in-memory Prisma test doubles. These tests cover registration/login, borrow and return status codes, the active-loan limit, stock behavior, authorization, duplicate returns, transaction rollback behavior, and maintenance mode without touching a development database. A separate disposable MySQL test database is required for database-engine integration testing; no migration or cleanup is run against the development database by `npm test`.
