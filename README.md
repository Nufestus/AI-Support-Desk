# AI Support Desk

**Status: Work in progress — this project is still under development and is not finished.**

AI Support Desk is a full-stack customer support application for viewing orders and managing support conversations. The interface is branded **Relay**. The goal is to bring order information and an AI-powered support assistant into one place, so customers can find answers without switching between separate tools.

The current implementation includes account authentication, order management, and persistent conversations with Gemini responses. The assistant retrieves relevant policy excerpts from local Markdown documents and combines them with recent chat history and relevant orders belonging to the signed-in customer.

## Current Features

- **Accounts and sessions:** Register, log in, view the signed-in account, log out, and revoke all account sessions through the API.
- **Orders dashboard:** Browse orders with search, status and date filters, and pagination.
- **Order management:** Create orders with item names, quantities, and a total. Open an order and choose **Edit order** to change its items, total, status, or tracking number.
- **Order API:** Create, retrieve, update, and delete orders belonging to the authenticated user.
- **Support conversations:** Create conversations, switch between saved conversations, save messages, and delete conversations from history after confirmation. Deleting a conversation also removes its messages. The backend also supports deleting individual messages.
- **RAG answers:** Load policy files from `backend/knowledge-base/`, cache their MiniLM embeddings in memory, retrieve matching excerpts, and generate plain customer answers. Internal document references stay on the backend.
- **Customer context:** Use at most 12 recent messages and fetch only a requested order or up to three recent customer-owned orders when needed. General policy questions do not send order records.
- **Profile overview:** Display the authenticated user's name and email.
- **Access control:** Order and conversation endpoints scope access to the signed-in user.

## What Is Still Unfinished

- Profile editing, password changes, and shipping-address management.
- Completing and validating the full customer support workflow.

Features, database models, and API behavior may change as development continues.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL, Prisma ORM |
| Validation and logging | Zod, Pino |
| Authentication | Cookie-based sessions, scrypt password hashing |
| Infrastructure | Docker, Docker Compose, Nginx |
| Backend tests | Vitest, Supertest |
| AI | Local MiniLM embeddings, in-memory cosine similarity search, Gemini Developer API |

## How It Fits Together

The Next.js frontend calls the Express REST API through `/api` routes. The backend handles authentication, validates requests, checks resource ownership, and uses Prisma to read and write PostgreSQL data.

The main data models are users, sessions, orders, order contents, conversations, and messages. Conversations belong to users, and messages belong to conversations. Orders also belong to individual users.

In Docker Compose, Nginx provides a single entry point for the frontend and API. PostgreSQL data persists in a named Docker volume. The backend applies pending database migrations when its container starts.

## Project Structure

```text
AI-SupportDesk/
├── frontend/                 # Next.js application
│   └── src/
│       ├── app/              # Login, registration, orders, assistant, profile
│       ├── components/       # Interface and interactive features
│       └── lib/              # Shared API client
├── backend/
│   ├── src/
│   │   ├── resources/        # Authentication, orders, and chat endpoints
│   │   ├── middlewares/      # Authentication, security, and error handling
│   │   └── services/         # Database, sessions, and the RAG pipeline
│   ├── knowledge-base/       # Markdown policy documents supplied as files
│   ├── prisma/               # Database schema and migrations
│   └── tests/                # API tests
├── nginx/                    # Reverse proxy configuration
├── docker-compose.yml        # Full application stack
└── docker-compose.dev.yml    # Backend development override
```

## Run with Docker Compose

Requires Docker with Docker Compose. Make is optional.

1. Copy the example configuration:

   ```sh
   cp .env.example .env
   ```

2. Set your PostgreSQL credentials in `.env`. Keep `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` consistent with `DATABASE_URL`. For the Compose network, the database host is `postgres`. Set `GEMINI_API_KEY` in this file or `backend/.env`; keep it server-side. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`.

3. Build and start the application:

   ```sh
   docker compose up --build -d
   ```

4. Open **http://localhost:8080** and register an account.

The API is available through `http://localhost:8080/api/...` and directly at `http://localhost:8000/api/...`. The backend health check is `GET http://localhost:8000/`.

