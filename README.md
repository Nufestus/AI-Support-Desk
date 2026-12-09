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

Copy `.env.example` to `.env`, then set `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`. Keep these values in sync with the credentials and database name in the root `DATABASE_URL`. Run `make up` (or `docker compose up --build -d`) to build and start Nginx, the frontend, the backend, and PostgreSQL. Open `http://localhost:8080` for the frontend and use `http://localhost:8080/api/...` for backend routes through Nginx. The backend is also available directly at `http://localhost:8000`, with its health check at `/` and API routes at `/api/...`. Its published port is bound to the host loopback interface. Set `NGINX_PORT` or `BACKEND_PORT` in `.env` to change the respective host port. The backend applies pending Prisma migrations when it starts.

Run `make logs` to follow container logs, `make ps` to see service status, and `make down` to stop the stack. `make db` starts only PostgreSQL. Database data persists in the `postgres_data` volume when the stack is stopped.

The root `DATABASE_URL` uses `postgres` as the host for containers on the Compose network. PostgreSQL and the frontend have no direct host ports. To run the backend directly on your machine, provide a separate PostgreSQL URL reachable from the host in `backend/.env`.

## Authentication

Auth endpoints return public user fields (`id`, `name`, `email`). Register and login issue an HttpOnly, SameSite=Lax `session` cookie; passwords are hashed with scrypt and PostgreSQL stores only a SHA-256 hash of each random session token. Cookies last for the browser session, with a server-side expiry of seven days. Login rotates the current browser's session.

| Method | Endpoint | Body / behavior |
| --- | --- | --- |
| POST | `/api/auth/register` | `{ "username": "alice", "email": "alice@example.com", "password": "a-long-password" }`; registers and signs in |
| POST | `/api/auth/login` | `{ "email": "alice@example.com", "password": "a-long-password" }` |
| GET | `/api/auth/me` | Returns the signed-in user; requires a valid cookie |
| POST | `/api/auth/logout` | Revokes the current session and clears the cookie; no body required |
| POST | `/api/auth/logout-all` | Revokes every session belonging to the signed-in user |

The `authenticate` middleware in `backend/src/middlewares/authentication.ts` rejects missing or expired sessions with 401 and sets the typed `req.user` object (`id`, `name`, `email`) before calling the next handler. All `/api/order` routes require authentication, filter by `req.user.id`, and assign new orders to that user regardless of any client-supplied `ownerId`. Lookup by UUID uses `/api/order/id/:orderId`; numeric lookup remains `/api/order/:orderNumber`.

For browser requests use `fetch(url, { credentials: 'include', ... })`. Configure `CORS_ORIGINS` as a comma-separated list of your frontend origins; untrusted origins are rejected on state-changing requests. Compose defaults to local HTTP with `COOKIE_SECURE=false`; set it to `true` when serving over HTTPS and update the origins for your deployment. Direct backend execution defaults to Secure cookies in production unless explicitly overridden.

Rebuild with `make up` to apply the database migration automatically, or run `npm run db:deploy` in `backend/` with a reachable `DATABASE_URL`. Existing users and orders are preserved; seeded users without email/password credentials cannot sign in. Register a new account to authenticate.

## AI chat

All `/api/ai-chat` routes require a session cookie and use `req.user.id` to check conversation ownership.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| POST | `/api/ai-chat/new-conversation` | Creates a conversation for the signed-in user; no body required |
| GET | `/api/ai-chat/get-conversations` | Lists the user's conversations, newest first |
| GET | `/api/ai-chat/get-conversation/:conversationId` | Returns an owned conversation and its messages in chronological order |
| POST | `/api/ai-chat/conversation/:conversationId/messages` | Saves `{ "role": "user", "content": "Where is my order?" }`; role accepts `user` or `assistant` |
| DELETE | `/api/ai-chat/conversation/:conversationId/messages/:messageId` | Deletes a message from an owned conversation; returns 204 |

Chat controllers catch errors and forward them to the global error handler. Invalid input returns 400, inaccessible message operations return 403, and missing conversations or messages return 404. Unexpected database errors return a generic 500 response.

The chat migration adds `Conversation` and `Message` tables, including message roles. Apply it with `npm run db:deploy` in `backend/` using a reachable `DATABASE_URL`, or rebuild the Compose backend so its startup command applies pending migrations.
