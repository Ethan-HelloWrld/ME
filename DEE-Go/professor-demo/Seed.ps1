[CmdletBinding()]
param([switch]$EnableLocalDemo, [datetime]$ServiceDate = '2026-12-13')
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'Stack.ps1') -Action Status -EnableLocalDemo:$EnableLocalDemo
$argsCompose = @('compose','--env-file',(Join-Path $PSScriptRoot 'local.defaults'),
    '--project-name','deego-professor-demo','--file',(Join-Path $PSScriptRoot 'compose.yml'),'--profile','professor-demo')
function ContainerFor([string]$Service) {
    $id = & docker @argsCompose ps -q $Service
    if ($LASTEXITCODE -ne 0 -or -not $id) { throw "Missing local demo service: $Service" }
    return $id
}
$mysql = ContainerFor 'mysql'
$container = (docker inspect $mysql | ConvertFrom-Json)[0]
if (-not ($container.Mounts | Where-Object { $_.Destination -eq '/var/lib/mysql' -and $_.Type -eq 'tmpfs' })) {
    throw 'Seeding requires the isolated RAM-backed MySQL, never an existing database.'
}
function Sql([string]$Text) {
    $result = $Text | & docker exec -i $mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -N -B'
    if ($LASTEXITCODE -ne 0) { throw 'Local fixture SQL failed; no successful seed is claimed.' }
    return $result
}
if ((Sql "SELECT marker FROM professor_demo_guard.ownership WHERE id=1;") -ne 'deego-professor-isolated-v1') {
    throw 'Database ownership marker is missing.'
}
if ([int](Sql 'SELECT seeded FROM professor_demo_guard.ownership WHERE id=1;') -eq 1) {
    Write-Host 'Fixture already loaded; no records, credentials, sessions or decisions were changed.'
    return
}
$gateway = (docker inspect (ContainerFor 'api-gateway') | ConvertFrom-Json)[0]
$binding = $gateway.HostConfig.PortBindings.'8080/tcp'
if (-not $gateway.State.Running -or $binding.HostIp -ne '127.0.0.1' -or $binding.HostPort -ne '8080') { throw 'Expected running local Gateway binding is missing.' }
$password = Read-Host 'Enter a synthetic local-demo password (6–72 characters)' -AsSecureString
$plain = ([pscredential]::new('local-demo', $password)).GetNetworkCredential().Password
if ($plain.Length -lt 6 -or $plain.Length -gt 72) { throw 'Password must contain 6–72 characters.' }
$count = [int](Sql "SELECT COUNT(*) FROM user_db.app_user WHERE email='manager@professor.deego.test';")
$endpoint = if ($count -eq 0) { 'register' } else { 'login' }
$body = @{email='manager@professor.deego.test'; password=$plain; fullName='Professor Demo Manager'; role='MANAGER'; organizationName='Fictional Professor Logistics'}
try {
    $session = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/auth/$endpoint" -ContentType 'application/json' -Body ($body | ConvertTo-Json)
} catch { throw 'Local demo account request failed. Check health and credentials; no token was printed.' }
finally { $plain = $null; $body = $null }
foreach ($field in @('userId','organizationId','branchId','teamId')) {
    if ([long]$session.$field -le 0) { throw "Account response lacks $field; no fixture was loaded." }
}
$manager = [long]$session.userId
$branch = [long]$session.branchId
$team = [long]$session.teamId
$day = $ServiceDate.ToString('yyyy-MM-dd')
$prefix = "SET @manager=$manager; SET @branch=$branch; SET @team=$team; SET @day='$day';"
try {
    Sql ($prefix + [Environment]::NewLine + (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'fixture.sql') -Raw)) | Out-Null
} finally {
    try {
        Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8080/api/auth/logout' -Headers @{Authorization="Bearer $($session.accessToken)"} -ContentType 'application/json' -Body (@{refreshToken=$session.refreshToken} | ConvertTo-Json) | Out-Null
    } finally { $session = $null }
}
Write-Host "Loaded fictional local fixture for $day. Repeating seed leaves existing records and decisions unchanged."
Write-Host 'Accounts: manager / warehouse / courier / shipper @professor.deego.test. They share your entered local-only password.'
# Never runs on application startup or a production Flyway path.
