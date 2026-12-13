[CmdletBinding()]
param([switch]$EnableLocalDemo, [switch]$VerifyFailover)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'Stack.ps1') -Action Status -EnableLocalDemo:$EnableLocalDemo
$gatewayId = docker ps -q --filter label=com.docker.compose.project=deego-professor-demo --filter label=com.docker.compose.service=api-gateway
if (-not $gatewayId) { throw 'The owned Gateway is not running.' }
$gateway = (docker inspect $gatewayId | ConvertFrom-Json)[0]
$binding = $gateway.HostConfig.PortBindings.'8080/tcp'
if ($binding.HostIp -ne '127.0.0.1' -or $binding.HostPort -ne '8080') { throw 'Expected Gateway binding is missing.' }
$base = 'http://127.0.0.1:8080'
$password = Read-Host 'Synthetic manager password entered during Seed.ps1' -AsSecureString
$plain = ([pscredential]::new('local-demo',$password)).GetNetworkCredential().Password
$script:headers = @{}
function Request([string]$Method, [string]$Path, $Body = $null, [int]$Expected = 200) {
    $argsRequest = @{Method=$Method; Uri="$base$Path"; Headers=$script:headers; TimeoutSec=15; SkipHttpErrorCheck=$true}
    if ($null -ne $Body) { $argsRequest.ContentType='application/json'; $argsRequest.Body=($Body | ConvertTo-Json -Depth 8) }
    $response = Invoke-WebRequest @argsRequest
    Write-Host "$Method $Path -> $([int]$response.StatusCode)"
    if ([int]$response.StatusCode -ne $Expected) { throw "Expected $Expected; response body omitted to avoid exposing credentials." }
    return $response
}
function Json($Response) { return $Response.Content | ConvertFrom-Json }
function RegisteredCopies([int]$Expected) {
    $registry = Invoke-RestMethod -Uri 'http://127.0.0.1:8848/nacos/v1/ns/instance/list?serviceName=shipment-service&healthyOnly=true' -TimeoutSec 10
    $hosts = @($registry.hosts | Where-Object { $_.healthy -and $_.enabled })
    if ($hosts.Count -ne $Expected) { throw "Nacos has $($hosts.Count) healthy shipment registrations; expected $Expected." }
    Write-Host "Nacos: $Expected healthy shipment registration(s)"
}
function ReadCopies([int]$ExpectedCount) {
    $seen = [Collections.Generic.HashSet[string]]::new()
    $baseline = $null
    for ($i=0; $i -lt 20; $i++) {
        $response = Request GET '/api/shipments?pickup=READY'
        $manifestKeys = (@(Json $response) | Sort-Object trackingNo | ForEach-Object { "$($_.id):$($_.trackingNo):$($_.status)" }) -join '|'
        if ($null -ne $baseline -and $baseline -ne $manifestKeys) { throw 'Shipment instances returned inconsistent data.' }
        $baseline = $manifestKeys
        if (-not $response.Headers.'X-Deego-Instance') { throw 'Gateway lost the instance header.' }
        $instance = [string]($response.Headers.'X-Deego-Instance' | Select-Object -First 1)
        if ($instance -notin @('professor-shipment-1','professor-shipment-2')) { throw 'Unexpected shipment identity.' }
        [void]$seen.Add($instance)
        Write-Host "Shipment read instance: $instance"
    }
    if ($seen.Count -ne $ExpectedCount) { throw "Observed $($seen.Count) identities; expected $ExpectedCount." }
    return $seen
}
Request GET '/actuator/health' | Out-Null
Request GET '/api/shipments' $null 401 | Out-Null
$script:headers = @{Authorization='Bearer invalid-local-test-token'}
Request GET '/api/shipments' $null 401 | Out-Null
$script:headers = @{}
try { $session = Json (Request POST '/api/auth/login' @{email='manager@professor.deego.test';password=$plain}) }
finally { $plain=$null }
$script:headers = @{Authorization="Bearer $($session.accessToken)"}
try {
    $manifest = @(Json (Request GET '/api/shipments'))
    $parcel = $manifest | Where-Object externalOrderNo -eq 'PROF-VERIFY-READWRITE' | Select-Object -First 1
    if (-not $parcel) {
        $parcel = Json (Request POST '/api/shipments' @{
            organizationId=$session.organizationId; branchId=$session.branchId; externalOrderNo='PROF-VERIFY-READWRITE';
            senderName='Fictional Verifier';senderAddress='1 Fictional Warehouse Way'; recipientName='Demo Verification';
            recipientPhone='000-000-0000';recipientAddress='2 Fictional Delivery Lane';warehouseId=900001
        })
    }
    Request GET '/api/shipments?pickup=READY' | Out-Null
    Request GET '/api/shipments?pickup=HELD' | Out-Null
    $filtered = @(Json (Request GET '/api/shipments?status=SORTED&search=PROF'))
    if (@($filtered | Where-Object status -ne 'SORTED').Count) { throw 'Status filter returned an unexpected state.' }
    Request GET '/api/shipments?status=INVALID' $null 400 | Out-Null
    Request GET "/api/shipments/$($parcel.trackingNo)" | Out-Null
    Request GET '/api/shipments/DG19000101-0000' $null 404 | Out-Null
    Request POST '/api/shipments' @{} 400 | Out-Null
    if ($parcel.status -eq 'CREATED') {
        Request PATCH "/api/shipments/$($parcel.trackingNo)/status" @{status='DELIVERED'} 400 | Out-Null
        Request POST '/api/warehouse/arrivals' @{trackingNo=$parcel.trackingNo;warehouseId=900001} | Out-Null
        Request POST '/api/warehouse/sorts' @{trackingNo=$parcel.trackingNo;warehouseId=900001;routeCode='PROF-VERIFY'} | Out-Null
    }
    Request GET "/api/tracking/$($parcel.trackingNo)" | Out-Null
    Request GET '/api/fleet/couriers' | Out-Null
    Request GET '/api/routes' | Out-Null
    Request GET '/api/routes/900001/map' | Out-Null
    Request GET '/api/fleet/delays/900001' | Out-Null
    Request GET '/api/ai/plans/900001' | Out-Null
    Request GET '/api/notifications?target=DG20261213-1006' | Out-Null
    Request GET '/api/analytics/days/2026-12-13' | Out-Null
    RegisteredCopies 2
    ReadCopies 2 | Out-Null
    if ($VerifyFailover) {
        try {
            & (Join-Path $PSScriptRoot 'Stack.ps1') -Action StopShipment1 -EnableLocalDemo
            # Allow Nacos and the gateway's existing discovery cache to converge.
            $ready=$false
            for ($i=0; $i -lt 15; $i++) {
                try { RegisteredCopies 1; $ready=$true; break } catch { Start-Sleep -Seconds 3 }
            }
            if (-not $ready) { throw 'Nacos did not remove the stopped instance.' }
            Start-Sleep -Seconds 5
            ReadCopies 1 | Out-Null
        } finally {
            & (Join-Path $PSScriptRoot 'Stack.ps1') -Action StartShipment1 -EnableLocalDemo
        }
        $ready=$false
        for ($i=0; $i -lt 30; $i++) {
            try { RegisteredCopies 2; $ready=$true; break } catch { Start-Sleep -Seconds 3 }
        }
        if (-not $ready) { throw 'Restarted instance did not register.' }
        ReadCopies 2 | Out-Null
    }
    $session = Json (Request POST '/api/auth/refresh' @{refreshToken=$session.refreshToken})
    $script:headers = @{Authorization="Bearer $($session.accessToken)"}
    Request POST '/api/auth/logout' @{refreshToken=$session.refreshToken} 204 | Out-Null
    Request GET '/api/shipments' $null 401 | Out-Null
    Write-Host 'Gateway checks completed. Approval/rejection and complete multi-tenant isolation require the additional cases in PROFESSOR_API_VERIFICATION.md.'
} finally { $script:headers=@{}; $session=$null }
