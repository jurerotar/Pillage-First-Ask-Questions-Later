# Architecture Documentation for `Pillage First, Ask Questions Later`

## 1. Introduction

This guide explains how **Pillage First, Ask Questions Later** stores game worlds, runs database migrations, and
sends requests between the frontend and the game worker. For local setup and the repository layout, see the
[contribution guide](../CONTRIBUTING.md).

## 2. App architecture

The game UI sends requests through a typed API client to a browser worker, which reads and writes game state in SQLite WASM.

### SQLite WASM persisted database

This project uses [SQLite WASM](https://github.com/sqlite/sqlite-wasm) as data storage provider. Each game world has its
own database. Database is created and seeded on game world creation and fully deleted on game world deletion.

#### Table schemas

All table schemas are defined in SQL files with `STRICT` mode enabled. This ensures that SQLite enforces data types for
all columns, providing better data integrity. Schemas often include foreign key constraints to maintain relational
integrity.

See the [village schema](../packages/api/src/db/schemas/villages-schema.sql) for an example.

#### Seeders

Seeders are responsible for populating the database with initial data when a game world is created. This includes
loading static data (like building and unit statistics) and generating dynamic world data (like the map grid, oases, and
starting player information).

Seeders use the `database` facade to execute `INSERT` statements, often in batches (using `batchInsert` utility) for
better performance when dealing with large amounts of data like map tiles.

See the [server seeder](../packages/api/src/db/seeders/server-seeder.ts) for an example.

#### Index creation during seeding

Some indexes are defined in separate SQL files and created after their tables are populated. This speeds up seeding by
avoiding index updates for each inserted row.

#### Queries and validation

We use vanilla SQL because the alternatives we tried often resulted in poorer performance and more code.
The [database adapter](../packages/utils/src/facades/database-facade.ts) uses Zod schemas to validate the shape
and types of query results at runtime.

#### Database migrations

Each world stores its database version in SQLite’s `PRAGMA user_version`. When a world opens, the
[database worker](../packages/api/src/worker/database.ts) checks that the saved version is supported and calls
[`upgradeDb`](../packages/api/src/db/migrations/upgrade-db.ts). It runs the applicable schema and data migrations
in order. [`migrateTo`](../packages/api/src/db/migrations/migrate-db.ts) records each migration’s version after it succeeds.

When changing the schema, update the [database setup used by new worlds](../packages/api/src/db/migrations/migrate.ts)
and add an upgrade step for existing worlds.

### Local API contract

The game frontend sends requests to a browser worker. Each route has an HTTP-style method and path.
Controllers declare their request parameters, request body, and success response using Zod schemas.
The worker matches incoming requests by method and path, parses the path and query parameters and body, and calls
the controller with the parsed input and the database facade.

- [`controller.ts`](../packages/api/src/http/controller.ts) defines the controller contract.
- [`server-controllers.ts`](../packages/api/src/http/controllers/server-controllers.ts) shows how `GET /server` declares its response schema.
- [`api-routes.ts`](../packages/api/src/http/api-routes.ts) registers controllers, and
  [`route-matcher.ts`](../packages/api/src/http/route-matcher.ts) matches and parses requests.

`npm run generate-api-route-types` generates TypeScript declarations from the route registry and controller definitions.
The frontend's [typed API client](<../apps/web/app/(game)/providers/api/utils/typed-api-client.ts>) uses these declarations
to infer request and response types for each route. To add a route, follow the
[controller registration instructions](../packages/api/README.md#registering-new-controllers).

### Worker transport

1. [`ApiProvider`](<../apps/web/app/(game)/providers/api/api-provider.tsx>) gives the game UI a typed client backed by the
   [worker fetcher](<../apps/web/app/(game)/providers/api/utils/worker-fetch.ts>).
2. The fetcher creates a `MessageChannel` for each request and sends the URL, method, and body to the worker with one
   of the channel's ports.
3. The [API worker](../packages/api/src/worker/api-worker.ts) dispatches the request to the controller and replies on the
   transferred port with either `{ data }` or a serialized controller error. The fetcher rejects on controller errors
   or when no reply arrives within 10 seconds.

The worker sends asynchronous notifications through a separate
[notification port](../packages/api/src/worker/notification-port.ts) established during worker initialization.
When a game event resolves successfully, `ApiProvider` uses the notification to invalidate the affected React Query
cache entries.
