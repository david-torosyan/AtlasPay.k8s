# AtlasPay application logs

The seven .NET hosts call `builder.Logging.AddAtlasPayLogging()` once after creating the builder. The Microsoft console provider writes one compact JSON line per event. A custom formatter prevents the default formatter from emitting arbitrary state, scopes and raw exception messages. Existing OpenTelemetry metrics stay on their own export path. Do not add an OTLP log exporter or a second pod tailer for the same containers.

## Writing and configuring logs

Use constant templates with reviewed fields. Never embed user input, credentials, URLs, SQL, payloads or exception messages in a template or category. The formatter renders AtlasPay templates only with approved properties and types. Unknown arguments leave the template unrendered. Review new fields in `AtlasPayJsonFormatter.IsSafeProperty`. Third-party events use the event name or a safe fallback. Exceptions include type, HResult, stack frames without source paths and up to five nested levels. TraceId and SpanId come from the current Activity. Worker events outside an activity have null IDs.

Use Trace or Debug for diagnostics, Information for lifecycle and business outcomes, Warning for rejections and retries, Error for unexpected failures and Critical for service failure. Log at the handling boundary. For Kafka, native free-form diagnostics are suppressed and application handlers report processing and delivery failures.

Production defaults to Information with category filters in the package. Development overrides AtlasPay to Debug. Use `Logging:LogLevel` in appsettings or set environment variables such as `Logging__LogLevel__Default=Warning` and `Logging__LogLevel__AtlasPay=Information`. More specific categories take precedence. EF sensitive logging stays off in both environments.

## Publish and roll out

1. From the workspace root, pack and manually publish to the feed used by your application builds. The existing BuildBlocks release workflow targets Contracts. Use a configured source with credentials supplied outside the repository.

   ```powershell
   dotnet pack AtlasPay.BuildBlocks/AtlasPay.Observability -c Release -o ./packages
   dotnet nuget push ./packages/AtlasPay.Observability.1.2.0.nupkg --source <configured-feed>
   ```

2. Verify Loki and the Grafana datasource are healthy. No schema migration is required. Render the existing Alloy release with `monitoring/alloy/values.yaml`, extract the ConfigMap's config.alloy and run `alloy validate config.alloy`. Upgrade the existing release in monitoring using its current chart version. One unclustered collector uses Recreate to avoid overlapping readers. Allow for a brief collection gap during replacement.
3. Restore 1.2.0, rebuild images, then roll out the Finance, Identity and Notification APIs and workers followed by Web. During rollout, legacy plain text remains visible in diagnostics. Check each service in Explore and compare a known event with the pod output before switching dashboards.
4. Keep the seven container names in the Alloy selector aligned with the Helm deployments. The app label prefers the chart name and falls back to the app pod label. service_name uses the workload's app pod label. Infrastructure bypasses application parsing. Only a recognized level becomes a new indexed label. Trace and business identifiers stay in the JSON.

## Grafana Explore

Use the Loki datasource and the Logs visualization. Keep the level label for severity coloring. For the normal application view use

```logql
{namespace="atlaspay",level=~"trace|debug|info|warn|error|critical"}
```

Filter a service and severity, or use app="finance" for the chart's API pods.

```logql
{namespace="atlaspay",service_name="finance-api",level=~"warn|error|critical"}
```

Find exceptions and correlate a trace across services. Replace the sample trace ID.

```logql
{namespace="atlaspay",level=~"error|critical"} | json | __error__="" | Exception_Type!=""
```

```logql
{namespace="atlaspay",level!=""} | json | TraceId="47febe0caa5708f7baa2c4a32baa7406"
```

Inspect structured properties.

```logql
{namespace="atlaspay",service_name="web",level!=""} | json | Properties_StatusCode="502"
```

Find malformed, missing-level, unknown-level and legacy records from application containers. This query deliberately skips the JSON parser.

```logql
{namespace="atlaspay",container=~"((finance|identity|notification)-(api|worker)|web)",level=""}
```
