# FarmGraph / RAJ-URVARA research system

This is the **local persistent research backend**, not the public static dashboard or the original competition evaluator. No government credentials, live stock, farm ownership, or automatic dispatch are included.

## Start locally

Requirements: Node.js 22.13+ with `node:sqlite`, Python 3.11+ and SciPy. Node 24 recommended.

```sh
python3 -m venv .venv-farmgraph
.venv-farmgraph/bin/pip install numpy==2.2.6 scipy==1.15.3
export FARMGRAPH_PYTHON="$PWD/.venv-farmgraph/bin/python"
export FARMGRAPH_DB="$PWD/.local/farmgraph.sqlite"
export FARMGRAPH_API_TOKEN="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
node systems/farmgraph/server.cjs
```

The service binds to loopback only. A fresh database imports all validated public evidence in a transaction, creates a content-addressed snapshot, and persists model evaluations. Reopening the same source snapshot does not duplicate records. Store the database outside the public dashboard path. The token is for local research access; it is not a substitute for production identity, per-user roles, TLS, throttling or authorization.

## API

All routes require `Authorization: Bearer $FARMGRAPH_API_TOKEN`.

| Route | Function |
|---|---|
| GET /health | Snapshot identifier, counts, audit check |
| GET /v1/sources | Evidence provenance |
| GET /v1/districts | Historical district metadata |
| GET /v1/registry | Separate current registry; no boundary crosswalk |
| GET /v1/points?bbox=74,25,77,28&limit=100 | Indexed bounded spatial query (west,south,east,north) |
| GET /v1/points/:id | Point-level satellite and modeled soil evidence |
| GET /v1/clusters | Planning groups |
| GET /v1/clusters/:id | Group evidence, profile and member points |
| GET /v1/history?district=RJ-HIST-JAIPUR | Annual historical nutrient series |
| GET /v1/models/rolling-nutrient-v1 | Per-target rolling-origin backtests and intervals |
| POST /v1/scenarios | Historical nutrient scenario (not physical fertilizer stock) |
| POST /v1/product-scenarios | Explicit product-kg multi-SKU scenario |
| GET /v1/scenarios/:id | Persisted result |
| GET /v1/audit | Hash-linked scenario evidence |

POSTs require JSON and an `Idempotency-Key` header (8–128 safe characters). An exact normalized replay returns the same scenario; conflicting reuse returns HTTP 409. Hashes cover source data, model/solver/schema code and persisted scenario contents. The audit chain is tamper-evident within the database; an administrator able to rewrite the complete chain can defeat it. External signed checkpoints are required for production-grade nonrepudiation.

## Product allocation input contract

The input uses **kg of physical product**, not tonnes of nutrients. Each node-product pair must explicitly specify stock, reserve, and demand, including zero rows. Each directed link has a shared capacity across every SKU, and an explicitly supplied cost per kg. Currency is defined by the caller and not inferred. No product-to-nutrient conversion or agronomic prescription occurs.

```json
{
  "kind": "SCENARIO",
  "unit": "kg_product",
  "nodes": [{"id":"depot"},{"id":"retail"}],
  "products": [{"id":"sku-a"}],
  "links": [{"id":"route-a","from":"depot","to":"retail","capacityKg":100,"costPerKg":2}],
  "inventory": [
    {"node":"depot","product":"sku-a","stockKg":120,"reserveKg":20,"demandKg":0},
    {"node":"retail","product":"sku-a","stockKg":0,"reserveKg":0,"demandKg":100}
  ]
}
```

The LP first maximizes the minimum fulfillment ratio over positive demands, then maximizes total delivered product, then minimizes supplied transfer cost. It preserves reserves and enforces capacity and material conservation. No dispatch authorization is produced. These are planning calculations, not a transport itinerary.

## Run the end-to-end gate

```sh
FARMGRAPH_PYTHON="$PWD/.venv-farmgraph/bin/python" node systems/farmgraph/system-test.cjs
```

The suite uses a temporary database, a loopback HTTP server and synthetic inventory inputs. It tests source ingestion, spatial joins, query bounds, auth, historical evaluations, idempotency, product optimization, restart persistence, and audit tamper detection. No real stock or private records are uploaded. Outputs are written to `systems/farmgraph/evidence/`.

## Data and ML limitations

