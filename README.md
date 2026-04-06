# Future Mind NodeJS Task

This repository implements the Future Mind image-upload recruitment task from `https://gitlab.futuremind.dev/fm-public/nodejs-task`.

The focus is on a small API with explicit validation, repeatable bootstrapping and tests around the failure-prone paths:

- `NestJS` with strict TypeScript
- `PostgreSQL` as the runtime database
- filesystem storage with explicit cleanup on partial failures
- binary image validation and processing through `sharp`
- migrations-first persistence workflow
- Swagger/OpenAPI docs
- unit + integration coverage
- Docker-based local development and production smoke coverage

## Highlights

- `POST /images` accepts `multipart/form-data`, validates the binary payload and converts output to optimized `webp`
- upload size is enforced before image decoding, and animated or multi-page inputs are rejected explicitly
- `GET /images` supports pagination and title filtering
- `GET /images/:id` returns a single image object
- `DELETE /images/:id` deletes metadata and uses a trash/restore flow to avoid orphaning state on partial failure
- `/uploads/*` exposes stored files
- `/docs` exposes Swagger UI
- `/health/live` exposes process liveness
- `/health/ready` exposes dependency readiness
- `/health` remains as a readiness alias
- every response includes `x-request-id`
- errors are returned in a normalized JSON shape

## Architecture

The code is intentionally split into small layers:

- `controller`: HTTP contract only
- `dto`: validation and transport constraints
- `service`: orchestration and failure handling
- `repository`: persistence access
- `storage service`: filesystem concerns
- `image processing service`: binary transformation concerns
- `presenter`: response mapping

The implementation deliberately avoids a few shortcuts that would make the API less predictable:

- file validation does not trust the client MIME type alone
- upload limits are enforced at the multipart layer and still return the normalized JSON error format
- database and filesystem writes are treated as a two-step workflow with compensation
- delete flow stages the file in a temporary trash area before metadata removal, then restores it if the DB step fails
- `title` filtering escapes SQL wildcard characters instead of accidentally treating user input as a pattern
- persistence is based on migrations, not `synchronize=true`
- readiness checks verify dependencies without mutating them

## Project structure

```text
src/
  common/
    config/
    http/
    persistence/
      migrations/
    swagger/
  health/
  images/
    dto/
    entities/
    presenters/
    repositories/
    services/
test/
  images.e2e.spec.ts
```

## Quick start

1. Use `Node.js 22` and `npm 10+`:

```bash
nvm use
```

2. Copy the environment file:

```bash
cp .env.example .env
```

3. Install dependencies:

```bash
npm install
```

4. Start PostgreSQL:

```bash
docker compose up -d database
```

5. Run migrations:

```bash
npm run migration:run
```

6. Start the API:

```bash
npm run start:dev
```

If you want a single Dockerized workflow, use:

```bash
docker compose up --build
```

The compose setup runs migrations before starting the API container.
It does not require a local `.env` file to boot, because sensible defaults are defined directly in `docker-compose.yml`.
Inside Docker, the API connects to PostgreSQL through the Compose service name `database`, while a host-run app can still use `localhost` from `.env`.
If your host already uses port `3000` or `5432`, you can override only the published ports with `HOST_PORT` and `POSTGRES_HOST_PORT` without changing the container-internal runtime ports. When remapping the API port, set `APP_URL` to the same host-visible URL so generated file links stay correct.
If the API is served behind a subpath, for example `http://localhost:3000/api`, generated upload URLs keep that subpath.

If you want to smoke the production image locally, use:

```bash
docker compose -f docker-compose.prod.yml up --build
```

The production image prepares the mounted `/app/storage` volume first and then drops privileges before running migrations and starting the API process.

## API contract

### `POST /images`

`multipart/form-data` fields:

- `file`: image file
- `title`: string
- `width`: integer
- `height`: integer

Response:

```json
{
  "id": "e761f8a6-acde-4789-a18d-7cece2f95d89",
  "url": "http://localhost:3000/uploads/e761f8a6-acde-4789-a18d-7cece2f95d89.webp",
  "title": "Homepage hero banner",
  "width": 1200,
  "height": 800
}
```

### `GET /images`

Query params:

- `title`: optional partial match
- `page`: default `1`
- `limit`: default `20`, max `100`

Response:

```json
{
  "data": [
    {
      "id": "uuid",
      "url": "http://localhost:3000/uploads/file.webp",
      "title": "Homepage hero banner",
      "width": 1200,
      "height": 800
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

### `GET /images/:id`

Returns a single image object.

### `DELETE /images/:id`

Deletes a single image and returns `204 No Content`.

Oversize uploads return `413 Payload Too Large` with the same normalized error contract.

## Error format

Validation and application errors follow a consistent contract:

```json
{
  "statusCode": 422,
  "code": "VALIDATION_ERROR",
  "message": "Uploaded file is not a valid image.",
  "path": "/images",
  "requestId": "54117fbf-2cd9-4df6-b621-c56f29debcab",
  "timestamp": "2026-04-03T18:00:00.000Z"
}
```

## Example upload

```bash
curl -X POST http://localhost:3000/images \
  -F "title=Homepage hero banner" \
  -F "width=1200" \
  -F "height=800" \
  -F "file=@./example.jpg"
```

## Commands

```bash
npm run lint
npm run build
npm run test
npm run test:unit
npm run test:cov
npm run test:integration
npm run db:wait
npm run migration:run
npm run migration:revert
```

## CI and Review Docs

- `.gitlab-ci.yml` runs lint, build, the local integration suite, and a dedicated PostgreSQL-backed integration job
- `.gitlab-ci.yml` enforces a coverage gate on executable application logic, not only green tests
- full API coverage still comes from `npm test`, while `npm run test:cov` targets executable logic that should stay unit-testable
- `.gitlab-ci.yml` also smoke-tests the production Docker Compose path
- `ARCHITECTURE.md` explains boundaries, trade-offs and failure-handling choices for code review

## Test strategy

`npm test` runs:

- focused unit tests for image processing and orchestration
- an integration-style Nest test that uploads a real image, persists metadata, stores the processed file and exercises the public endpoints end-to-end
- the default local e2e path uses `sql.js` for speed, while `npm run test:integration:postgres` runs the same public API spec against PostgreSQL with TypeORM migrations enabled

## Notes

- Runtime and migration paths are now fail-fast: use a real `.env` file or explicit environment variables instead of hidden defaults.
- Production dependency warnings from `@nestjs/config` and `@nestjs/swagger` still depend on upstream `lodash`. The avoidable `multer` and `path-to-regexp` issues were already removed or pinned away in this starter.
