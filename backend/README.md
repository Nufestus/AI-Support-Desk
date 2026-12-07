# Backend

Express 5 API written in TypeScript, using PostgreSQL through Prisma ORM.

## Setup

Requires Node.js 22.13 or newer.

```sh
npm ci
cp .env.example .env
# Set DATABASE_URL in .env
npm run db:migrate
npm run dev
```

The server listens on port `8000` by default. `GET /` is a health check, and API routes are mounted under `/v1`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start with file watching |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Start the compiled server |
| `npm run lint` | Check source with ESLint |
| `npm test` | Run API tests without PostgreSQL |
| `npm run db:generate` | Regenerate Prisma Client after schema changes |
| `npm run db:migrate` | Create and apply development migrations |
| `npm run db:deploy` | Apply migrations in production |
| `npm run db:studio` | Open Prisma Studio |
| `npm run db:seed` | Add three reusable test users and print their IDs |

With the Docker stack running, rebuild the backend image after adding the seed script, then run `make seed` from the repository root. The seed can be rerun without creating duplicate users.

The Prisma schema is in `prisma/schema.prisma`. `GET /api/user` reads names from the PostgreSQL `User` table. Each order gets a unique, increasing `number` alongside its UUID `id`; clients can retrieve one with `GET /api/order/42`.

Git hooks live at the repository root. The pre-commit hook formats staged backend TypeScript files and runs the backend tests.
