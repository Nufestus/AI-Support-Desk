# Backend

Express 5 API written in TypeScript. MongoDB is required to start the server.

## Setup

Requires Node.js 22.13 or newer.

```sh
npm ci
cp .env.example .env
# Set MONGO_URI in .env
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
| `npm test` | Run API tests without MongoDB |

Git hooks live at the repository root. The pre-commit hook formats staged backend TypeScript files and runs the backend tests.
