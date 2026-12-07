# AI Support Desk

This repository has two independent npm projects:

| Directory | App | Development command |
| --- | --- | --- |
| `backend/` | Express API with TypeScript, PostgreSQL, and Prisma | `cd backend && npm run dev` |
| `frontend/` | Next.js app with TypeScript and the App Router | `cd frontend && npm run dev` |

Install dependencies separately with `npm ci` in each directory. The frontend runs at `http://localhost:3000` and the backend defaults to `http://localhost:8000`. To start the backend, copy `backend/.env.example` to `backend/.env`, set `DATABASE_URL` to a reachable PostgreSQL database, and run `npm run db:migrate` in `backend/`. The backend tests do not require PostgreSQL.

Run `npm run lint` and `npm run build` from each app directory. Run `npm test` in `backend/` for the API tests.

The frontend is a fresh Next.js scaffold; it does not yet call the backend. Repository level Git hooks and CI configuration live in `.husky/` and `.github/`.

## Docker Compose

Copy `.env.example` to `.env`, then set `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`. Keep these values in sync with the credentials and database name in the root `DATABASE_URL`. Run `make up` (or `docker compose up --build -d`) to build and start Nginx, the frontend, the backend, and PostgreSQL. Nginx is the only service with a published host port: open `http://localhost:8080` for the frontend and use `http://localhost:8080/api/...` for backend routes. Set `NGINX_PORT` in `.env` to change the host port. The backend applies pending Prisma migrations when it starts.

Run `make logs` to follow container logs, `make ps` to see service status, and `make down` to stop the stack. `make db` starts only PostgreSQL. Database data persists in the `postgres_data` volume when the stack is stopped.

The root `DATABASE_URL` uses `postgres` as the host for containers on the Compose network. PostgreSQL, the backend, and the frontend have no host ports. To run the backend directly on your machine, provide a separate PostgreSQL URL reachable from the host in `backend/.env`.
