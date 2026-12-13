[CmdletBinding()]
param([ValidateSet('Start','Status','Stop','StopShipment1','StartShipment1')][string]$Action = 'Status',
      [switch]$EnableLocalDemo)
$ErrorActionPreference = 'Stop'
if (-not $EnableLocalDemo) { throw 'Explicit -EnableLocalDemo is required. No production use.' }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker CLI is unavailable. Install/start Docker Desktop separately.' }
if ($env:DOCKER_HOST -and $env:DOCKER_HOST -notmatch '^(npipe:|unix:)') {
    throw 'Remote DOCKER_HOST is refused. No Docker operation was performed.'
}
$context = docker context inspect | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $context.Endpoints.docker.Host -notmatch '^(npipe:|unix:)') {
    throw 'Only a local Docker Desktop socket is allowed; TCP/SSH/remote contexts are refused.'
}
$compose = Join-Path $PSScriptRoot 'compose.yml'
$baseArgs = @('compose','--env-file',(Join-Path $PSScriptRoot 'local.defaults'),
    '--project-name','deego-professor-demo','--file',$compose,'--profile','professor-demo')
function Invoke-DemoCompose {
    param([Parameter(ValueFromRemainingArguments=$true)][string[]]$CommandArgs)
    & docker @baseArgs @CommandArgs
    if ($LASTEXITCODE -ne 0) { throw 'Local demo Compose command failed; inspect the preceding diagnostic.' }
}
function Assert-OwnedContainers {
    $ids = @(docker ps -aq --filter label=com.docker.compose.project=deego-professor-demo)
    if (-not $ids.Count) { throw 'No isolated demo containers exist. Nothing will be contacted or stopped.' }
    if (-not $env:PROFESSOR_RUN_ID) { throw 'Use the same PowerShell session that started this stack.' }
    foreach ($id in $ids) {
        $item = (docker inspect $id | ConvertFrom-Json)[0]
        if ($item.Config.Labels.'com.deego.professor-run' -ne $env:PROFESSOR_RUN_ID) {
            throw 'An existing container belongs to a different run; nothing will be stopped or changed.'
        }
    }
}
if ($Action -eq 'Start') {
    $existing = @(docker ps -aq --filter label=com.docker.compose.project=deego-professor-demo)
    if ($existing.Count) { throw 'Demo project already exists. Inspect it; this script never overwrites existing containers.' }
    foreach ($port in @(8080,8081,8082,8092,8083,8084,8085,8086,8087,8088,8089,8848,9848,13307)) {
        if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
            throw "Port $port is occupied. No existing process was stopped."
        }
    }
    $env:PROFESSOR_RUN_ID = [guid]::NewGuid().ToString('N')
    $env:PROFESSOR_DB_PASSWORD = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $env:PROFESSOR_JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
    # A fixed file and internal Docker network provide every endpoint; no host .env is loaded.
    Invoke-DemoCompose @('up','-d','--build','--wait','--wait-timeout','360')
    Write-Host 'Isolated stack reports healthy. Run the seed and Gateway verifier in this same session.'
} else {
    Assert-OwnedContainers
    switch ($Action) {
        'Status' { Invoke-DemoCompose @('ps','-a') }
        'Stop' { Invoke-DemoCompose @('stop') }
        'StopShipment1' { Invoke-DemoCompose @('stop','shipment-service') }
        'StartShipment1' { Invoke-DemoCompose @('start','shipment-service') }
    }
}
# No down, rm, prune, volume removal, database reset or global process termination.
