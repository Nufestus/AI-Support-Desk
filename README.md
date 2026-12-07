# AI Support Desk

This repository has two independent npm projects:

| Directory | App | Development command |
| --- | --- | --- |
| `backend/` | Express API with TypeScript and MongoDB | `cd backend && npm run dev` |
| `frontend/` | Next.js app with TypeScript and the App Router | `cd frontend && npm run dev` |

Install dependencies separately with `npm ci` in each directory. The frontend runs at `http://localhost:3000` and the backend defaults to `http://localhost:8000`. To start the backend, copy `backend/.env.example` to `backend/.env` and set `MONGO_URI` to a reachable MongoDB database. The backend tests do not require MongoDB.

Run `npm run lint` and `npm run build` from each app directory. Run `npm test` in `backend/` for the API tests.

The frontend is a fresh Next.js scaffold; it does not yet call the backend. Repository level Git hooks and CI configuration live in `.husky/` and `.github/`.
