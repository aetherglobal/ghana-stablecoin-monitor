# Ghana Stablecoin Monitor

A read-only market intelligence dashboard for USDT/GHS. Built for treasury, research, and Ghana–China cross-border payment analysis, not order execution.

## What is live?

| Feed | Data | Frequency | Credentials |
|---|---|---|---|
| Quidax public ticker | USDT/GHS venue bid, ask, midpoint, last trade, timestamp | Dashboard checks every minute while open; backend caches for 60 seconds | None |
| Quidax public order book | Up to 20 returned asks and bids, displayed depth, partial/full-fill VWAP estimate | Every minute while open | None |
| Bank of Ghana | Published daily official USD/GHS mid rate and reference date | Server caches 15 minutes; rate itself changes on publication days | None |
| Mansa Markets | Hourly P2P composite, premium, sample size and advertised liquidity | Server caches 30 minutes | Optional licensed API key |

Quidax is one venue, not a composite Ghana market rate. The app never silently substitutes a USD/GHS conversion for a local stablecoin quote. A stale or unavailable feed has a visible status, and an invalid official reference prevents calculation of a current exchange premium. Order-book estimates omit unreported trading, funding and settlement charges; they are not firm executable quotes. No trading or wallet access is implemented.

The **recorded market intelligence** area contains explicitly labelled initial December 2026 snapshots and lets you manually add quotes and benchmarks, import historical CSV records, and export JSON/CSV. Your manual entries remain in browser storage. The live exchange data is not silently mixed with recorded composite observations. Once Mansa is configured, use “Record latest composite observation” to add a sourced index point.

## Quick start (Node.js 22+)

No dependencies or API credentials are needed for the public data sources.

```sh
git clone https://github.com/aetherglobal/ghana-stablecoin-monitor.git
cd ghana-stablecoin-monitor
cp .env.example .env
npm test
npm start
```

Visit **http://127.0.0.1:3000**. The service binds to loopback by default. The dashboard should request `GET /api/market`; `GET /api/health` checks application availability without contacting third parties. Check provider statuses, timestamps and errors in the JSON response. HTTP reachability and geographic restrictions vary by deployment.

## Optional Mansa live composite

1. Obtain a Mansa API key and confirm the data licence for your organisation and intended use: https://mansaapi.com/stablecoin-fx-api
2. Put the key into your deployment platform's **server-side secret store** or into your untracked local `.env`. Do not commit credentials or paste them into frontend JavaScript.
3. Configure `MANSA_ENABLED=true` and `MANSA_API_KEY=<your key>`, then restart or redeploy.
4. Return to the dashboard. The Mansa card will show **Current** only when the GHS USDT response is valid, its confidence is `ok` and its source timestamp is within the configured threshold. The provider's plan determines entitlement; this integration does not claim to provide a licensed data feed without a key.

Monierate is a potential additional venue-level feed; this release does not invent its response schema or pretend to connect it. Confirm licensed API access before adding the adapter. 

## Deployment

### Self-hosted Node

```sh
npm test
npm run build
npm start
```

The Node service serves the same read-only UI and API. A private instance is appropriate for internal quotations. Bind the service to localhost behind an HTTPS reverse proxy with authentication, or use Basic authentication with environment variables `AUTH_USER` and `AUTH_PASSWORD` (HTTPS is required outside localhost). The service refuses non-loopback binding unless both credentials are set or `TRUST_REVERSE_PROXY=true` is explicitly configured by the operator behind an authenticated ingress.

### Docker

```sh
docker build -t ghana-stablecoin-monitor .
docker run --rm -p 127.0.0.1:3000:3000 --env-file .env -e HOST=0.0.0.0 -e AUTH_USER=monitor -e AUTH_PASSWORD='REPLACE_WITH_STRONG_SECRET' ghana-stablecoin-monitor
```

Use securely injected secrets in real environments; the command above is illustrative and should not store a real password in shell history. Put an HTTPS authenticated gateway in front of the container for team access.

### Cloudflare Worker / ChatGPT Site

```sh
npm test
npm run build
```

