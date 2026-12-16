# Cloudflare R2

Files live in R2 (D11): originals, previews and ZIPs. Browsers upload and download straight from R2 with URLs the API signs, so files never go through Cloud Run and egress is free. Only [`apps/api/src/storage`](../../apps/api/src/storage) holds R2 credentials (#118); the rest of the API injects `OBJECT_STORAGE`.

## Buckets

| Bucket                 | Used by                                     | CORS                                                 |
| ---------------------- | ------------------------------------------- | ---------------------------------------------------- |
| `focaldrop-dev`        | Both owners' machines (`apps/api/.env`)     | [`r2-cors-dev.json`](r2-cors-dev.json)               |
| `focaldrop-staging`    | Cloud Run staging and the `pr-<n>` previews | [`r2-cors-staging.json`](r2-cors-staging.json)       |
| `focaldrop-production` | Production (#126)                           | [`r2-cors-production.json`](r2-cors-production.json) |

R2 has no local emulator for its S3 API, so development uses a real bucket of its own. All three are in **Eastern North America (ENAM)**, next to Cloud Run in `us-east4`, with no jurisdiction. A location hint only applies the first time a bucket name is created. Each bucket keeps R2's default rule that aborts incomplete multipart uploads after 7 days.

## Tokens

One **Account API token** per bucket (`focaldrop-api-dev`, `-staging`, `-production`), with **Object Read & Write** on that bucket only, so a leaked key reaches one environment. Account tokens belong to the Cloudflare account rather than to a person, because both owners share it. They expire on **2027-12-02**: create the new ones before then and replace them everywhere below.

The values live in Bitwarden, one item per environment, and from there go to:

| Environment | Access Key ID                                                    | Secret Access Key                                                                                                      |
| ----------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| dev         | `apps/api/.env`                                                  | `apps/api/.env`                                                                                                        |
| staging     | Secret `R2_ACCESS_KEY_ID` of the `staging` Environment in GitHub | Secret Manager `api-r2-secret-access-key-staging` ([infra/gcp](../gcp/README.md#before-the-first-api-deploy-issue-16)) |
| production  | Same, in the `production` Environment                            | Secret Manager `api-r2-secret-access-key-production`, readable from #126                                               |

The bucket name goes in the `R2_BUCKET` variable of each GitHub Environment, and the account ID is the repository variable `CLOUDFLARE_ACCOUNT_ID`.

## CORS

The JSON files here are the policies set in the dashboard (bucket > _Settings_ > _CORS Policy_ > _JSON_). They allow `GET`, `HEAD` and `PUT` with `Content-Type` from each environment's web origins only, and expose `ETag`. Change the file and the dashboard together, in the same PR. The upload work (#121) may widen them.

A preflight shows what a bucket allows. Replace `<account id>` with the value of `CLOUDFLARE_ACCOUNT_ID`; only an allowed origin gets `Access-Control-Allow-Origin` back:

```bash
curl -si -X OPTIONS "https://<account id>.r2.cloudflarestorage.com/focaldrop-staging/smoke/preflight.txt" \
  -H 'Origin: https://focaldrop-web-staging.focaldrop.workers.dev' \
  -H 'Access-Control-Request-Method: PUT' \
  -H 'Access-Control-Request-Headers: content-type'
```

## Check a bucket

`pnpm storage:smoke` signs a `PUT`, uploads with it, checks that another `Content-Type` is refused, reads the object back and deletes it ([`apps/api/README.md`](../../apps/api/README.md#object-storage-issue-118)).

## Sources

- CORS: https://developers.cloudflare.com/r2/buckets/cors/
- Presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- Tokens: https://developers.cloudflare.com/r2/api/tokens/
- Location: https://developers.cloudflare.com/r2/reference/data-location/
- Lifecycle rules: https://developers.cloudflare.com/r2/buckets/object-lifecycles/
