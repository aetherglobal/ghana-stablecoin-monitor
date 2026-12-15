# Ghana Stablecoin Monitor

A read-only market intelligence dashboard for USDT/GHS. Built for treasury, research, and Ghana–China cross-border payment analysis, not order execution.

## Update an existing localhost installation

Stop the old server with **Ctrl+C**. Open a terminal in the repository folder and run these commands on the computer that hosts the dashboard. Use a current Node.js 22 or 24 LTS release with npm.

```sh
git switch main
git pull --ff-only origin main
npm ci
npm start
```

Keep the terminal open. Open [the local dashboard](http://127.0.0.1:3000) directly, or use the address and port printed by the server. **Reload existing tabs** with Ctrl+Shift+R (Windows/Linux) or Command+Shift+R (macOS). Do this before submitting a key after any update or restart. On later launches, run only `npm start`.

Continue using the same browser address for recorded quotes. Browsers keep separate workspaces for `localhost`, `127.0.0.1` and different ports. Export your workspace before switching addresses. Stored API keys belong to the OS user.

## First installation over SSH

Install Git, Node.js and npm. Register your public SSH key with the GitHub account that has access to this private repository. Test SSH with `ssh -T git@github.com`. GitHub's successful greeting mentions that shell access is unavailable.

```sh
git clone git@github.com:aetherglobal/ghana-stablecoin-monitor.git
cd ghana-stablecoin-monitor
npm ci
npm start
```

No .env file is needed for dashboard entry. The desktop keyring package is installed by `npm ci`. Open the local dashboard and follow the connection steps below.

## Connect Mansa and Monierate from the localhost dashboard

1. Start the dashboard with `npm start`. If a saved connection is already current, no new key is needed.
2. Choose **Connect Monierate** in **Monierate USDT/GHS** above recorded market intelligence, or **Connect Mansa** in **Multi-venue composite**.
3. Paste the raw key in the masked field, leave **Remember on this computer** checked and choose **Check and connect**. The dashboard clears the field immediately. Each provider connects independently.
4. Choose **Replace Monierate key** or **Replace Mansa key** to change a connection. A failed check leaves the previous connection intact. **Disconnect and forget** removes the saved key and disconnects the selected provider. Reload other tabs to clear previously displayed data.

Monierate verification requests USDT/GHS platform quotes. A valid key without usable platform data cannot establish a connection. The check does not request paid mid-market quotes or use the Mansa budget. Mansa verification uses one normal budgeted request. Each successful check seeds the corresponding cache. Check freshness before using a quote.

Use this only on a trusted, single-user computer. All tabs and browsers using the same local server share its connections until you disconnect or stop the server with Ctrl+C. Closing a tab leaves them active. Saved observations and the daily Mansa attempt counter remain after disconnect. The app does not write website keys into project files, exports or browser storage. Decline browser password-saving prompts and avoid sharing network traces.

The server receives keys via same-origin JSON POST to `/api/local/monierate` or `/api/local/mansa` over loopback. It sends each key only to its provider via HTTPS. A startup key disables website controls for that provider only. Both routes are disabled in trusted proxy mode, on non-loopback bindings and on Worker deployments. Never expose the local server via a tunnel or proxy.

### Remember keys across restarts

A successful check stores the key under your OS account using macOS Keychain, Windows Credential Manager or Linux Secret Service (for example an unlocked GNOME Keyring). The service names are `Ghana Stablecoin Monitor - mansa` and `Ghana Stablecoin Monitor - monierate`. They are shared by local checkouts under the same user. Session-only keys from earlier versions need to be entered once after upgrading. No existing .env or terminal keys are automatically copied. Remove startup overrides to use saved keys.

Run `npm start` as the same OS user. The server restores both keys automatically. Restoring credentials alone makes no provider calls. Opening the dashboard triggers normal budgeted requests. If a provider rejects a saved key, replace it or disconnect and forget it. Removing a local copy does not revoke the provider key.

Clear **Remember on this computer** for a session-only connection. This also removes the previous saved key after successful replacement. A locked or unavailable keyring leaves session-only access available and cannot delete an inaccessible saved entry. Run `npm ci`, unlock your OS keyring and restart. If necessary remove the named entry using your system credential manager. No plaintext fallback is used. The feature is for a trusted desktop, not a shared account, remote server or Docker container.

## Troubleshoot local connections

| Symptom | What to do |
|---|---|
| “Connection unchanged. Check the local server.” | This older message hides several local errors. Follow the update steps above, stop any old server and hard-reload the page. The updated dashboard explains rejected requests. |
| Local origin check failed | Open the Node URL directly in a current browser. Avoid previews, frames, tunnels and proxy URLs. Reload to obtain a fresh local request token. |
| Key entry unavailable or a Connect button is missing | Run `npm start` on loopback. A nonempty `MANSA_API_KEY` or `MONIERATE_API_KEY` in your shell or .env takes precedence even if its enabled flag is false. Remove the override for that provider, restart and reload. Docker, Workers and trusted proxy mode use server-side secrets. |
| Secure storage unavailable | Run `npm ci`, unlock your OS credential store and restart. On Linux, check that Secret Service is running in your desktop session. Session-only mode works without a keyring. |
| Provider rejected access | Confirm the raw key, provider and plan. A provider 401 or 403 is different from a local origin rejection. Avoid repeated Mansa checks because each new verification consumes an attempt. |
| No valid USDT/GHS quotes | Check Monierate coverage and timestamps. The dashboard requires usable platform quotes before saving the key. |
| Port in use or page unreachable | Check [local health](http://127.0.0.1:3000/api/health). Stop any previous monitor using that port before restarting. Health checks do not call any market provider. |

For support, report only the provider name, browser, operating system, HTTP status and displayed error. Never send API keys, request bodies, browser network exports or credential-store contents.

## What is live?

| Feed | Data | Frequency | Credentials |
|---|---|---|---|
| Quidax public ticker | USDT/GHS venue bid, ask, midpoint, last trade, timestamp | Dashboard checks every minute while open; backend caches for 60 seconds | None |
| Quidax public order book | Up to 20 returned asks and bids, displayed depth, partial/full-fill VWAP estimate | Every minute while open | None |
| Bank of Ghana | Published daily official USD/GHS mid rate and reference date | Server caches 15 minutes; rate itself changes on publication days | None |
| Mansa Markets | Hourly P2P composite, premium, sample size and advertised liquidity | Hourly with a 30-attempt UTC daily cap | Optional licensed API key |
| Monierate | USDT/GHS platform buy and sell quotes | Every minute while open | Optional API key |

Quidax is one venue, not a composite Ghana market rate. The app never silently substitutes a USD/GHS conversion for a local stablecoin quote. A stale or unavailable feed has a visible status, and an invalid official reference prevents calculation of a current exchange premium. Order-book estimates omit unreported trading, funding and settlement charges; they are not firm executable quotes. No trading or wallet access is implemented.

The **recorded market intelligence** area contains explicitly labelled initial December 2026 snapshots and lets you manually add quotes and benchmarks, import historical CSV records, and export JSON/CSV. Your manual entries remain in browser storage. The live exchange data is not silently mixed with recorded composite observations. Once Mansa is configured, use “Record latest composite observation” to add a sourced index point.

## Mansa premium comparisons

The Multi-venue composite panel compares the Mansa USDT/GHS midpoint with both the reference supplied by Mansa and the Bank of Ghana daily USD/GHS mid rate. Each premium equals (Mansa midpoint ÷ reference − 1) × 100. A positive value indicates USDT trading above the reference.

If Mansa is unavailable or stale, both premiums are hidden. A missing or stale Bank of Ghana rate hides only its own comparison. Quidax availability does not affect Mansa. Recorded composite history continues to use the Mansa-supplied reference.

## Optional terminal entry instead of browser entry

Install Node.js 22 or newer. From the extracted repository folder, run the following in an interactive terminal on your computer.

```sh
npm run local
```

Paste the API key when prompted and press Enter. The terminal displays no characters. Press Enter to skip the prompt and allow the normal saved-key lookup. The launcher uses 127.0.0.1 on port 3000, skips the .env file and keeps the key in the server process for this session. It sends the key to Mansa over HTTPS when the dashboard requests market data. Never include the key in the command line.

Open http://127.0.0.1:3000 and check the Mansa card. **Current** confirms a validated observation. If unavailable, inspect only `sources.mansa.error` at http://127.0.0.1:3000/api/market. For a 401 or 403 check your key and plan with Mansa. Press Ctrl+C to stop, then restart to try another key. If port 3000 is busy, stop the other instance before launching.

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

## Known limitations and production next steps

- The public APIs may block a hosting region, timeout, change schema or return an empty market. The service reports that rather than pretending to be live. Bank of Ghana's public HTML adapter must be updated if the table changes structure.
- The API key for pooled P2P data is not included. Verify commercial usage rights and applicable Ghanaian regulatory obligations, particularly the Virtual Asset Service Providers Act.
- Automatic refresh runs while a dashboard tab is open. This release does not collect rates around the clock, store shared team records, or alert when the tab is closed. Add an authenticated scheduler and persistent timestamped database with provider-specific series and retention in a follow-up.
- Manual edits are local to the browser; export backups. Production treasury use requires institutional executable OTC quotations, reconciliation, provider diligence, audit logs, and an independently reviewed security model.

## Historical verification — 15 December 2026

The application and Worker build passed all eight deterministic adapter tests. The managed private Site was successfully published, and its real production `/api/market` returned the expected version-2 response. However, Quidax's public ticker and order book and Bank of Ghana requests returned HTTP 403 from that hosting environment. The app reported all three sources unavailable; it did not manufacture a price. No Mansa credential was supplied, so the composite feed correctly reported not configured.

This does not establish that the providers are universally unavailable. Before calling a self-hosted installation live, run it on the intended deployment network, request `/api/market` and verify the source statuses and actual timestamps. If that network also denies the public endpoints, obtain approved provider access or an alternative licensed source. Never disable TLS verification or bypass upstream access controls.

## Deployment runbook and historical checks

### Verified in a cloud workspace on 15 December 2026

The Node 22.24 service and the locally executed Worker bundle both returned the following observations over verified HTTPS. This is a dated verification record. The managed production Site was not redeployed or verified in this run.

| Source | Observation in UTC | Result |
|---|---|---|
| Quidax USDT/GHS ticker | 20:11:40 | Bid 12.36, ask 12.55, midpoint 12.455 GHS |
| Quidax aggregated depth | 20:11:41 | Best bid 12.36 and best ask 12.55 GHS |
| Bank of Ghana USD/GHS | 15 December reference date | Mid 11.9000 GHS |
| Mansa | None | Disabled pending licensed access |

The indicated midpoint premium was +4.66%. The browser displayed both sides and the reference, calculated a partial fill for 10,000 USDT and a full fill for 1 USDT, then withheld the premium and disabled live pricing after a simulated five-minute expiry with polling paused. A separate browser test saved a manual quote, reloaded the page and verified the JSON export contained the new quote with unchanged composite history.

### Provider contracts

- [Ticker](https://openapi.quidax.io/exchange-open-api/api/v1/markets/tickers/usdtghs) returns a market-keyed object at `data.usdtghs`. The adapter also accepts the earlier explicit market format. It reads `at` from that record. Quidax buy orders are bids and sell orders are asks.
- The [order items endpoint](https://openapi.quidax.io/exchange-open-api/api/v1/markets/usdtghs/order_book?ask_limit=20&bids_limit=20) returned HTTP 200 with 20 historical filled orders per side, all with zero remaining volume. The service now uses [aggregated market depth](https://openapi.quidax.io/exchange-open-api/api/v1/markets/usdtghs/depth?limit=20). Each pair contains price in GHS and volume in USDT. The source clock is `data.timestamp`. A missing timestamp allows a retrieval-only estimate, while an invalid supplied timestamp prevents a fill. No order history is used to infer liquidity.
- BoG supplies a publication date, evaluated from midnight UTC. The adapter selects the newest valid USDGHS row, rejects future dates and requires the midpoint to fall within the published range. It does not infer an intraday publication time.
- The API provides `expiresAt` for usable observations. The UI ages them even with polling disabled. A failed refresh marks retained values stale. Licensed Mansa data stays out of the shared Worker cache. Neither cache is a historical archive.

### Release checks

Run from the source root with a current Node 22 LTS patch or Node 24 LTS. Run `npm ci` for desktop keyring support.

```sh
npm test
for file in public/*.js src/*.mjs scripts/*.mjs test/*.mjs; do node --check "$file" || exit 1; done
npm run build
node --check dist/server/index.js
node scripts/check-worker.mjs
```

The Worker smoke test deliberately simulates HTTP 403 without calling providers. It checks assets, health, method restrictions, the API schema and the absence of fabricated quotes. Live verification runs separately so a provider outage cannot be mistaken for a code regression.

### Private Aether deployment

1. Deploy the tested commit as a Node service or use the included Dockerfile. Set the internal port with `PORT`. Use an authenticated HTTPS ingress and restrict the origin to that ingress. Only set `TRUST_REVERSE_PROXY=true` behind such an ingress. Otherwise set both Basic credentials through the runtime secret store. The Worker requires an external access gate. Confirm unauthenticated clients cannot read either the UI or API before enabling licensed data.
2. For direct HTTPS egress use `npm start`. On networks that require an approved outbound proxy, inject `HTTPS_PROXY` and `NO_PROXY=localhost,127.0.0.1,::1` at process startup and use `npm run start:proxy` (tested on Node 22.24). For the container set `NODE_USE_ENV_PROXY=1` in the runtime environment. Use a trusted CA bundle via `NODE_EXTRA_CA_CERTS` only if supplied by the network operator. Do not log credentials. Ingress trust and outbound proxy configuration are independent. Workers use the host's fetch networking.
3. Check `/api/health` and then run `npm run verify:live` beside the running loopback service with matching PORT. For an authenticated deployment, pipe the JSON from an authorized GET of `/api/market` to `node scripts/verify-live.mjs --stdin`. Keep authentication in the approved client or secret store. The check prints source times, compares both best levels and rejects missing, stale or inconsistent quotes. A moving market can change between requests. Repeat after the 60-second cache expires if levels differ.
4. Verify the dashboard in a browser, including a manual quote, export and refresh. Verify Mansa remains disabled until licensed. Record the deployed commit, UTC check time and source times. On regression restore the previous private release and recheck ingress and health. Export recorded entries before changing the browser origin.

### Troubleshooting

- If curl succeeds and Node reports a connection failure, compare the approved proxy and CA settings in the actual service process. This workspace required Node environment proxy support. A connection refusal occurs before an HTTP response.
- For HTTP 403 check provider entitlements and hosting restrictions with the provider. Proxy support does not grant permission to restricted hosts. For HTTP 429 respect provider limits. Do not bypass blocks, disable certificate validation or rotate identities.
- For HTTP 200 with unavailable data compare the documented schema, market key, source time and positive remaining depth. Check the service clock against UTC. For BoG inspect the published table and allow for holidays. Errors are cached for the source polling interval. A healthy process alone does not establish current data.

### Proposed follow-up

Before broader use, verify that your Monierate licence covers venue identities, USDT/GHS bid and ask conventions, source timestamps, redistribution, rate limits and historical retention. Verify live USDT/GHS coverage before relying on the feed. For durable history use a scheduled authenticated collector and PostgreSQL with a unique key on provider, venue, instrument, observation type and source time. Store retrieval time, quality, units and provenance separately. Keep manual entries in a distinct access-controlled table. Agree retention with licensors and test backup restoration before rollout. Durable history is not included.
