# @focaldrop/api

NestJS 12 API for Focal Drop, using ESM and the monorepo's shared TypeScript,
ESLint and Prettier configuration.

`GET /health` returns HTTP 200 with the API status and the version declared in
this package's `package.json`:

```json
{ "status": "ok", "version": "0.0.1" }
```

The response is validated with `HealthResponseSchema` from `@focaldrop/shared`.
The package version is loaded once in `src/constants/app.constants.ts`.
This endpoint checks that the API responds; it does not check database connectivity.

## Development

Run these commands from the repository root, with the Node and pnpm versions
pinned by the project:

```sh
pnpm install --frozen-lockfile
```

Copy this app's `.env.example` to `apps/api/.env`, then start the workspace:

```sh
pnpm dev
```

The health endpoint is <http://localhost:3001/health>. Turbo builds workspace
dependencies before starting their consumers. To run only the API in watch mode:

```sh
pnpm exec turbo run dev --filter=@focaldrop/api
```

The API loads `apps/api/.env` when present. Variables supplied by the environment
take precedence. Zod validates the configuration during startup:

| Variable              | Required | Values / default                                                                     |
| --------------------- | -------- | ------------------------------------------------------------------------------------ |
| `NODE_ENV`            | Yes      | `development`, `test` or `production`                                                |
| `APP_ENV`             | No       | `development`, `test`, `staging` or `production`; defaults to `NODE_ENV`             |
| `PORT`                | No       | Integer from 1 to 65535; defaults to `3001`                                          |
| `SENTRY_DSN`          | No       | HTTP(S) DSN for the existing API project; empty disables Sentry                      |
| `SENTRY_ENVIRONMENT`  | No       | Deployment label, e.g. `staging`; defaults to `NODE_ENV`                             |
| `DATABASE_URL`        | Yes      | PostgreSQL runtime connection using `app_api`; never the migrations administrator    |
| `DEFAULT_AGENCY_SLUG` | No       | Valid fallback slug outside production; a nonempty value prevents production startup |

Invalid configuration stops startup and identifies the affected variable.
Restart the API after changing environment variables.
`config/env.ts` validates `APP_ENV` and `DEFAULT_AGENCY_SLUG` together before
Nest starts. Database URLs keep their separate runtime/migrations validators,
so database CLI commands do not depend on HTTP-server settings.

## Logs and error reporting

Nest logs and startup failures use one JSON object per line, with a level,
timestamp, context and message. Colors are disabled so log collectors can parse
the output directly.

