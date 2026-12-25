# AtlasPay monitoring

## Deploy to the existing cluster

From the workspace root in a PowerShell session with kubectl access, check the current context and Grafana sidecars. The expected namespace is monitoring. The existing stack release is inferred from the application endpoint. Verify the release name with Helm.

```powershell
Set-Location AtlasPay.k8s/monitoring
kubectl config current-context
helm list -n monitoring
kubectl -n monitoring get pods,svc,pvc
kubectl -n monitoring get configmap -l grafana_dashboard=1
kubectl -n monitoring get configmap -l grafana_datasource=1
./Publish-Grafana.ps1
./Test-Queries.ps1 -Offline
./Publish-Grafana.ps1 -Apply
./Test-Queries.ps1
kubectl -n monitoring logs deployment/monitoring-grafana -c grafana --since=10m
kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80
```

Reuse an existing port forward if port 3000 is occupied. Open [Grafana](http://localhost:3000/d/atlaspay-platform) with your existing account. Search for the AtlasPay tag. Check each dashboard once with All and once with a single service. The publish script validates file counts and identifiers, performs server dry-run, saves existing targeted ConfigMaps under ignored backups and applies only those 11 ConfigMaps without pruning. Manually edited dashboards stored only in Grafana are outside that backup. Export any such dashboards before rollout. Check for manually created data sources with conflicting names or UIDs.

The existing sidecars should pick up changes without a restart. The AtlasPay folder requires the dashboard annotation and folder provider settings in prometheus/values.yaml. Older deployments ignoring the custom annotation continue to use their default folder. Incorporate the sidecar settings at the next reviewed chart rollout. Publishing ConfigMaps does not upgrade Helm releases, restart databases, change retention or touch volumes.

## Dashboard catalog

| Dashboard | UID | How to use it |
|---|---|---|
| Platform Overview | atlaspay-platform | Compare available and desired replicas with pod readiness, request outcomes, latency and resource headroom. |
| Application Monitoring | adxxlfg | Select an operation for the command panels. Strict success excludes replay, cancellation and rejection. The remaining panels cover commits and asynchronous work. |
| HTTP & OpenTelemetry Metrics | ad6j42l | Narrow by status, method breakdown and route. Status ratios use the selected requests as denominator. In-flight and client activity have separate scopes. |
| .NET Runtime | adwp96q | Compare working sets, processor utilization, allocation, collections, pause time, queues and exceptions across instances. |
| Kafka & Event Processing | atlaspay-events | Compare producer results, consumption by source, outbox and processing attempts. Notification's only Kafka publisher records dead-letter sends. |
| Application Logs | adz8bzr | Filter application families, workloads, pods and indexed severity. Expand a matching log to open Tempo. |
| Distributed Tracing | atlaspay-traces | Search by service and span-name regex, for example finance[.]Transfer. Open a trace ID in Explore for the waterfall, span details and related signals. |
| Kubernetes Resources | atlaspay-resources | Compare pod usage with requests and limits. Namespace and node charts retain their wider scope. OOM reports the last termination reason. |
| k6 Load Testing | atlaspay-k6 | Select one or several testid values. Compare exported trends and align the time range with server telemetry. |

## Signal paths and data sources

* The seven .NET 10 hosts use AtlasPay.Observability 1.3.0. OTLP HTTP metrics go directly to monitoring-kube-prometheus-prometheus on 9090 at /api/v1/otlp/v1/metrics. The chart owns the default Prometheus source with UID prometheus. Avoid a second ConfigMap defining it.
* Alloy reads atlaspay pod logs once, normalizes .NET and PostgreSQL severity, and pushes to loki-gateway. The Loki source cg7v1co2tyk8we extracts TraceId from JSON or formatted text. Leave identifiers out of indexed labels.
* Applications send OTLP HTTP traces to Alloy on 4318. Alloy batches and sends OTLP gRPC to Tempo on 4317. Grafana queries Tempo on 3200 using fg7vpwxcub8xsc. Service names map to Loki container and Prometheus job. The double dollar signs in the provisioning YAML preserve Grafana macros through environment substitution.
* The finance smoke job under ../tests/load sends k6 remote write to Prometheus /api/v1/write every five seconds. It runs five users for 30 seconds against /health. Each pod name is a testid. Keep the end of a run in range to see final counts. Trend values in seconds and check and failure ratios remain separate by series. Short runs may be partially visible in five-minute server rates. Select a short dashboard range for better resolution.
* Prometheus Operator, kube-state-metrics, kubelet/cAdvisor and node exporter provide infrastructure telemetry. Verify these scrape targets before interpreting capacity. Application OTLP data has no guaranteed Kubernetes namespace label. The overview namespace applies to Kubernetes panels only.

## Updating and validating

Edit the classic schema 41 JSON under grafana/dashboards. Keep the dashboard UID, file name and ConfigMap name stable. The four original UIDs came from v2 metadata.name. Omit generated server metadata and database IDs. Add a generator entry for each new file and update the expected counts in Publish-Grafana.ps1. Keep Loki and Tempo provisioning under grafana/datasources. Render with `kubectl kustomize grafana` and repeat the deployment steps above. Restore existing maps with `kubectl apply -f ./backups/<timestamp>` after reviewing the backup. This leaves newly created maps intact. Git history also preserves the four previous exports.

Test-Queries.ps1 checks target and variable UIDs and substitutes default filters. The online mode requires services/proxy access and executes the expressions against Prometheus, Loki and Tempo using the Kubernetes API. An empty response is a warning. It uses instant Prometheus queries and backend default search windows. Use Grafana Query Inspector to check actual time ranges, multi-selection, units and rendered results. Test these in Explore after generating representative traffic.

```promql
count by (job, instance) (dotnet_process_memory_working_set_bytes)
count by (job, http_response_status_code, http_route) (http_server_request_duration_seconds_count)
count by (job, le) (http_server_request_duration_seconds_bucket)
count by (job, operation, outcome) (atlaspay_command_executions_total)
count by (source) (atlaspay_kafka_consumptions_total)
count by (testid) (max_over_time(k6_http_reqs_total[3h]))
```

Run each TraceQL expression separately after a sampled transfer through Web. A business request is needed because tracing filters can exclude health checks.

```traceql
{ resource.service.name = "web" } >> { name = "finance.Transfer" }
{ name = "finance.Transfer" } >> { name = "outbox.process" }
{ name = "kafka.publish" } >> { name = "kafka.process" }
{ name = "kafka.process" } >> { name = "notification.event" }
```

Inspect one waterfall for consistent trace IDs and parent links. Check the original trace ID in Loki with `{namespace="atlaspay"} |= "REPLACE_WITH_TRACE_ID"`. Open a span's log and metric links and return via the Loki derived field. Web uses HttpClient W3C propagation. Finance and Identity store TraceParent and TraceState in the transaction and restore a remote parent before producing Kafka headers. Notification extracts the headers, then persists context for deferred processing and delivery. Verify the AddTraceContext migrations and deployed images if a trace stops at a worker. Parent sampling, missing activity context, batch delay, retries, retention and business eligibility can all affect results.

## Troubleshooting and gaps

* Check Grafana provisioning logs and the browser data source UID before changing queries. The original exports contain server state and some selectors used a single job or raw cumulative counters. Grafana health alone cannot establish what the plugins received.
* Check job names finance-api, finance-worker, identity-api, identity-worker, notification-api, notification-worker and web. Outbound metric registration for System.Net.Http exists in Web. A tracing registration alone does not produce the client metric. The trace service list uses runtime jobs and the span-name filter accepts a regex. Use Tempo Explore for native tag browsing.
* Rates require two samples. Missing events can leave counters absent until their first observation. Ratios suppress zero denominators. An absent matching outcome is treated as zero only with a corresponding total. Validate OTLP name translation, classic histogram buckets, runtime generation labels, CFS support and k6 trend names against live series. No data can also mean that the selected workload does not emit that signal.
* Replica availability is a readiness proxy. Add synthetic probes separately for end-to-end availability. To monitor broker lag and queue depth, deploy and verify a broker exporter separately. For precise dead-letter counts across future publishers, add a bounded destination category to producer instrumentation. No metrics generator, service graphs or exemplar storage were established here. Confirm exemplar export, storage and trace label names before enabling links.
* Keep unexpected infrastructure lines visible with All severity. Only recognized levels have the indexed level label. For raw events use `{namespace="atlaspay",container="finance-api"}` in Loki. Do not add a second log collector.

## Fresh cluster recovery

Use the same chart versions as the source cluster. Record them with `helm list -n monitoring` before migration. The repository does not pin release versions. Confirm a standard StorageClass for Prometheus and a default StorageClass for Loki and Tempo. Confirm the cluster supports the requested persistent volumes. The following commands install into an empty monitoring namespace only. Use the versions from the original release inventory at the prompts. If a historical release predates a chart repository move, use its archived matching chart package. Review the [Loki monolithic chart](https://grafana.com/docs/loki/latest/setup/install/helm/install-monolithic/) and [Tempo chart](https://artifacthub.io/packages/helm/grafana-community/tempo) for version-specific values.

```powershell
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add grafana https://grafana.github.io/helm-charts
helm repo add grafana-community https://grafana-community.github.io/helm-charts
helm repo update
kubectl get storageclass
helm install monitoring prometheus-community/kube-prometheus-stack --version (Read-Host 'kube-prometheus-stack chart version') -n monitoring --create-namespace -f prometheus/values.yaml --wait --timeout 15m
helm install loki grafana-community/loki --version (Read-Host 'Loki chart version') -n monitoring -f loki/values.yaml --wait --timeout 15m
helm install tempo grafana-community/tempo --version (Read-Host 'Tempo chart version') -n monitoring -f tempo/values.yaml --wait --timeout 15m
helm install alloy grafana/alloy --version (Read-Host 'Alloy chart version') -n monitoring -f alloy/values.yaml --wait --timeout 15m
./Publish-Grafana.ps1 -Apply
./Test-Queries.ps1
```

Restore application workloads and secrets through their existing release process. The monitoring manifests recreate configuration. Historical telemetry requires separate storage backups. Never remove PVCs as a provisioning repair.
## Writing and configuring logs

Use constant templates with reviewed fields. Never embed user input, credentials, URLs, SQL, payloads or exception messages in a template or category. The formatter renders AtlasPay templates only with approved properties and types. Unknown arguments leave the template unrendered. Review new fields in `AtlasPayJsonFormatter.IsSafeProperty`. Third-party events use the event name or a safe fallback. Exceptions include type, HResult, stack frames without source paths and up to five nested levels. TraceId and SpanId come from the current Activity. Worker events outside an activity have null IDs.

Use Trace or Debug for diagnostics, Information for lifecycle and business outcomes, Warning for rejections and retries, Error for unexpected failures and Critical for service failure. Log at the handling boundary. For Kafka, native free-form diagnostics are suppressed and application handlers report processing and delivery failures.

Production defaults to Information with category filters in the package. Development overrides AtlasPay to Debug. Use `Logging:LogLevel` in appsettings or set environment variables such as `Logging__LogLevel__Default=Warning` and `Logging__LogLevel__AtlasPay=Information`. More specific categories take precedence. EF sensitive logging stays off in both environments.
