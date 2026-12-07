COMPOSE := docker compose

.PHONY: up down build logs ps db seed test

up:
	$(COMPOSE) up --build -d

down:
	$(COMPOSE) down

build:
	$(COMPOSE) build

logs:
	$(COMPOSE) logs -f

ps:
	$(COMPOSE) ps

db:
	$(COMPOSE) up -d postgres

seed:
	$(COMPOSE) exec -T backend node dist/scripts/seedUsers.js

test:
	npm --prefix backend test
	npm --prefix backend run lint
	npm --prefix frontend run lint