`dist/server/index.js` is a self-contained Fetch API ES module with embedded frontend assets and no runtime npm dependencies. A managed private deployment needs its own hosting identity (the GitHub source should not contain a private managed Site project ID). On a standard Cloudflare Workers account configure the entrypoint and a private authenticated ingress; inject the optional Mansa secrets in the Worker environment. The Worker can use Cache API for last-good public observations, with in-memory fallback. On ChatGPT Sites the existing owner-private access gate protects this application. Do not make the application public while licensed data is exposed without checking rights.

### GitHub Actions

The repository's CI verifies source syntax, data adapters, cache/failure behavior, calculator logic, and the portable Worker build. Deploy from the tested source commit using your hosting provider's normal secure deploy pipeline. GitHub Pages alone cannot serve the API backend; do not deploy the static files there expecting automatic data feeds.

## API and architecture

- `GET /api/health`: readiness, schema version.
- `GET /api/market`: normalized provider records and source status; no raw upstream response or API key. The source's observed timestamp and retrieval/check times are distinct.
- `src/market.mjs`: public-source adapters, direction normalization, positive-number and timestamp validation, caching, freshness policy, and order-book fill calculation.
- `src/server.mjs`: zero-dependency Node HTTP server.
- `src/worker.mjs`: Worker adapter.
- `public/`: responsive dashboard and calculator.
- `scripts/build.mjs`: makes a standalone Worker module.
- `test/`: deterministic tests using mocked public API responses, including stale data and the optional credentialed adapter.

Status values: `current`, `retrieved` (book without upstream observation timestamp), `timestamp-unverified`, `stale`, `unavailable`, `not-configured`. The exchange and order book are stale after five minutes; the optional hourly Mansa observation after two hours; BoG date after 96 hours (to accommodate weekends). Always use the displayed timestamp/reference date; stale status can also occur immediately after a failed refresh. No rate is invented when an upstream response is invalid. Requests coalesce per source per process; only the fixed documented provider endpoints are accessed.

## Sources and methodology

- [Quidax ticker documentation](https://docs.quidax.io/reference/fetch-a-market-ticker)
- [Quidax order-book documentation](https://docs.quidax.io/reference/fetch-order-book-items-for-a-market)
- [Bank of Ghana interbank rates](https://www.bog.gov.gh/treasury-and-the-markets/daily-interbank-fx-rates/)
- [Mansa methodology and attribution](https://www.mansamarkets.com/stablecoins/methodology) · [API documentation](https://mansaapi.com/stablecoin-fx-api)
- [StableRate historical venue snapshot](https://stablerate.co/USDT-GHS)

Customer buy rate = exchange ask; customer sell rate = exchange bid. Midpoint = (bid + ask)/2. Mansa's volume-weighted published midpoint is preserved rather than recomputed. Premium = (USDT midpoint / official USD/GHS mid − 1) × 100. Bid/ask spread = ask − bid. The depth calculator sorts displayed levels and computes the weighted average price for the available quantity. It reports partial fills when the requested amount exceeds returned depth. These are indicative market measurements, not financial advice or a settlement guarantee.

## Known limitations and production next steps

- The public APIs may block a hosting region, timeout, change schema or return an empty market. The service reports that rather than pretending to be live. Bank of Ghana's public HTML adapter must be updated if the table changes structure.
- The API key for pooled P2P data is not included. Verify commercial usage rights and applicable Ghanaian regulatory obligations, particularly the Virtual Asset Service Providers Act.
- Automatic refresh runs while a dashboard tab is open. This release does not collect rates around the clock, store shared team records, or alert when the tab is closed. Add an authenticated scheduler and persistent timestamped database with provider-specific series and retention in a follow-up.
- Manual edits are local to the browser; export backups. Production treasury use requires institutional executable OTC quotations, reconciliation, provider diligence, audit logs, and an independently reviewed security model.

## Deployment verification — 15 December 2026

The application and Worker build passed all eight deterministic adapter tests. The managed private Site was successfully published, and its real production `/api/market` returned the expected version-2 response. However, Quidax's public ticker and order book and Bank of Ghana requests returned HTTP 403 from that hosting environment. The app reported all three sources unavailable; it did not manufacture a price. No Mansa credential was supplied, so the composite feed correctly reported not configured.

This does not establish that the providers are universally unavailable. Before calling a self-hosted installation live, run it on the intended deployment network, request `/api/market` and verify the source statuses and actual timestamps. If that network also denies the public endpoints, obtain approved provider access or an alternative licensed source. Never disable TLS verification or bypass upstream access controls.