- 33 historical reporting districts; 41 registry entries are separate, not a geographic crosswalk.
- 3,084 spatial reference points and 145 satellite-derived planning groups, **not verified farms or cadastral boundaries**.
- Six modeled surface-soil properties; no laboratory measurements, available P/K, or parcel prescriptions.
- Four annual historical years, two held-out evaluation years. Rolling-origin WAPE and empirical intervals do not establish prospective performance. Potassium underperforms simple baselines.
- No official dealer-level inventory, product demand, road capacities or government integration is assumed.
- Before production: authenticated authorized parcel and stock connectors, geographic reconciliation, newer crop/season data, uncertainty validation, role-based access and human review, operational capacity data, stronger audit anchoring, backups, observability and security review.

## Operator-only local workflows

Set a separate randomly generated `FARMGRAPH_OPERATOR_TOKEN` (minimum 24 characters; must differ from the research token) before starting the API. Open http://127.0.0.1:8787/workbench in a browser and enter the token manually. The workbench keeps the token in memory only and uses same-origin requests. The research token retains the legacy research-scenario permissions but cannot access the new operator routes. Do not expose this single-operator local service to the internet.

Start a separate worker in a second terminal with the same `FARMGRAPH_DB` and `FARMGRAPH_PYTHON` environment:

```sh
node systems/farmgraph/worker.cjs
```

Use `--once` for a single queue claim. A job is persisted before solving, claimed with a 60-second lease, and fenced with a unique lease token. A worker crash permits recovery after expiry, up to three claims. An explicit solver failure is terminal. The worker performs only simulations; it never dispatches stock.

| Operator route | Function |
|---|---|
| POST /v1/ops/parcels/import | Transactional, versioned polygon batch |
| POST /v1/ops/observations/import | Dated observations linked to exact parcel revision |
| GET /v1/ops/parcels?source=...&bbox=... | Latest parcel revisions intersecting bounding box |
| GET /v1/ops/observations?source=...&parcel=... | Dated observation history |
| POST /v1/ops/jobs | Durable product scenario job |
| GET /v1/ops/jobs/:id | Job status and result |
| GET /v1/ops/audit | Last 200 events and full event-chain verification |

Example import shape (use only your authorized source; the following is a synthetic fixture):

```json
{"kind":"PARCEL_BOUNDARIES","sourceId":"TEST-FIXTURE","asOf":"2024-01-01","authorityAttested":true,"records":[{"parcelId":"opaque-a","geometry":{"type":"Polygon","coordinates":[[[75.1,26.9],[75.101,26.9],[75.101,26.901],[75.1,26.901],[75.1,26.9]]]}}]}
```

Only simple closed WGS84 polygons without holes are accepted, with bounded vertex count, regional coordinate envelope and approximate area. This is **not** a state-boundary verification, cadastral survey, independent authorization check, or parcel-overlap reconciliation. Revisions must advance the source date. Do not supply owner names, identity numbers or personal data. The operator attestation is recorded but not independently verified. Observations require explicit units, date, method and existing parcel revision; modeled soil values are not silently promoted into lab records.

Operational data and job results are separate from the public evidence snapshot and its public dashboard. This is a local prototype; production requires identity integration, source-specific access policies, independent authorization, topology validation, encrypted storage/backups, signed audit anchoring and a reviewed network boundary.

```sh
FARMGRAPH_PYTHON="$PWD/.venv-farmgraph/bin/python" node systems/farmgraph/operations-test.cjs
```

The integration test uses only synthetic opaque parcels and inventory. It checks operator access, validation, atomic rollback, revision history, idempotency, lease recovery, worker fencing, restart persistence and event-chain tamper detection.

## Seasonal research release and stock provenance
The immutable research release contains 12 CHIRPS v3 monthly rainfall periods (2024–25), three good-quality MODIS Terra 16-day composites (2023–24), and five historical district-year nutrient tables. Query `GET /v1/research/release`, `GET /v1/research/point?id=...`, `GET /v1/research/cluster?id=...` and `GET /v1/models/expanded-nutrient-v2`. Missing composites and pixels are not imputed. The public seasonal atlas consumes only published public evidence; its map is not the authenticated operational service.

Operator routes `POST /v1/ops/inventory/import`, `GET /v1/ops/inventory`, and `POST /v1/ops/inventory/plan` use immutable, dated stock snapshots. A plan request is `{"inventoryId":"..."}`; the snapshot must contain explicit product-kg stock, reserve, demand, directed capacities and INR cost per kg. A 24-hour freshness gate and latest-snapshot check run on submission, worker execution, and completion. These are deliberately conservative research defaults, not a government-mandated stock reporting cadence. The worker rejects a superseded or changed source; even accepted results are simulations and do not authorize dispatch.

The local workbench exposes climate series, five-year ML evaluation and inventory snapshot submission/listing/planning. No secrets are stored in the browser. The static public release remains separate from operational data.
