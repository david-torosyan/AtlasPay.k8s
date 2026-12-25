# Run from a session with access to the intended cluster.
[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$folder = Join-Path $PSScriptRoot grafana
$manifest = kubectl kustomize $folder
if ($LASTEXITCODE) { throw 'Kustomize failed' }
$names = @($manifest | ForEach-Object { if ($_ -match '^  name: (grafana-(?:dashboard|datasource)-[a-z0-9-]+)$') { $Matches[1] } })
if ($names.Count -ne 11 -or @($manifest -match '^kind: ').Count -ne 11 -or @($manifest -match '^kind: ConfigMap$').Count -ne 11) { throw 'Unexpected manifest contents' }
$ids = @()
foreach ($file in Get-ChildItem "$folder/dashboards/*.json") {
    $dashboard = Get-Content $file.FullName -Raw | ConvertFrom-Json
    if (!$dashboard.uid -or $dashboard.uid -in $ids -or !$dashboard.panels -or $dashboard.schemaVersion -ne 41) { throw "Invalid dashboard $file" }
    $ids += $dashboard.uid
    if ("grafana-dashboard-$($file.BaseName)" -notin $names) { throw "Missing ConfigMap for $file" }
}
if ($ids.Count -ne 9) { throw 'Expected nine dashboards' }
Write-Output "Validated $($ids.Count) dashboards and $($names.Count) ConfigMaps"
if (!$Apply) { return }
$context = kubectl config current-context
if ($LASTEXITCODE -or !$context) { throw 'Cannot determine Kubernetes context' }
Write-Output "Target cluster $context"
kubectl --context $context apply --dry-run=server -k $folder
if ($LASTEXITCODE) { throw 'Dry run failed' }
$backup = Join-Path $PSScriptRoot ('backups/' + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $backup | Out-Null
foreach ($name in $names) {
    $json = kubectl --context $context -n monitoring get configmap $name --ignore-not-found -o json
    if ($LASTEXITCODE) { throw "Backup failed for $name" }
    if ($json) {
        $cm = $json | ConvertFrom-Json
        foreach ($key in 'uid','creationTimestamp','managedFields','resourceVersion') { $cm.metadata.PSObject.Properties.Remove($key) }
        if ($cm.metadata.annotations) { $cm.metadata.annotations.PSObject.Properties.Remove('kubectl.kubernetes.io/last-applied-configuration') }
        $cm | ConvertTo-Json -Depth 100 | Set-Content -Encoding utf8 "$backup/$name.json"
    }
}
Write-Output "Previous ConfigMaps saved in $backup"
kubectl --context $context apply -k $folder
if ($LASTEXITCODE) { throw 'Apply failed. Check for partial updates.' }
kubectl --context $context -n monitoring get configmap @names
if ($LASTEXITCODE) { throw 'ConfigMap verification failed' }
