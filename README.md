# Ghana Stablecoin Monitor

Compare the price of USDT in Ghanaian cedis with the Bank of Ghana’s official USD/GHS rate. The dashboard shows how much more or less you would pay for USDT, how much is available at each price on Quidax, and how fees affect a transaction. It cannot place trades or access wallets.

**No API keys are needed to start.** Quidax and the Bank of Ghana provide the public data. Connect Mansa for a multi-venue benchmark or Monierate for platform quotes.

[First install](#first-install) · [Connect providers](#connect-providers) · [Use the dashboard](#use-the-dashboard) · [Update](#update) · [Troubleshooting](#troubleshooting) · [Development](#development)

![Overview with the USDT premium, bid and ask, order-book depth and a simulated sale](docs/overview.png)

*Example screenshot. Check the timestamps in your running dashboard before using a price.*

## First install

You need Git, a current patch of [Node.js 22 or 24 LTS](https://nodejs.org/) with npm, and a GitHub account with access to this private repository. Run the commands on the computer where you want to use the monitor.

### 1. Check your tools and SSH access

```sh
git --version
node --version
npm --version
ssh -T git@github.com
```

Look for **Hi USERNAME! You've successfully authenticated** with the expected account. GitHub returns exit code 1 even on success because it does not provide shell access. If you see `Permission denied (publickey)`, follow the [SSH troubleshooting steps](#ssh-access).

### 2. Clone and start

```sh
git clone git@github.com:aetherglobal/ghana-stablecoin-monitor.git
cd ghana-stablecoin-monitor
npm ci
npm start
```

Keep the terminal open. The local server serves the dashboard directly. You can skip the build step and leave `.env` unset.

### 3. Verify your first run

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) or the address printed by the server. Bookmark that exact address. Look for the Quidax timestamp beside **USDT / GHS** and a dated **Bank of Ghana** rate. A dash means the value cannot currently be calculated. See [Troubleshooting](#troubleshooting) if a public feed stays unavailable.

**Next time**, run `npm start` from the repository folder and reload the tab. Stop the server with **Ctrl+C** in its terminal. Closing a browser tab leaves the server running.

## Connect providers

On a trusted, single-user computer, scroll below **Market depth** on **Overview**. Each provider connects independently.

1. Choose **Connect Mansa** or **Connect Monierate**. Paste only the raw key into the masked field.
2. Leave **Remember on this computer** checked to restore the key after a restart. Clear it for a session that ends when the server stops.
3. Choose **Check and connect**. Confirm the provider shows current data and check the storage message. Use **Replace** to rotate a key. A failed check preserves the previous connection.
4. To remove a saved key, choose **Disconnect and forget** and reload other tabs. Revoke the key separately with the provider if necessary.

| Provider | What the check does |
| --- | --- |
| [Mansa Markets](https://mansaapi.com/stablecoin-fx-api) | Uses one budgeted request to validate the licensed GHS composite. The panel compares its midpoint with both Mansa’s reference and the Bank of Ghana rate. |
| [Monierate](https://docs.monierate.com/api-reference/rates/platforms) | Requires usable USDT/GHS platform quotes. The monitor uses the platforms endpoint and preserves its buy and sell labels. It does not request a paid USD/GHS midpoint. Check your plan for current terms. |

**Mansa usage** is capped at 30 attempts per UTC day per shared budget folder, including failed calls and key checks. Normal polling uses an hourly cache shared across tabs. Restarting clears the cache. Keep `.mansa-budget/` intact so the counter survives restarts. Other apps and separate installations can consume additional account quota.

**Key storage** uses macOS Keychain, Windows Credential Manager or Linux Secret Service under your OS account. All browsers using this server share the connections. The app keeps website keys out of browser storage, exports and project files. Decline browser password-saving prompts. A successful session-only replacement removes the previous saved key. Avoid exposing this local server through a tunnel.

## Use the dashboard

| To do this | Where to go |
| --- | --- |
| Compare prices | **Overview** shows the Quidax bid when you sell USDT, the ask when you buy, and their midpoint. Auto-refresh checks once per minute while the tab is visible. |
| Estimate liquidity | In **Market depth**, switch between the cumulative chart and **Order book**. Enter your side and amount in **Fill simulator**. A partial fill prices only the visible quantity. Fees are excluded. |
| Include fees | **Use live ticker in calculator** carries your side and amount into **Pricing calculator** at the ticker price. Enter your fees. To model the simulated average fill, enter that average and the filled amount manually. |
| Compare saved quotes | Choose **Add quote**, then filter **Market quotes**. **Export quotes** downloads recorded venue quotes as CSV. |
| Track the composite | Choose **Record latest composite observation** on a current Mansa reading or **Record benchmark** in **Rate history**. Importing history CSV adds observations with new timestamps. |
| Back up or move records | In **Data sources**, choose **Export workspace JSON**. **Import workspace JSON** replaces the current workspace after confirmation. |

**Reading the premium.** The calculation is `(USDT midpoint ÷ USD/GHS reference − 1) × 100`. A midpoint of 12.60 against 12.00 means a **+5.00%** premium. The headline uses Quidax alone. Mansa’s comparisons use its published midpoint. A stale input removes the affected premium. **Retrieved** means Quidax supplied depth without an observation timestamp.

**Recorded data** includes historical examples and your own entries. Live refreshes never overwrite them. Records belong to one browser profile and origin. Export before clearing site data or switching between `localhost`, `127.0.0.1`, ports or computers.

## Update

Stop the server with **Ctrl+C**. From your existing checkout, run `git status` and preserve any local edits before pulling.

```sh
git switch main
git pull --ff-only origin main
npm ci
npm start
```

Hard-reload the dashboard with **Ctrl+Shift+R** on Windows or Linux, or **Command+Shift+R** on macOS. Reload after a restart before entering a key so the tab has a fresh local request token.

## Troubleshooting

### SSH access

For `Permission denied (publickey)`, run `ssh-add -l` to list loaded keys. If your existing key is named `id_ed25519`, load it with `ssh-add ~/.ssh/id_ed25519`. [Set up an SSH agent and key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/generating-a-new-ssh-key-and-adding-it-to-the-ssh-agent) if needed. Add only the **public** `.pub` file to [GitHub SSH settings](https://github.com/settings/keys). Authorize it for the organization’s SSO if required.

Run `ssh -T git@github.com` again. If the greeting is correct but the repository is inaccessible, verify repository membership and check `git remote -v` in your checkout. The expected origin is `git@github.com:aetherglobal/ghana-stablecoin-monitor.git`.

### Server and data checks

1. Open [local health](http://127.0.0.1:3000/api/health). This checks the server without calling providers. Use your configured port if different.
2. Open [market status](http://127.0.0.1:3000/api/market) and inspect the affected provider’s `status` and `error` under `sources`. This can trigger normal budgeted requests.
3. With the server running, use `npm run verify:live` in a second terminal to check public feed timestamps and compare the ticker with the order book. If prices moved between requests, retry after the one-minute cache expires.

| Symptom | What to check |
| --- | --- |
| Page unreachable or `EADDRINUSE` | Check the address in the terminal. Stop the previous server using that port, then restart. |
| “Connection unchanged. Check the local server.” | [Update](#update), stop older instances and hard-reload. Open the printed Node address directly, outside previews or frames. |
| Local origin rejected or sign-in expired | Reload the original tab directly from the server. Sign in again if prompted. |
| Connect button missing | A nonempty `MANSA_API_KEY` or `MONIERATE_API_KEY` in the shell or `.env` takes precedence. Remove the relevant override and restart. Website entry requires loopback Node without trusted proxy mode. |
| Secure storage unavailable | Run `npm ci`, unlock the OS keyring and restart as the same user. On Linux check for a running Secret Service. Session-only entry remains available. |
| Provider 401 or 403 | Check the provider, raw key and account permissions. Avoid repeated Mansa checks. For 429, wait for the rate limit to reset. |
| Monierate has no valid quotes | Check USDT/GHS coverage and timestamps. A valid account may have no usable platform quotes. |
| Stale or unavailable public data | Check your system clock, internet access and the BoG publication date. If your network requires an outbound proxy, see the [network setup](docs/operations.md#private-aether-deployment). |

For support, share the provider, operating system, browser, HTTP status and displayed error. Keep keys, request bodies, network exports and credential-store contents private.

## Development

Run these checks from the repository root after `npm ci`.

```sh
npm test
npm run build
node scripts/check-worker.mjs
```

Tests use controlled responses. The Worker smoke test deliberately simulates HTTP 403 errors to verify failure handling. Run the live check separately against a running server.

- [Operations guide](docs/operations.md) covers terminal key entry, server secrets, Docker, private Worker deployment and release checks.
- [API and architecture](docs/operations.md#api-and-architecture) describes the code layout, cache policy and freshness thresholds.
- [Sources and methodology](docs/operations.md#sources-and-methodology) documents the providers and calculations.
- The dashboard bundles [Inter](https://rsms.me/inter/) locally under the [SIL Open Font License](public/OFL.txt).
