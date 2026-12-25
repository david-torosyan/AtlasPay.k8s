# AtlasPay k6 Jobs

Run from AtlasPay.k8s in a test cluster. kubectl submits each Job, Kubernetes starts a pod, and k6 runs the JavaScript from the mounted ConfigMap. No local k6, operator, Helm change or PowerShell script is required.

## Run all four apps

```powershell
kubectl config current-context
kubectl apply -k .\tests\load\setup
kubectl create -f .\tests\load\jobs
kubectl -n load-testing get jobs -l app.kubernetes.io/name=atlaspay-k6
```

Apply setup once and again after changing the JavaScript or shared settings. Repeat the create command for each new run. Each file in jobs creates one Job with a generated name, two VUs and a 30-second duration. All four together use eight VUs. Copy the printed job name into the logs command or the Grafana Test ID filter. Finished Jobs expire after one day.

## Run a single app and follow its logs

```powershell
$job = kubectl create -f .\tests\load\jobs\finance-job.yaml -o name
kubectl -n load-testing logs -f $job --pod-running-timeout=120s
kubectl -n load-testing get $job
```

Substitute web-job.yaml, identity-job.yaml or notification-job.yaml for the other apps. The original fixed-name Finance smoke test is still available separately through `kubectl apply -k .\tests\load`.

## Customer reads

The customer Job is separate from the smoke Jobs. It requires a short-lived access token for a test customer with a customer_id claim and Finance access. Use a trusted test cluster because the internal Web URL uses HTTP. If the Secret already holds a valid token, skip directly to creating the Job.

After applying setup, paste the token without the Bearer prefix at the masked prompt. This updates the shared Secret via standard input. Keep tokens out of JavaScript, manifests and command history.

```powershell
$access = Read-Host 'Test customer access token' -AsSecureString
try {
    if (!$access.Length) { throw 'Missing token' }
    $bytes = [Text.Encoding]::UTF8.GetBytes([Net.NetworkCredential]::new('', $access).Password.Trim())
    @{
        apiVersion = 'v1'
        kind = 'Secret'
        metadata = @{ name = 'atlaspay-k6-customer'; namespace = 'load-testing' }
        data = @{ token = [Convert]::ToBase64String($bytes) }
    } | ConvertTo-Json -Compress | kubectl apply --server-side -f -
    if ($LASTEXITCODE) { throw 'Failed to update the test Secret' }
} finally {
    $access.Dispose()
    $bytes = $null
}
```

```powershell
kubectl create -f .\tests\load\customer-job.yaml
```

The Secret persists after the Job finishes. When no longer needed, remove it with `kubectl -n load-testing delete secret atlaspay-k6-customer`.

## Test coverage and settings

Change VUS and SECONDS_TO_RUN in setup/kustomization.yaml, then reapply setup before creating new Jobs. Allow for startup and graceful shutdown within the 180-second deadline in each manifest.

| App | smoke (default) | customer (through Web) |
|---|---|---|
| web | /health and /api/config | /api/config |
| identity | identity-api /health | /api/profile → Identity customer lookup |
| finance | finance-api /health | /gateway/finance/api/accounts |
| notification | notification-api /health | /gateway/notification/api/notification-channels |

Each VU performs the selected GET requests sequentially and sleeps one second between iterations. Each route must receive traffic and have P95 below 500 ms. All status and response checks must pass, and HTTP failures must stay under 1%. Adjust these budgets in setup/atlaspay.js. The customer test checks read access for one shared test identity. It does not create users, post funds, publish events or validate workers. Health probes are filtered out of traces. For distributed traces, run customer and look for Web with downstream API spans.

## Monitor a run

Closing the terminal does not cancel a Job. Prometheus retention is independent of Job cleanup.

```powershell
kubectl -n load-testing get jobs -l app.kubernetes.io/name=atlaspay-k6
# Replace JOB_NAME with the exact run printed above.
kubectl -n load-testing logs -f job/JOB_NAME
kubectl -n load-testing describe pods -l batch.kubernetes.io/job-name=JOB_NAME
```

Use the [Grafana publishing procedure](../../monitoring/README.md) to install the updated HTTP route filter. Select a route to narrow HTTP metrics. Checks, iterations, VUs and server-side context keep their original scope. Job success alone does not verify remote write. Check k6 logs for export errors and search Prometheus for the run ID. For a 401 or 403, check the access token expiry, roles and test customer mapping. For short runs, server rates can include traffic from before the test.
