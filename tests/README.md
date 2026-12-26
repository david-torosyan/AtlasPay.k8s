# AtlasPay k6 tests

## Quick start

### 1. Open PowerShell in VS Code

Start in the AtlasPay folder. Run these commands once per terminal.

```powershell
cd AtlasPay.k8s/tests
k6 version
```

If PowerShell cannot find k6, install Grafana k6 or add the folder containing `k6.exe` to your PATH. This suite was tested with k6 2.4.0.

### 2. Check that Web is running

This sends one request to Web. You don't need a token. The first command creates your settings only if they're missing.

```powershell
if (!(Test-Path config/settings.local.json)) { Copy-Item config/settings.example.json config/settings.local.json }
.\Run-K6.ps1 -Job health/web -Vus 1 -Iterations 1
```

Look for **`checks_failed` at 0%** and **1 complete**. If the test fails, open `http://atlaspay.test/health` in your browser. You should see `Healthy`.

### 3. Run a test with your account

Sign in to AtlasPay. In your browser's Network tab, open the request to `/api/profile`. Copy only the text after `Bearer ` in the Authorization header. Save it in `config/customer.token`. Replace it when it expires.

Run these commands with Node.js 20 or newer. The first fills in your account IDs. The second checks your dashboard without changing any data.

```powershell
node config/sync-customer.mjs
.\Run-K6.ps1 -Job e2e/customer-dashboard -Vus 1 -Iterations 1
```

### 4. Choose a test and how many times to run it

```powershell
.\Run-K6.ps1 -List
.\Run-K6.ps1 -Job endpoints/finance/balance -Vus 10 -Iterations 20
```

This checks the balance 200 times. Each of 10 virtual users runs the test 20 times. Edit `VUS` and `ITERATIONS` in `config/settings.local.json` to save your defaults. Omit the two flags to use those defaults.

### 5. Optional — send one test transfer

