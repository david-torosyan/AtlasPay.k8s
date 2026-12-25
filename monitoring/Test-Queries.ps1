# Run against the existing monitoring services via the Kubernetes API proxy.
[CmdletBinding()]
param([switch]$Offline)
$ErrorActionPreference = 'Stop'
$services = @{
    prometheus = 'monitoring-kube-prometheus-prometheus:9090/proxy/api/v1/query?query='
    tempo = 'tempo:3200/proxy/api/search?limit=1&q='
    loki = 'loki-gateway:80/proxy/loki/api/v1/query_range?limit=1&query='
}
$uids = @{ prometheus='prometheus'; tempo='fg7vpwxcub8xsc'; loki='cg7v1co2tyk8we' }
$failures = 0
$count = 0
$empty = 0
foreach ($file in Get-ChildItem "$PSScriptRoot/grafana/dashboards/*.json") {
    $d = Get-Content $file.FullName -Raw -Encoding utf8 | ConvertFrom-Json
    $variables = @{ '__range'='3h' }
    foreach ($v in $d.templating.list) {
        if ($v.datasource -and $uids[$v.datasource.type] -ne $v.datasource.uid) { throw "Invalid variable source in $file" }
        $variables[$v.name] = if ($v.includeAll) { $v.allValue } else { $v.current.value }
    }
    foreach ($p in $d.panels) {
        if ($p.type -eq 'row') { continue }
        foreach ($t in $p.targets) {
            $source = $t.datasource.type
            $label = "$($d.uid) / $($p.title) / $($t.refId)"
            if (!$services[$source] -or $uids[$source] -ne $t.datasource.uid -or $p.datasource.uid -ne $t.datasource.uid) { throw "Bad datasource in $label" }
            $query = if ($source -eq 'tempo') { $t.query } else { $t.expr }
            $query = [regex]::Replace($query, '\$\{?([a-zA-Z_]\w*)(?::raw)?\}?', {
                param($match)
                $name = $match.Groups[1].Value
                if (!$variables.ContainsKey($name)) { throw "Unknown variable $name in $label" }
                return $variables[$name]
            })
            if (!$query) { throw "No query in $label" }
            $count++
            if ($Offline) { continue }
            $url = '/api/v1/namespaces/monitoring/services/http:' + $services[$source] + [uri]::EscapeDataString($query)
            try {
                $reply = kubectl get --raw $url
                if ($LASTEXITCODE) { throw 'Service proxy request failed' }
                $response = $reply | ConvertFrom-Json
                if ($response.error) { throw $response.error }
                if (!$response.data.result -and !$response.traces) { $empty++; Write-Warning "No samples for $label" }
            } catch {
                $failures++
                Write-Warning "$label - $_"
            }
        }
    }
}
Write-Output "$count targets checked, offline=$Offline, $empty empty responses"
if ($failures) { throw "$failures query failures" }
