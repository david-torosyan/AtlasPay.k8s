[CmdletBinding(DefaultParameterSetName = 'List')]
param(
    [Parameter(ParameterSetName = 'List')]
    [switch] $List,

    [Parameter(Mandatory, Position = 0, ParameterSetName = 'Single')]
    [Parameter(Position = 0, ParameterSetName = 'Health')]
    [Alias('Service')]
    [ValidateNotNullOrEmpty()]
    [string] $Job,

    [Parameter(Mandatory, ParameterSetName = 'Health')]
    [Alias('Helth')]
    [switch] $Health,

    [Parameter(ParameterSetName = 'Single')]
    [switch] $AllowWrites,

    [ValidateRange(1, 2147483647)]
    [int] $Vus,

    [ValidateRange(1, 2147483647)]
    [int] $Iterations
)

$ErrorActionPreference = 'Stop'
$jobs = @{}
foreach ($folder in 'health', 'endpoints', 'e2e', 'workers') {
    foreach ($file in Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot $folder) -File -Recurse -Filter '*.js') {
        $name = $file.FullName.Substring($PSScriptRoot.Length + 1).Replace('\', '/') -replace '\.js$', ''
        $jobs[$name] = $file.FullName
    }
}

if ($PSCmdlet.ParameterSetName -eq 'List') {
    $jobs.Keys | Sort-Object
    return
}

if ($Health) {
    $selected = $jobs.Keys | Where-Object { $_ -like 'health/*' } | Sort-Object
    if ($Job) {
        $Service = $Job
        $match = $selected | Where-Object { $_ -eq "health/$Service" }
        if (!$match) {
            $available = ($selected -replace '^health/', '') -join ', '
            throw "Unknown health service '$Service'. Choose from $available."
        }
        $selected = @($match)
    }
} else {
    $Job = $Job.Replace('\', '/') -replace '\.js$', ''
    if (!$jobs.ContainsKey($Job)) { throw "Unknown job '$Job'. Use -List to see job names." }
    $selected = @($Job)
}

$k6 = (Get-Command k6 -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$arguments = @('run', '-e', "ALLOW_WRITES=$($AllowWrites.ToString().ToLowerInvariant())")
if ($Vus) { $arguments += @('-e', "VUS=$Vus") }
if ($Iterations) { $arguments += @('-e', "ITERATIONS=$Iterations") }

$configDir = Join-Path $PSScriptRoot 'config'
$settingsPath = Join-Path $configDir 'settings.local.json'
$settings = $null
if (Test-Path -LiteralPath $settingsPath) {
    $settings = Get-Content -Raw -LiteralPath $settingsPath | ConvertFrom-Json
    $schema = Get-Content -Raw -LiteralPath (Join-Path $configDir 'settings.example.json') | ConvertFrom-Json
    $keys = $schema.defaults.PSObject.Properties.Name
}
$tokenFiles = @{
    BEARER_TOKEN = 'customer.token'
    IDENTITY_TOKEN = 'identity.token'
    ADMIN_TOKEN = 'admin.token'
    NOTIFICATION_ADMIN_TOKEN = 'notification-admin.token'
    PROMETHEUS_TOKEN = 'prometheus.token'
}

$failed = @()
foreach ($name in $selected) {
    Write-Host "Running $name"
    $values = @{}
    if ($settings) {
        foreach ($section in @($settings.defaults, $settings.jobs.$name)) {
            if ($null -eq $section) { continue }
            foreach ($entry in $section.PSObject.Properties) {
                if ($entry.Name -cnotin $keys) { throw "Unknown setting: $($entry.Name)" }
                $value = $entry.Value
                if ($value -is [bool]) { $value = $value.ToString().ToLowerInvariant() }
                $values[$entry.Name] = [string]$value
            }
        }
    }
    $source = Get-Content -LiteralPath $jobs[$name] -Raw
    foreach ($key in $tokenFiles.Keys) {
        $path = Join-Path $configDir $tokenFiles[$key]
        if ($source -match "\b$key\b" -and (Test-Path -LiteralPath $path -PathType Leaf)) {
            $values[$key] = [IO.File]::ReadAllText($path).Trim()
        }
    }
    $added = @()
    try {
        foreach ($key in $values.Keys) {
            if ($values[$key] -and $null -eq [Environment]::GetEnvironmentVariable($key)) {
                [Environment]::SetEnvironmentVariable($key, $values[$key], 'Process')
                $added += $key
            }
        }
        & $k6 @arguments $jobs[$name]
        if ($LASTEXITCODE -ne 0) { $failed += $name }
    } finally {
        foreach ($key in $added) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }
    }
}
if ($failed.Count) { throw "Failed jobs: $($failed -join ', ')" }