**This moves funds.** Check that `kubectl config current-context` shows your test cluster. If you already saved a recipient email, run `node config/sync-destination.mjs` after syncing your customer. For a new recipient, [see the setup instructions below](#local-configuration).

Stop if the lookup fails. Check `FROM_ACCOUNT_ID`, `TO_ACCOUNT_ID`, `AMOUNT` and `CURRENCY` in `config/settings.local.json` before running this command.

```powershell
.\Run-K6.ps1 -Job endpoints/finance/transfer -Vus 1 -Iterations 1 -AllowWrites
```

## Test reference

Each script runs one job. The launcher runs locally. Pass `finance`, `identity`, `notification` or `web` after `-Health` to check only that service. Omit the service to check all four. For any run that includes Identity, first start the Identity port forward under [Targets](#targets).

```powershell
./Run-K6.ps1 -List
./Run-K6.ps1 -Health finance
./Run-K6.ps1 -Health -Service identity
./Run-K6.ps1 -Health
./Run-K6.ps1 -Job endpoints/web/config -Vus 5 -Iterations 20

# Direct k6 equivalents for individual jobs
k6 run health/web.js
k6 run -e VUS=5 -e ITERATIONS=20 endpoints/web/config.js
```

| Folder | Coverage |
| --- | --- |
| health | Web, Finance, Identity and Notification return 200 and Healthy |
| endpoints | Finance (16), Identity (7), Notification (6), Web (6 including home and both gateways) |
| e2e | Customer dashboard, registration, account lifecycle, transfer and notification preference |
| workers | Finance and Identity outboxes, Notification consumers, deferred processing and delivery |
| lib | Shared request, configuration and worker helpers |

## Local configuration

The launcher reads `config/settings.local.json`. On a fresh checkout copy `config/settings.example.json` to that name. The example targets the local Kubernetes ingress at `http://atlaspay.test` for Web, Finance and Notification. Identity and Prometheus still need the forwards below. For Compose, replace the three ingress URLs with the loopback addresses in the table.

Set shared values in `defaults`. Override them under `jobs` using the exact name from `-List`. An empty override prevents reuse of a default ID, for example when reversing a transfer. Environment variables take priority, followed by launcher flags as the highest priority. Direct `k6 run` uses environment variables and script defaults only.

For a disposable test customer, supply the raw access token in `config/customer.token` or set `BEARER_TOKEN`. Check the configured Web URL before syncing. From the tests folder, run

```powershell
node config/sync-customer.mjs
./Run-K6.ps1 -Job e2e/customer-dashboard
```

The sync command uses Node 20+ and makes only GET requests. When `customerEmail` is set, it matches the email and subject of the Web-authenticated access token to the configured address and profile. Registration jobs use a separate `EMAIL` template. Sync replaces customer, account and transfer lookup IDs in the local JSON. It selects two active accounts belonging to the same customer and currency when the source can cover one full transfer job at the configured defaults. Missing fixtures remain blank. Check the selected IDs before writes. Choose a reversal target explicitly in the reverse-transfer job. Repeat the sync after changing customers.

For another customer's destination, verify the current kubectl context is the test cluster and run `node config/sync-destination.mjs recipient@example.test` from the tests directory. It runs read-only queries in the Identity and Finance PostgreSQL pods in namespace `atlaspay`. Only one completed registered customer and one matching active destination are accepted. A failed lookup leaves the existing settings untouched. A successful lookup saves the recipient email and destination ID locally. After refreshing the source customer, rerun `node config/sync-destination.mjs` to revalidate the saved recipient.

Both transfer jobs start each VU at `AMOUNT` and add `TRANSFER_STEP` per iteration. For optional currency preferences set a top-level `"transferStarts": { "USD": 1, "AMD": 100 }` in the local JSON. Sync checks these in order and updates the default currency and amount. Recheck funds if overriding load settings or running multiple jobs.

The launcher also recognizes `identity.token`, `admin.token`, `notification-admin.token` and `prometheus.token` in the config folder for their respective roles. These are plain text, ignored by Git along with the local settings. Remove tokens after testing or use process environment variables instead. Replace expired tokens before rerunning.

## Targets

Each job starts with a config block. Edit defaults there or set environment variables in the launching shell. URLs default to the root Compose ports. For Kubernetes, use the following forwards in separate terminals against your test context. Change ports and URLs when running alongside Compose.

```powershell
kubectl -n atlaspay port-forward svc/web 5190:8080
kubectl -n atlaspay port-forward svc/finance-api 15016:8080
kubectl -n atlaspay port-forward svc/identity-api 17001:8080
kubectl -n atlaspay port-forward svc/notification-api 15100:8080
kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-prometheus 9090:9090
```

| Variable | Default |
| --- | --- |
| WEB_URL | http://127.0.0.1:5190 |
| FINANCE_URL | http://127.0.0.1:15016 |
| IDENTITY_URL | http://127.0.0.1:17001 |
| NOTIFICATION_URL | http://127.0.0.1:15100 |
| PROMETHEUS_URL | http://127.0.0.1:9090 |

Use HTTPS for remote targets. Redirects fail the test. For throughput measurements use direct service URLs accessible from the load generator, since port forwarding can limit throughput.

## Load and checks

- `VUS` and `ITERATIONS` default to 1 each. Iterations are **per user**. Five users with 20 iterations run 100 flows. Requests run back to back. Use the launcher flags or k6 `-e` variables to keep the completion threshold aligned.
- `MAX_DURATION` defaults to 10m per job and `REQUEST_TIMEOUT` to 15s per request. Increase the duration for long worker runs.
- Jobs check the expected status and response type. Flows also check selected returned values. A failed check, HTTP failure or incomplete run produces a nonzero exit code. Health runs all four jobs and reports failures together.
- **Writes persist.** Use disposable users, accounts and mailboxes. The launcher requires `-AllowWrites` on each write job. With direct k6 use `-e ALLOW_WRITES=true`. No automatic rollback or retry occurs. State transitions and reversals usually need fresh fixtures per run.

## Credentials and data

Supply raw access tokens without the Bearer prefix through the process environment or CI secrets. Keep tokens out of scripts, command arguments and logs. Use tokens valid for the full run.

| Variable | Required access |
| --- | --- |
| BEARER_TOKEN | Customer token with customer_id for Web and Finance. Notification preferences require the mapped user or notifications.manage |
| IDENTITY_TOKEN | atlaspay-onboarding-service with read-users for lookups or provision-users for registration and activation email on atlaspay-identity-api |
| ADMIN_TOKEN | atlaspay-admin-service with manage-users on atlaspay-identity-api for enable, disable and revoke sessions |
| NOTIFICATION_ADMIN_TOKEN | notifications.manage for global channel changes |
| PROMETHEUS_TOKEN | Optional Prometheus read access |

```powershell
# PowerShell 7, with a pre-existing customer and account
$env:BEARER_TOKEN = Read-Host 'Customer access token' -MaskInput
$env:ACCOUNT_ID = Read-Host 'Customer account UUID'
./Run-K6.ps1 -Job endpoints/finance/balance
./Run-K6.ps1 -Job e2e/customer-dashboard

# Moves funds once in the test environment
$env:FROM_ACCOUNT_ID = $env:ACCOUNT_ID
$env:TO_ACCOUNT_ID = Read-Host 'Destination account UUID'
$env:AMOUNT = '1'
$env:CURRENCY = 'USD'
./Run-K6.ps1 -Job e2e/transfer -AllowWrites
Remove-Item Env:BEARER_TOKEN
```

- **Finance** uses active accounts of the same currency with sufficient funds. Each money request gets a fresh request ID. All VUs share the supplied accounts. Supported currencies are AMD, USD and EUR. Set `TRANSFER_ID` for lookup or reversal. Pagination uses `PAGE` and `PAGE_SIZE`. Deposit, reverse and both ledger endpoints return 404 outside Development. Account lifecycle creates an account, activates, freezes and unfreezes it.
- **Identity** uses `CUSTOMER_ID` or `KEYCLOAK_USER_ID` depending on the lookup. Registration accepts `FIRST_NAME`, `LAST_NAME` and `EMAIL`. For repeated registrations use a template such as `atlas+{id}@example.test` with a test mail sink. Direct Identity registration also needs `CUSTOMER_ID=auto` for multiple users. Web registration sends activation mail. The registration flow reads the created user through Identity with `IDENTITY_TOKEN`.
- **Notification** uses `USER_ID` from the profile's id field, distinct from customerId and keycloakUserId. Account preference writes also need `ACCOUNT_ID`. Set `ENABLED` or global `IS_ACTIVE` to true or false. Channels are 1 email, 2 SMS, 3 push. Notification types are 1 deposit, 2 withdrawal, 3 transfer, 4 security alert, 5 reversal. Use an active channel. The preference flow leaves the new value in place.

## Workers

Workers have no HTTP health routes. Run one observer first, then generate matching work in another terminal after the baseline query. For example, run `./Run-K6.ps1 -Job workers/finance` and then the transfer example above. The observer polls Prometheus every five seconds for a new successful operation within `WAIT_SECONDS` (default 120). An idle or missing series fails. Use one VU for observation and scale the producer separately.

| Observer | Work to supply |
| --- | --- |
| finance | Transfer or withdrawal |
| identity | Register a new Identity user |
| notification-finance | Finance event for a mapped customer |
| notification-identity | New user registration event |
| notification-deferred | Supply a missing customer mapping for a pending deferred event and allow time for the retry |
| notification-delivery | Eligible finance event with a mapped recipient, enabled preference and working test delivery channel |

Use an isolated test deployment. Counters measure aggregate progress and cannot attribute a success to a specific request. Background traffic, restarts and telemetry delays can affect the result. The metric selector in each job follows the repository's Grafana dashboards. Adjust it if your Prometheus labels differ.
