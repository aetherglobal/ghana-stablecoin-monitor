# Operations and data reference

[Back to the local setup guide](../README.md)

## Optional terminal entry instead of browser entry

Install Node.js 22 or newer. From the extracted repository folder, run the following in an interactive terminal on your computer.

```sh
npm run local
```

Paste the API key when prompted and press Enter. The terminal displays no characters. Press Enter to skip the prompt and allow the normal saved-key lookup. The launcher uses 127.0.0.1 on port 3000, skips the .env file and keeps the key in the server process for this session. It sends the key to Mansa over HTTPS when the dashboard requests market data. Never include the key in the command line.

Open http://127.0.0.1:3000 and check the Mansa card. **Current** confirms a validated observation. If unavailable, inspect only `sources.mansa.error` at http://127.0.0.1:3000/api/market. For a 401 or 403 check your key and plan with Mansa. Press Ctrl+C to stop, then restart to try another key. If port 3000 is busy, stop the other instance before launching.

## Desktop credential recovery

The system credential entries are named `Ghana Stablecoin Monitor - mansa` and `Ghana Stablecoin Monitor - monierate`. Local checkouts under one user share these entries. A locked store can prevent deletion. Unlock it and try **Disconnect and forget** again or remove the relevant entry through your OS credential manager. Restart the server and reload open tabs.

## Optional Mansa server configuration

1. Obtain a Mansa API key and confirm the data licence for your organisation and intended use: https://mansaapi.com/stablecoin-fx-api
2. Put the key into your deployment platform's **server-side secret store** or into your untracked local `.env`. Do not commit credentials or paste them into frontend JavaScript.
3. Configure `MANSA_ENABLED=true` and `MANSA_API_KEY=<your key>`, then restart or redeploy.
4. Return to the dashboard. The Mansa card will show **Current** only when the GHS USDT response is valid, its confidence is `ok` and its source timestamp is within the configured threshold. The provider's plan determines entitlement; this integration does not claim to provide a licensed data feed without a key.

### Mansa request protection

The local server refreshes Mansa on demand at most once per hour per running process. Continuous use normally needs 24 attempts per UTC day. All tabs share that cache. Restarts clear cached prices but preserve the hard limit of 30 attempts per UTC day, including failures and timeouts. Reservations happen before sending requests. At the limit, further calls wait until midnight UTC (Accra). Other feeds continue. If the counter cannot be accessed, the server skips Mansa and retries counter access after one minute.

The Mansa panel shows the latest reservation count and its UTC date. This is a dashboard counter, not an account balance. Requests from before this update, other apps and separate installations are outside this counter. The local server stores only empty reservation files in `.mansa-budget/`. Keep the directory writable and intact. Processes must share the same directory and a filesystem supporting exclusive file creation to share a limit. For Docker, mount a persistent named volume at `/app/.mansa-budget` across container replacements.

For Cloudflare Workers, bind a Durable Object namespace named `MANSA_BUDGET` to the exported `MansaBudget` class, with a new SQLite class migration on first deployment. A single named object coordinates the cache and persists reservations across isolates. Without this binding, the Worker skips Mansa and continues serving other sources. Each separate deployment has an independent limit.

## Optional Monierate platform quotes

As an alternative to website entry, use `npm run local:monierate` to enter Mansa first and Monierate second. Press Enter at either hidden prompt to skip it. Paste the raw key without a prefix. The launcher keeps keys in memory until exit. The regular `npm run local` command only prompts for Mansa. For `npm start` use an untracked .env with MONIERATE_ENABLED=true and MONIERATE_API_KEY set locally.