For AI replies, add UTF-8 Markdown documents to `backend/knowledge-base/`. The first question loads the local embedding model; later questions reuse document vectors until a file changes. Model assets persist in a Docker volume, while document vectors stay in process memory. Gemini's free tier has project quotas; quota and connection failures produce a generic assistant reply while preserving the customer message. [Model and free-tier details](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite)

If another project uses port 8080, set `NGINX_PORT` to a free port and include that URL in `CORS_ORIGINS` before starting this stack. See the [RAG implementation guide](backend/src/services/rag/README.md) for the request flow and API contract.

Useful commands:

| Command | Purpose |
| --- | --- |
| `make up` | Build and start the stack |
| `make logs` | Follow container logs |
| `make ps` | Show service status |
| `make down` | Stop the stack |
| `make db` | Start only PostgreSQL |

Stopping the stack preserves the database volume. Host ports can be changed with `NGINX_PORT` and `BACKEND_PORT` in `.env`.

## Local Development

Requires Node.js **22.13 or newer**, npm, and a reachable PostgreSQL instance. The frontend and backend are separate npm projects.

For the backend:

```sh
cd backend
npm ci
cp .env.example .env
# Set DATABASE_URL to your reachable PostgreSQL database.
npm run db:deploy
npm run dev:local
```

The backend defaults to port **8000**. Use `npm run db:migrate` when creating migrations during schema development. The backend's `npm run dev` script starts the Docker development stack; `dev:local` runs the API directly on your machine.

In another terminal, start the frontend:

```sh
cd frontend
npm ci
npm run dev
```

Open **http://localhost:3000**. Next.js forwards `/api` requests to `http://127.0.0.1:8000` by default. Set `BACKEND_URL` when using a different backend address.

The Compose database does not publish a host port by default. Running the backend directly requires a PostgreSQL instance accessible from your machine.

## API Overview

| Route group | Purpose |
| --- | --- |
| `/api/auth` | Registration, login, current user, and logout |
| `/api/order` | Authenticated order listing, lookup, creation, updates, and deletion |
| `/api/ai-chat` | Authenticated conversation history and message persistence |

Authentication uses an HttpOnly, SameSite=Lax session cookie. Passwords are hashed with scrypt, and session tokens are stored as hashes. Browser requests include credentials; allowed origins are configured through `CORS_ORIGINS`. Set `COOKIE_SECURE=true` when serving over HTTPS.

`DELETE /api/ai-chat/conversation/:conversationId` deletes an owned conversation and its messages, returning `204`. Missing conversations and conversations owned by another user return `404`.

### Creating and editing orders

From **Orders**, choose **Create order**, add at least one item, and enter the order total in USD. Quantities must be positive whole numbers, and the total must be greater than zero. New orders receive their order number, tracking number, and pending status automatically. To edit one, open its details and choose **Edit order**. **Cancel** discards the form without saving.

`POST /api/order/createOrder` accepts `{ "price": 49.99, "contents": [{ "name": "Keyboard", "quantity": 2 }] }`. `PATCH /api/order/:orderNumber` accepts any of `price`, `contents`, `status` (`PENDING`, `SHIPPED`, `DELIVERED`, `CANCELLED`), and `trackingNumber`. Supplying `contents` replaces the item list; omitting it preserves the current items. An order supports 1–100 items. Item names are limited to 100 characters and tracking numbers to 200 characters. Tracking numbers must be unique.

Creation and item replacement use atomic nested writes. All order reads include their items, and updates can only target orders owned by the authenticated user. The API assigns ownership from the session, never from request data.

The order-management migration converts existing text descriptions into item records while preserving the complete original text. Metadata that older orders did not record stays empty. New orders use the normal generated identifiers, timestamps, and pending status. Apply migrations with `npm run db:deploy`; the backend container does this automatically on startup.

## Development Checks

```sh
# Backend
cd backend
npm test
npm run lint
npm run build

# Frontend, from the repository root
cd frontend
npm run lint
npm run build
```

The backend API tests use mocked database access and do not require a running PostgreSQL server. These checks do not imply that the unfinished AI workflow is complete.

## License

[MIT](LICENSE)
