# Architecture Notes

## Goal

The project implements a small image upload API and keeps the boundaries narrow enough to isolate image processing, filesystem storage and persistence concerns without adding much ceremony.

## Main flow

1. The controller accepts HTTP input and delegates immediately.
2. DTOs validate transport-level rules such as title length and pagination limits.
3. `ImageProcessingService` validates the binary payload, normalizes orientation, resizes the image and converts it to `webp`.
4. `ImageStorageService` stores the processed binary on the filesystem.
5. `ImageRepository` persists metadata in PostgreSQL.
6. `ImagePresenter` maps persistence objects to stable API responses.

## Why these boundaries

- HTTP concerns stay inside controllers and DTOs.
- Binary/image concerns stay outside orchestration.
- Filesystem concerns stay outside business logic.
- Repository abstraction keeps TypeORM out of higher-level services and makes unit tests cheaper.
- Upload limits are enforced at the multipart layer, while image-level safety checks stay inside the processing service.

The task is small, so the abstractions are only there where they isolate volatile concerns or make integration tests cheaper to write.

## Persistence strategy

The project uses explicit TypeORM migrations instead of `synchronize=true`.

Reasons:

- schema changes stay reviewable
- local, CI and production bootstrapping are closer to each other
- the project avoids the "task code only works on my machine" smell
- runtime UUID generation is defined in the database schema as well as in ORM metadata

The current schema is intentionally minimal:

- `images.id`
- `images.title`
- `images.storageKey`
- `images.mimeType`
- `images.width`
- `images.height`
- timestamps

One index is included for the default list order:

- `createdAt`

The list query also uses a secondary `id` sort to keep pagination deterministic when multiple rows share the same timestamp.

The `title` filter intentionally stays simple and escaped for correctness. It is not advertised as index-optimized because the query uses a case-insensitive substring match.

## Failure handling

The code explicitly handles partial failure between filesystem and database writes.

Create flow:

- process image
- save file
- persist metadata
- if DB persistence fails after file write, try to remove the stored file

Delete flow:

- read metadata
- move stored file to a temporary trash area
- delete DB record
- purge the trashed file on success
- restore the file if the DB step fails

This is not full distributed consistency, but it is the right level of pragmatism for this assignment.

## Request observability

Two lightweight mechanisms were added:

- `x-request-id` on every response
- normalized error responses with timestamp, path and request id
- split health endpoints for liveness and readiness
- explicit `413` handling for multipart size limits
- request logs are emitted after the response finishes, so the final HTTP status is the one that gets recorded

The storage directory is prepared during application startup. Readiness checks only verify access to dependencies and do not create directories as a side effect.

This makes debugging easier without adding heavy infrastructure.

## Testing strategy

The test suite mixes two layers:

- unit tests for orchestration and image validation
- focused unit tests for infrastructure behavior such as storage lifecycle, request id propagation and normalized HTTP errors
- integration-style Nest test using `sql.js` for the fast local path and PostgreSQL with auto-applied migrations for the runtime-like path

The integration test intentionally exercises real upload behavior:

- multipart upload
- multipart rejection paths such as missing file and oversize payload
- image processing through `sharp`
- persistence
- filesystem storage
- retrieval
- deletion
- readiness endpoints

That gives much better confidence than controller-only mocks.

Coverage is gated only for executable application logic exercised by unit tests. Full end-to-end confidence still comes from the integration suite, while declarative Nest modules, transport metadata and other framework wiring stay outside the coverage gate so the metric remains reviewable.

## Intentional trade-offs

- Filesystem storage was kept because the assignment explicitly allows it and it keeps the local setup simple.
- The API stores transformed output only. Original files are not retained because the task does not require asset versioning.
- The search filter uses case-insensitive partial matching and escapes wildcard characters for predictable behavior.
- `DELETE /images/:id` is an extension beyond the assignment itself, added because resource lifecycle handling is a strong signal in a backend submission.
- The application and migration entrypoints fail fast on missing configuration instead of falling back to demo defaults in runtime-critical paths.

## What I would add next in a real product

- object storage adapter such as S3
- virus scanning or media moderation hook before persistence
- background jobs for heavyweight processing variants
- metrics and structured log shipping
- explicit auth and rate limiting
- stronger query support if filtering grows beyond title search