The server sends the [api_key header](https://docs.monierate.com/authentication) to the [platforms endpoint](https://docs.monierate.com/api-reference/rates/platforms) for ticker usdtghs, at most once a minute per process during normal polling. Monierate describes this endpoint as non-billable. Confirm current terms with your account. Market availability varies. HTTP 400 may mean the ticker is unavailable. For 401 or 403 check the key and account permissions. An empty or invalid response yields no price.

The panel above recorded history shows provider buy and sell fields as supplied. Confirm direction before using them. Each quote expires after five minutes based on last_updated. These quotes stay separate from the calculator, history, and composite pricing. The server keeps licensed responses in process memory and excludes them from the shared Worker cache. Only enable on private installations authorized by your licence.

## Deployment

### Self-hosted Node

```sh
npm test
npm run build
npm start
```

The Node service serves the same read-only UI and API. A private instance is appropriate for internal quotations. Bind the service to localhost behind an HTTPS reverse proxy with authentication, or use Basic authentication with environment variables `AUTH_USER` and `AUTH_PASSWORD` (HTTPS is required outside localhost). The service refuses non-loopback binding unless both credentials are set or `TRUST_REVERSE_PROXY=true` is explicitly configured by the operator behind an authenticated ingress.

### Docker

For this example, supply AUTH_USER and AUTH_PASSWORD in a private, untracked .env file before starting. Use server-side secrets for provider keys.

```sh
docker build -t ghana-stablecoin-monitor .
docker run --rm -p 127.0.0.1:3000:3000 --env-file .env -e HOST=0.0.0.0 -v monitor-budget:/app/.mansa-budget ghana-stablecoin-monitor
```

Use securely injected secrets in real environments; the command above is illustrative and should not store a real password in shell history. Put an HTTPS authenticated gateway in front of the container for team access.

### Cloudflare Worker / ChatGPT Site

```sh
npm test
npm run build
```

`dist/server/index.js` is a self-contained Fetch API ES module with embedded frontend assets and no runtime npm dependencies. A managed private deployment needs its own hosting identity (the GitHub source should not contain a private managed Site project ID). On a standard Cloudflare Workers account configure the entrypoint and a private authenticated ingress; inject the optional Mansa secrets in the Worker environment. The Worker can use Cache API for last-good public observations, with in-memory fallback. On ChatGPT Sites the existing owner-private access gate protects this application. Do not make the application public while licensed data is exposed without checking rights.

### GitHub Actions

The repository's CI checks credential persistence in an isolated Linux keyring and verifies source syntax, data adapters, cache/failure behavior, calculator logic, and the portable Worker build. Deploy from the tested source commit using your hosting provider's normal secure deploy pipeline. GitHub Pages alone cannot serve the API backend; do not deploy the static files there expecting automatic data feeds.

## API and architecture

- `GET /api/health`: readiness, schema version.
- `GET /api/market`: normalized provider records and source status; no raw upstream response or API key. The source's observed timestamp and retrieval/check times are distinct.
- `src/market.mjs`: public-source adapters, direction normalization, positive-number and timestamp validation, caching, freshness policy, and order-book fill calculation.
- `src/server.mjs`: Node HTTP server with optional desktop credential storage.
- `src/local-provider.mjs` handles local connection checks, replacement and disconnect.
- `src/credentials.mjs` interfaces with the desktop keyring.
- `src/quota.mjs` reserves Mansa attempts on disk.
- `src/worker.mjs`: Worker adapter.
- `public/`: responsive dashboard and calculator.
- `scripts/build.mjs`: makes a standalone Worker module.
- `test/`: deterministic tests using mocked public API responses, including stale data and the optional credentialed adapter.

Status values: `current`, `retrieved` (book without upstream observation timestamp), `timestamp-unverified`, `stale`, `unavailable`, `not-configured`. The exchange and order book are stale after five minutes; the optional hourly Mansa observation after two hours; BoG date after 96 hours (to accommodate weekends). Always use the displayed timestamp/reference date; stale status can also occur immediately after a failed refresh. No rate is invented when an upstream response is invalid. Requests coalesce per source per process; only the fixed documented provider endpoints are accessed.

## Sources and methodology

- [Quidax ticker documentation](https://docs.quidax.io/reference/fetch-a-market-ticker)
- [Quidax aggregated depth documentation](https://docs.quidax.io/reference/fetch-depth-data-for-a-market)
- [Bank of Ghana interbank rates](https://www.bog.gov.gh/treasury-and-the-markets/daily-interbank-fx-rates/)
- [Mansa methodology and attribution](https://www.mansamarkets.com/stablecoins/methodology) · [API documentation](https://mansaapi.com/stablecoin-fx-api)
- [StableRate historical venue snapshot](https://stablerate.co/USDT-GHS)

Customer buy rate = exchange ask; customer sell rate = exchange bid. Midpoint = (bid + ask)/2. Mansa's volume-weighted published midpoint is preserved rather than recomputed. Premium = (USDT midpoint / official USD/GHS mid − 1) × 100. Bid/ask spread = ask − bid. The depth calculator sorts displayed levels and computes the weighted average price for the available quantity. It reports partial fills when the requested amount exceeds returned depth. These are indicative market measurements, not financial advice or a settlement guarantee.

### Provider contracts

- [Ticker](https://openapi.quidax.io/exchange-open-api/api/v1/markets/tickers/usdtghs) returns a market-keyed object at `data.usdtghs`. The adapter also accepts the earlier explicit market format. It reads `at` from that record. Quidax buy orders are bids and sell orders are asks.
- The [order items endpoint](https://openapi.quidax.io/exchange-open-api/api/v1/markets/usdtghs/order_book?ask_limit=20&bids_limit=20) returned HTTP 200 with 20 historical filled orders per side, all with zero remaining volume. The service now uses [aggregated market depth](https://openapi.quidax.io/exchange-open-api/api/v1/markets/usdtghs/depth?limit=20). Each pair contains price in GHS and volume in USDT. The source clock is `data.timestamp`. A missing timestamp allows a retrieval-only estimate, while an invalid supplied timestamp prevents a fill. No order history is used to infer liquidity.
- BoG supplies a publication date, evaluated from midnight UTC. The adapter selects the newest valid USDGHS row, rejects future dates and requires the midpoint to fall within the published range. It does not infer an intraday publication time.
- The API provides `expiresAt` for usable observations. The UI ages them even with polling disabled. A failed refresh marks retained values stale. Licensed Mansa data stays out of the shared Worker cache. Neither cache is a historical archive.
## Private Aether deployment

1. Deploy the tested commit as a Node service or use the included Dockerfile. Set the internal port with `PORT`. Use an authenticated HTTPS ingress and restrict the origin to that ingress. Only set `TRUST_REVERSE_PROXY=true` behind such an ingress. Otherwise set both Basic credentials through the runtime secret store. The Worker requires an external access gate. Confirm unauthenticated clients cannot read either the UI or API before enabling licensed data.
2. For direct HTTPS egress use `npm start`. On networks that require an approved outbound proxy, inject `HTTPS_PROXY` and `NO_PROXY=localhost,127.0.0.1,::1` at process startup and use `npm run start:proxy` (tested on Node 22.24). For the container set `NODE_USE_ENV_PROXY=1` in the runtime environment. Use a trusted CA bundle via `NODE_EXTRA_CA_CERTS` only if supplied by the network operator. Do not log credentials. Ingress trust and outbound proxy configuration are independent. Workers use the host's fetch networking.
3. Check `/api/health` and then run `npm run verify:live` beside the running loopback service with matching PORT. For an authenticated deployment, pipe the JSON from an authorized GET of `/api/market` to `node scripts/verify-live.mjs --stdin`. Keep authentication in the approved client or secret store. The check prints source times, compares both best levels and rejects missing, stale or inconsistent quotes. A moving market can change between requests. Repeat after the 60-second cache expires if levels differ.
4. Verify the dashboard in a browser, including a manual quote, export and refresh. Verify Mansa remains disabled until licensed. Record the deployed commit, UTC check time and source times. On regression restore the previous private release and recheck ingress and health. Export recorded entries before changing the browser origin.

### Network troubleshooting

- If curl succeeds and Node reports a connection failure, compare the approved proxy and CA settings in the actual service process. A connection refusal occurs before an HTTP response.
- For HTTP 403 check provider entitlements and hosting restrictions with the provider. Proxy support does not grant permission to restricted hosts. For HTTP 429 respect provider limits. Do not bypass blocks, disable certificate validation or rotate identities.
- For HTTP 200 with unavailable data compare the documented schema, market key, source time and positive remaining depth. Check the service clock against UTC. For BoG inspect the published table and allow for holidays. Errors are cached for the source polling interval. A healthy process alone does not establish current data.