When `SENTRY_DSN` is present, `src/main.ts` initializes `@sentry/nestjs` before
dynamically loading the Nest bootstrap. This order lets the SDK instrument ESM
modules before they load. The global Sentry exception filter reports unexpected
server errors; expected HTTP errors such as 400 responses are not reported.
Sentry 11 replaced `sendDefaultPii` with
[`dataCollection`](https://github.com/getsentry/sentry-javascript/blob/11.8.0/MIGRATION.md).
Our policy in `src/constants/sentry.constants.ts` disables automatic user info,
cookies, headers, bodies, query parameters and integration payload collection.
Performance tracing is disabled, and releases use `focaldrop-api@<package version>`.

`configureApp()` in `src/bootstrap.ts` holds the HTTP settings that the server
and the e2e tests share. JSON and urlencoded bodies are never decompressed: a
`Content-Encoding` other than `identity` gets a 415. Parser rejections (415, and
413 over the 100 KB default limit) become `HttpException`s, so they answer the
same way but stay out of Sentry instead of draining its quota.

Issue #9 already provisioned the Sentry API project. For staging, use its DSN
from the team's secret store and set `SENTRY_ENVIRONMENT=staging`; do not create
a second project or commit the DSN. A post-deploy check in the real Sentry project
still requires that environment's DSN and access to its dashboard.

## Database (issue #11)

The milestone-0 schema lives in `src/db/schema/`: `agencies`, `agency_domains`,
`profiles` and `agency_members`. Application IDs use UUID v7; a profile keeps the
identifier assigned by Supabase Auth. `verified_at`, notification preferences and
storage-policy acceptance are included now as required by the data design.

After starting [local Supabase](../../infra/supabase/README.md), copy the database
settings from `.env.example` to `apps/api/.env` and run from the repository root:

```sh
pnpm db:migrate
pnpm db:generate --name=describe_the_change
```

`db:migrate` requires `MIGRATIONS_DATABASE_URL`; it never uses `DATABASE_URL`.
Use the administrator/session connection for DDL, never the transaction pooler.
Both root commands build `@focaldrop/shared` first, so they also work in a fresh
clone and after changes to its exports (D120).
`db:generate` reads all exports from `src/db/schema/index.ts` and needs no database credentials. Review and commit the generated SQL,
snapshot and journal together. The first migration is `drizzle/0001_platform.sql`;
its final section contains the custom layer-0 grants and policies (D60).

Supabase owns `auth.users`, `anon`, `authenticated` and `service_role`; migrations do not recreate
them. Every platform table has RLS enabled, no grants to `PUBLIC`, `anon`,
`authenticated` or `service_role` (including `TRUNCATE`, `REFERENCES` and `TRIGGER`), and a CRUD policy for `app_api`. The runtime role has no superuser,
role-creation or RLS-bypass privileges. Its password is deliberately absent from
migrations: the local seed configures a Docker-only password; staging must
provision its own password outside Git. Layer 0 deliberately allows `app_api`
across agencies; guards/repositories implement layer 1 (#12–#14).

`pnpm test` skips integration suites when `TEST_DATABASE_URL` is absent outside CI.
In CI the suites always run and fail if that variable is missing; the workflow
explicitly supplies both `TEST_DATABASE_URL` and `MIGRATIONS_DATABASE_URL`.
Integration tests require `TEST_DATABASE_URL` pointing to
a loopback PostgreSQL 17 server with `CREATEDB`. Each suite creates and removes its
own `focaldrop_test_*` database and supplies a minimal external Auth fixture. It
checks a fresh migration, constraints, account-deletion cascades, permissions,
RLS and a repeated migration. The `app_api` exercise grants temporary `SET ROLE`
membership inside its transaction and always rolls it back, checking that the
original membership is restored. This also works with Supabase's non-superuser
`postgres` on PostgreSQL 16+. It never resets the database supplied in the URL.

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
pnpm --filter @focaldrop/api test:integration
```

`createDatabase()` uses `prepare: false` for Supabase's transaction pooler. It
returns a typed Drizzle database and the underlying client, which consumers must
close on shutdown. The health endpoint remains independent of database access.

## Tenant resolution (issue #13)

Next forwards the original site's host in `X-Tenant-Host`; the API's own `Host`
header is not used to select an agency. For example:

```powershell
Invoke-RestMethod -Uri 'http://localhost:3001/public/tenant' -Headers @{
  'X-Tenant-Host' = 'LOCALHOST:3000'
}
```

After the local migration/seed, this returns the public `demo` agency:

```json
{
  "id": "<agency UUID>",
  "slug": "demo",
  "name": "Demo agency",
  "status": "active",
  "timezone": "America/Mexico_City",
  "locale": "es-MX",
  "currency": "MXN"
}
```

`PublicTenantSchema` in `@focaldrop/shared` is the response contract. Notification
email/preferences, retention and account-policy settings are not exposed.

- DNS names/IPv4 are lowercased, a port and a final DNS dot are removed.
  Malformed values, URLs, lists/duplicate headers and literal IPv6 are rejected
  with 400. Stored hostnames currently exclude colons.
- A registered host resolves through `agency_domains`. Unknown/missing hosts can
  use `DEFAULT_AGENCY_SLUG` when `APP_ENV` is `development`, `test` or `staging`.
  Without an available default they return 404. Suspended agencies return 404.
- `APP_ENV` describes the deployment separately from Node's runtime mode. For
  Cloud Run staging and PR previews, use `NODE_ENV=production`, `APP_ENV=staging`
  and the existing staging agency's slug as `DEFAULT_AGENCY_SLUG`. The agency
  must first be provisioned in staging (#71); the local seed does not run there.
  This resolves changing preview hosts without registering every PR hostname.
- `APP_ENV=production` never falls back, and a nonempty `DEFAULT_AGENCY_SLUG`
  aborts startup. If `APP_ENV` is omitted, it defaults to `NODE_ENV`, so a
  production runtime remains strict. `SENTRY_ENVIRONMENT` is only a telemetry
  label and cannot enable fallback. Malformed headers never fall back.
- Successful resolutions are cached per normalized host for five minutes in
  each API process, with at most 1,000 entries (oldest inserted entry evicted).
  No external cache is required. Changes to domains and agency suspensions may
  take up to five minutes to appear on each instance; Cloud Run's two instances
  can expire their entries at different times. Immediate invalidation belongs
  with the future domain/suspension operations. Misses and database failures are
  not cached.
- HTTP responses on tenant routes, including errors, use `Cache-Control: no-store`
  to prevent shared caches mixing hosts. Next's explicit tagged application
  cache belongs to the web part of #13 (formerly #19). That forwarding layer
  must overwrite `X-Tenant-Host` from the incoming request's actual hostname,
  rather than trusting a header supplied by the browser.

`TenantMiddleware` runs on `/public` and `/admin`, including nested routes,
before guards/controllers. It resolves the agency, then opens an isolated
`nestjs-cls` context for the rest of that request. Other modules can import
`TenancyModule` and inject `TenantContext`; `get()` fails explicitly if no
context exists. Cached public objects are frozen so one request cannot mutate
another request's agency.

The host selects public context, not authorization. Permissions come from the
session token and the membership (below, and #14); callers must never treat a
supplied tenant host as permission to access private data. These discovery
queries are the exception to requiring an already-known `agency_id`.

`DatabaseModule` owns one runtime pool per process and closes it during Nest
shutdown. `GET /health` does not resolve a tenant or query PostgreSQL. The API
still requires a valid runtime connection URL at startup, but the driver connects
lazily, so health remains available during a database outage.

Tests cover normalization, fallback, TTL/eviction, public projection, failures
and deterministically interleaved requests. PostgreSQL integrations exercise the
real repository and HTTP endpoint with `SET LOCAL ROLE app_api`; temporary
membership grants roll back with their transactions. Existing health/Sentry
e2e tests replace the pool and need no running database.

## Authentication (issue #12)

`AuthGuard` verifies the Supabase access token sent as `Authorization: Bearer`,
with Supabase's public keys and no shared secret. `GET /admin/me` uses it and
returns the profile, the agency of the host and the role (`AdminMeSchema` in
`@focaldrop/shared`), uncached.

```powershell
Invoke-RestMethod -Uri 'http://localhost:3001/admin/me' -Headers @{
  'X-Tenant-Host' = 'localhost'
  Authorization = "Bearer $token"
}
```

A token is valid only with the ES256 algorithm, a signature from the published
keys, an unexpired `exp`, the configured audience, the issuer derived from
`SUPABASE_JWKS_URL` and a UUID as `sub`. The keys are cached for 10 minutes; a
token naming an unknown key fetches them again at most every 30 seconds, so a
rotation needs no restart and junk tokens cannot flood Supabase.

| Status | Meaning                                                    | What the panel does               |
| ------ | ---------------------------------------------------------- | --------------------------------- |
| 401    | No token or an invalid one; the reason is never disclosed  | Back to the login                 |
| 403    | Valid session, but no membership in the agency of the host | Shows that it has no access       |
| 404    | Unknown host (`TenantMiddleware` runs first)               | Shows an error                    |
| 500    | The keys could not be read; reported to Sentry             | Shows an error, keeps the session |

An outage must not look like a bad token, or every signed-in user would be sent
to the login. Staging and production refuse to start without
`SUPABASE_JWKS_URL`; development and test default to the local Supabase CLI.

The e2e tests sign tokens with a test key pair and serve the JWKS over local HTTP,
so fetching, caching and rotation run as in staging. They need no database. The
integration test reads real memberships with `SET LOCAL ROLE app_api`.

## Tenant authorization and private repositories (F5, issue #14)

Private controllers import `AuthModule` and apply the guards in this order:

```ts
@UseGuards(AuthGuard, TenantGuard, RolesGuard)
```

`AuthGuard` verifies the JWT subject. `TenantGuard` looks up that user's current
membership through `AuthRepository`, scoped to `TenantContext`, and makes it
available through `@CurrentMember()`. `RolesGuard` checks `@Roles('owner')` or
`@Roles('owner', 'staff')` against that membership, never a JWT metadata role,
body field or `profiles.is_platform_admin`. Memberships and roles are read on
every request, independently of the public tenant cache.

Method role metadata overrides class metadata. Without `@Roles`, any verified
member is allowed; an empty role list allows nobody. A missing earlier guard
fails closed. `AuthModule` exports the guards and their dependencies so another
feature module can use them without redefining authentication providers.

Missing membership on a private resource returns **404**, just like an unknown
resource. A member with an insufficient role receives **403** before resource
lookup. `/admin/me` explicitly uses
`@TenantAccess({ onMissingMembership: 'forbidden' })` to keep its existing 403
contract, so the panel can explain that this account has no access. Its body is
unchanged, and the membership query runs only once per request.

Repositories for tables with `agencyId` extend `TenantRepository` and receive
`DatabaseService`, `TenantContext` and their table in the base constructor.
Their module also imports `DatabaseModule` and `TenancyModule`.

- `selectForTenant(fields, ...conditions)`, `updateForTenant(values, ...conditions)`
  and `deleteForTenant(...conditions)` always combine their predicates with the
  context's agency ID. Even a list with no additional condition is scoped.
  Select predicates may be `undefined`, so optional filters can be passed here
  without using Drizzle's dynamic query mode.
- `insertForTenant(values)` supplies that agency ID. Inserts and updates overwrite
  a caller-supplied `agencyId` at runtime as well as omitting it from their input
  types; a body cannot transfer a record to another agency.
- These builders already have their filter and do not expose a raw database
  handle. Methods can add joins, limits and `returning()`. A resource lookup or
  mutation must throw `NotFoundException` when no row is returned. Joins must
  still express the correct relationship; the base scopes the repository's table.
- All four operations reject a missing context before touching the database.
  Public tenant discovery and administrative provisioning remain explicit
  exceptions because they establish that context outside private requests.

ESLint forbids `$dynamic` and `onConflictDoUpdate` in `apps/api/src`, except
`src/db/**` (administrative provisioning and seed). `$dynamic().where()` replaces
the existing tenant predicate, and an upsert can update another agency's row
through a globally unique value. The returned Drizzle builders expose these
methods; the lint rule enforces this restriction in CI. Pass optional conditions
to `selectForTenant` instead.

`AuthRepository` uses this base for `agency_members` and joins the global profile
by user ID. `AuthService` renders the member already checked by the guards.
No schema migration or per-agency RLS change is needed for F5; layer 2 of
[ADR-0001](../../docs/adr/0001-shared-database-multi-tenancy.md) is still required
before onboarding a second real agency.

`pnpm --filter @focaldrop/api test:cov` runs unit and HTTP tests and enforces at
least 90% statements, branches, functions and lines **per guard file**. `pnpm test`
runs this check before database integrations. The isolation suite uses signed
test JWTs, a local JWKS and real PostgreSQL with `app_api`: positive reads/writes,
foreign-resource reads/updates/deletes, forged agency IDs and roles, revocation,
different roles across agencies and concurrent requests. Its test-only controllers
use `agency_domains` as existing tenant-owned resources and are excluded from the
production build; F5 adds no artificial business endpoints.

## Local demo (issue #15)

With Docker and Supabase running, first generate `infra/supabase/.env.local` as
described in the [local guide](../../infra/supabase/README.md). Copy the API env
example if absent, then use the root commands:

```sh
pnpm db:migrate
pnpm db:seed
```

| Item                       | Synthetic local value             |
| -------------------------- | --------------------------------- |
| Agency / hostname          | `demo` / `localhost`              |
| Owner email                | `owner@focaldrop.test`            |
| Owner password             | `Focaldrop-local-only-2026!`      |
| Runtime DB role / password | `app_api` / `focaldrop_local_api` |

The seed creates the owner through the **Auth administration API**, confirms the
email, and creates the profile and owner membership. It never inserts passwords
into `auth.users` or uses the disabled Data API. IDs remain stable on reruns;
local edits to the demo agency are preserved. `localhost` belonging to another
agency, or the demo email belonging to an unmarked Auth account, stops the seed
instead of taking them over. A transaction/advisory lock prevents concurrent
seeds from duplicating data. The profile is not a platform administrator.

`NODE_ENV=development` is required. Seed/reset accepts only loopback Supabase
on ports 54321/54322 and the `postgres` database. Remote URLs, alternate databases,
query-string connection overrides and a non-administrator migration connection
are rejected before connecting. Admin keys come from the ignored CLI env file
(or `SUPABASE_SECRET_KEY`); the explicit key takes precedence, followed by the
CLI's modern `SECRET_KEY`, with legacy `SERVICE_ROLE_KEY` only as a fallback
(D121). Modern secrets are sent only in `apikey`; legacy JWTs also use the
`Authorization` header. Keys and tokens are never logged. These credentials
must never be reused in staging or production.

```sh
pnpm db:reset
```

**Reset deletes all data in this project's local Supabase, including Auth users.**
After validating the local configuration, it invokes `supabase db reset --local`
against `infra`, applies the Drizzle history, and provisions the demo again. It
never selects a linked project or reads a remote URL for the subsequent migration.
The seed does not recreate galleries, clients or files: those tables belong to
later milestones (D89).

All four root database commands build `@focaldrop/shared` before running the API
script (D120). No manual shared build is needed for the README's quick start.
CI migrates a fresh clone without `shared/dist`, deliberately makes that build
obsolete before `pnpm db:seed`, then runs `db:verify-local` against a disposable
**real Supabase** stack. It also runs the integration suites with Supabase's
non-superuser `postgres`, resets and verifies again. This checks stable IDs,
counts, password login (200), all revoked client/service-role table privileges
and an actual connection as `app_api`. Unit tests reject unsafe destinations;
Postgres integration tests cover idempotence, concurrent runs and collisions.
The Supabase job runs only when API, shared, Supabase or relevant root/build/CI
files change, so unrelated web or documentation PRs skip it.

## Staging agency (issue #71)

`pnpm db:provision` creates or reuses one agency, its primary domain, its owner's Auth account, profile and `owner` membership in **staging or production**; the local demo stays `pnpm db:seed`. It shares `provisionAgency()` with the seed (`src/db/seed.ts`): running it again changes nothing, and it never takes a slug or hostname from another agency.

- **No passwords.** A new owner account is created confirmed and without a password; the owner sets one with "forgot password" on `/admin/login`. An existing account with that email is reused as it is. Supabase only lets you edit the recovery email with custom SMTP, and its default email does not work with `/admin/auth/confirm` (D133). So until staging has SMTP, create the owner first in the Supabase dashboard (Authentication, Users, Add user, with _Auto Confirm User_), with a password from Bitwarden; the workflow then reuses that account.
- **Guards.** `PROVISION_TARGET` must be `staging` or `production`, and production also needs `--confirm-production`. It reads no `.env` file, so local settings never reach a remote database. Errors name the invalid variables, never their values.
- **Variables:** `PROVISION_TARGET`, `MIGRATIONS_DATABASE_URL` (session pooler, administrator), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `AGENCY_SLUG`, `AGENCY_NAME`, `AGENCY_HOSTNAME`, `OWNER_EMAIL` and, optionally, `OWNER_NAME` (defaults to the agency name).

In staging it runs from the manual workflow [`provision-staging.yml`](../../.github/workflows/provision-staging.yml) (Actions, _Provision staging agency_, _Run workflow_). The repo and its Actions logs are public, so the agency's slug, name and owner email come from secrets of the `staging` Environment (`DEFAULT_AGENCY_SLUG`, `STAGING_AGENCY_NAME`, `STAGING_OWNER_EMAIL`), next to `SUPABASE_SECRET_KEY` and `MIGRATIONS_DATABASE_URL`. The slug is the same one the API uses as its staging fallback (D7). The domain is `focaldrop-web-staging.focaldrop.workers.dev`.

## Object storage (issue #118)

Files live in Cloudflare R2 and never go through the API: it signs a URL, and
the browser uploads or downloads with it straight from R2. `StorageModule` is
the only place with R2 credentials. Other modules inject `OBJECT_STORAGE`
(`ObjectStorage` in `src/storage/object-storage.ts`):

| Method                                               | What it does                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| `presignPut({ key, contentType, expiresInSeconds })` | Signs a `PUT` for one key. `Content-Type` is part of the signature. |
| `head(key)`                                          | Size and `ETag`, or `null` when the object does not exist           |
| `delete(key)`                                        | Deletes it; an object that is already gone is not an error          |

A presigned URL works for anyone who has it until it expires (1 s to 7 days),
so callers ask for the shortest time that works. Keys are built by the server,
never taken from a request: `assertObjectKey` accepts only ASCII segments with
no `.` or `..`, up to 512 characters. R2 refuses an upload whose `Content-Type`
differs from the signed one with `403`. Errors carry the status and the
operation, never a URL, a key or a credential.

The API reads `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and
`R2_SECRET_ACCESS_KEY`, all four or none. Staging and production refuse to start
without them. Locally the API starts without them, and every storage call fails
with a message that says what to set. For development, add the `focaldrop-dev`
bucket and its token from Bitwarden to `apps/api/.env`
([infra/cloudflare/README.md](../../infra/cloudflare/README.md)).

Tests use `InMemoryObjectStorage`, which applies the same key, type and expiry
rules and plays the browser with `upload(url, contentType, bytes)`. The signing
itself is checked against R2 by hand:

```sh
pnpm storage:smoke
```

It signs a `PUT` under `smoke/`, checks that R2 refuses it with another
`Content-Type`, uploads, reads the size back with `HeadObject` and deletes the
object. It prints the bucket and the result, never a URL or a key. Variables set
in the terminal win over `apps/api/.env`, so the same command checks staging
with the staging token.

## Checks and production build

```sh
pnpm exec turbo run lint typecheck test build
pnpm --filter @focaldrop/api start:prod
```

`test` runs configuration and SDK initialization unit tests, plus HTTP end-to-end
tests with Vitest. The e2e tests create their own servers on available ports; they
do not need `pnpm dev` running. `/health` is checked against the version read
independently from this package's `package.json`. Error-reporting tests exercise
the actual SDK and global exception filter with an in-memory transport, so they
never send events to Sentry or require a real DSN. The synthetic error routes exist
only in the test module.

`tsconfig.json` covers source, tests and Vitest configuration. The build uses
`tsconfig.build.json` to compile only application source into `dist/`, with
`src/main.ts` emitted as `dist/main.js`.

Production deployments must retain this package's `package.json` alongside
`dist/`, because the API reads its version at startup.

## Container image and staging deploy (issue #16)

The [`Dockerfile`](Dockerfile) builds from the repository root:

```sh
docker build -f apps/api/Dockerfile -t focaldrop-api .
docker run --rm -p 3001:8080 -e PORT=8080 -e APP_ENV=production -e DATABASE_URL focaldrop-api
```

Export `DATABASE_URL` with the runtime role before running the container.
Production must not receive `DEFAULT_AGENCY_SLUG`.

The first stage installs only this package and `@focaldrop/shared`, compiles
both, and copies the API with its production dependencies using
`pnpm deploy --prod`. `"files": ["dist"]` keeps the compiled code in that copy,
next to `package.json`. The final image is Node 24 slim, runs as `node` and has
no compiler, tests or root tooling.

Every push to `main` that touches the API or shared runs
[`deploy-api.yml`](../../.github/workflows/deploy-api.yml): build, push to
Artifact Registry, `pnpm db:migrate` against staging with
`MIGRATIONS_DATABASE_URL`, `gcloud run deploy` and a smoke test: `/health`, plus
`/admin/me` with a fake token, which proves the API can read the JWKS. In Cloud
Run staging, `NODE_ENV` is `production`, `APP_ENV` is `staging`, `DATABASE_URL`
comes from Secret Manager and `SUPABASE_JWKS_URL` from the GitHub `staging`
Environment variable of the same name. R2 takes the account ID from the
repository variable `CLOUDFLARE_ACCOUNT_ID`, the bucket from the `R2_BUCKET`
variable, the key ID from the `R2_ACCESS_KEY_ID` secret and the secret key from
Secret Manager. The optional fallback slug comes
from the GitHub `staging` Environment secret after provisioning the agency
in #71. The one-time setup is in
[infra/gcp/README.md](../../infra/gcp/README.md#before-the-first-api-deploy-issue-16).

Formatting is managed from the repository root with `pnpm format:check` and
`pnpm format`.
