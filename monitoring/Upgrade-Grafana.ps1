# Helm 4. Without -Apply this only validates and runs a server dry run.
[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$context = kubectl config current-context
if ($LASTEXITCODE -or !$context) { throw 'Cannot read Kubernetes context.' }
$scope = @('--kube-context', $context, '--namespace', 'monitoring')
$inventory = helm list @scope --filter '^monitoring$' -o json
if ($LASTEXITCODE) { throw 'Cannot list releases.' }
$release = $inventory | ConvertFrom-Json
if ($release.status -ne 'deployed' -or $release.chart -notmatch '^kube-prometheus-stack-(\d+\.\d+\.\d+)$') {
    throw 'Expected a deployed monitoring release of kube-prometheus-stack.'
}
$version = $Matches[1]
Write-Output "Context $context, monitoring revision $($release.revision), chart $version"
$deployment = kubectl --context $context -n monitoring get deployment monitoring-grafana -o json
if ($LASTEXITCODE) { throw 'Grafana deployment unavailable.' }
$pod = ($deployment | ConvertFrom-Json).spec.template.spec
$grafana = $pod.containers | Where-Object name -eq grafana
$data = $grafana.volumeMounts | Where-Object mountPath -eq '/var/lib/grafana'
$volume = $pod.volumes | Where-Object name -eq $data.name
if (!$volume.persistentVolumeClaim) {
    Write-Warning 'No Grafana data PVC detected. A rollout can discard local SQLite data. Export UI-only dashboards before using -Apply.'
}
& "$PSScriptRoot/Publish-Grafana.ps1"
$upgrade = @('monitoring', 'prometheus-community/kube-prometheus-stack',
    '--version', $version, '--reuse-values',
    '--set', 'grafana.sidecar.dashboards.enabled=true',
    '--set-string', 'grafana.sidecar.dashboards.folderAnnotation=atlaspay-folder',
    '--set', 'grafana.sidecar.dashboards.provider.foldersFromFilesStructure=true',
    '--set', 'grafana.sidecar.datasources.enabled=true')
helm upgrade @upgrade @scope --dry-run=server --hide-secret | Out-Null
if ($LASTEXITCODE) { throw 'Helm server dry run failed.' }
Write-Output 'Helm server dry run passed.'
if (!$Apply) { return }
if ((kubectl config current-context) -ne $context) { throw 'Kubernetes context changed.' }
& "$PSScriptRoot/Publish-Grafana.ps1" -Apply
helm upgrade @upgrade @scope --rollback-on-failure --timeout 10m
if ($LASTEXITCODE) { throw 'Check helm history monitoring -n monitoring. Helm rollback excludes the dashboard ConfigMaps.' }
kubectl --context $context -n monitoring rollout status deployment/monitoring-grafana --timeout=5m
if ($LASTEXITCODE) { throw 'Grafana rollout did not complete.' }
kubectl --context $context -n monitoring get configmaps -l grafana_dashboard=1 -o name |
    Select-String '^configmap/grafana-dashboard-'
if ($LASTEXITCODE) { throw 'Cannot verify dashboard ConfigMaps.' }
