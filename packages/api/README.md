# @pillage-first/api

This package contains worker-api, event scheduler, "backend" controllers, and the game world's SQLite schemas, indexes, seeders, triggers, and migrations. Please refer to [ARCHITECTURE.md](../../docs/ARCHITECTURE.md) for more information.

## Database code

Database code lives in `src/db`. The API worker opens and closes the database through `src/worker/database.ts` and applies upgrades from `src/db/migrations/upgrade-db.ts`.

- `@pillage-first/api/db` exports `migrateAndSeed` and `upgradeDb` for database creation, upgrades, and SQL tooling.
- `@pillage-first/api/testing` exports `prepareTestDatabase` for tests. The Vitest global setup in `src/db/testing/global-setup.ts` provides the seeded database buffer.

These entry points can be imported independently of the API worker entry point.

### SQL extraction

Run these optional commands from the repository root. They write their output to `node_modules/@pillage-first/dev`.

- `npm run extract-sql-schema` writes `schema.sql` and `db.sqlite3` for inspecting table definitions and indexes.
- `npm run extract-sql-usage` writes application queries to `statements.sql` for investigating query performance and index usage.
- `npm run extract-sql-seeder-usage` writes game world seeding statements to `seeder-statements.sql` for investigating seeding performance.

## Registering new controllers

1. Create a controller using `createController` in `src/http/controllers`.
   - Define the route path, method, request params, request body, and `response` schema in the `createController` call.
   - Controller `path`, `query`, and `body` params are inferred from those colocated Zod schemas.
   - The controller return type is inferred from the success response schema.
   - Omit `response`/`responses` for no-content endpoints; they generate a `204` response.
2. Register the controller in `src/http/api-routes.ts`.

### Example

```typescript
// src/http/controllers/my-controller.ts
export const getMyData = createController('/my-path/:id', {
  summary: 'Get my data',
  requestParams: {
    path: z.strictObject({
      id: z.coerce.number(),
    }),
  },
  requestBody: z.strictObject({
    enabled: z.boolean(),
  }),
  response: myDataSchema,
})(({ database, body, path }) => {
  const { id } = path; // id is typed from the colocated path schema
  const { enabled } = body; // body is typed from requestBody
  // ...
});
```

## Error handling

Throwing errors in controllers is the preferred way to stop execution. When an error is thrown, it is automatically caught by the API worker and sent to the frontend, where it is displayed as an error toast.
