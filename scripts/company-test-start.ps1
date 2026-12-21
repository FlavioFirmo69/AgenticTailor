$ErrorActionPreference='Stop'
if($PSVersionTable.PSEdition -eq 'Desktop'){Add-Type -AssemblyName System.Security}
$root=Join-Path $env:LOCALAPPDATA 'AgenticTailor\InstallerPrototype'
$profilePath=Join-Path $root 'InstallerTest\profile.json'
$secrets=Join-Path $root 'secrets'
$runtime=Join-Path $root 'runtime'
$processFile=Join-Path $root 'processes.json'
$node=Join-Path $root 'tools\node\node.exe'
$testCentral=Join-Path $runtime 'scripts\company-test-central.mjs'
$localApp=Join-Path $runtime 'scripts\company-local.mjs'
$registrationRoot=Join-Path $env:LOCALAPPDATA 'AgenticTailor\InstallerPrototype-Records'

if(!(Test-Path -LiteralPath $profilePath) -or !(Test-Path -LiteralPath $node)){
 throw 'Profilo del prototipo non trovato. Usa prima l installer di test.'
}
$profile=Get-Content -Raw -LiteralPath $profilePath|ConvertFrom-Json
$id=[string]$profile.id
$stateFile=Join-Path $registrationRoot ($id+'.json')
if(!(Test-Path -LiteralPath $stateFile)){throw 'Registro locale di test non trovato.'}
$key=[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect(
 [IO.File]::ReadAllBytes((Join-Path $secrets 'license.dpapi')),$null,'CurrentUser'))
$dbPassword=[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect(
 [IO.File]::ReadAllBytes((Join-Path $secrets 'database.dpapi')),$null,'CurrentUser'))
$nodeVersion=& $node --version
if($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v22\.'){throw 'Runtime Node.js di test non valido.'}

function Get-OwnedNodeProcess([int]$port,[string]$scriptPath,[string]$name){
 $listeners=@(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
 if(!$listeners.Count){return $null}
 $ids=@($listeners|Select-Object -ExpandProperty OwningProcess -Unique)
 if($ids.Count -ne 1){throw "La porta locale $port è occupata."}
 $process=Get-CimInstance Win32_Process -Filter "ProcessId=$($ids[0])"
 if($process.Name -ne 'node.exe' -or
  $process.CommandLine.IndexOf($scriptPath,[StringComparison]::OrdinalIgnoreCase) -lt 0 -or
  ($name -and $process.CommandLine.IndexOf($name,[StringComparison]::OrdinalIgnoreCase) -lt 0)){
  throw "La porta locale $port è occupata da un processo diverso."
 }
 return [int]$ids[0]
}

function Start-NodeProcess([string]$scriptPath,[string[]]$arguments,[hashtable]$environment,[string]$logPrefix){
 $previous=@{}
 foreach($keyName in $environment.Keys){
  $previous[$keyName]=[Environment]::GetEnvironmentVariable($keyName,'Process')
  [Environment]::SetEnvironmentVariable($keyName,[string]$environment[$keyName],'Process')
 }
 try{
  return Start-Process -FilePath $node -ArgumentList (@('"'+$scriptPath+'"')+$arguments) `
   -WorkingDirectory $runtime -WindowStyle Hidden -PassThru `
   -RedirectStandardOutput (Join-Path $root ($logPrefix+'.out.log')) `
   -RedirectStandardError (Join-Path $root ($logPrefix+'.err.log'))
 }finally{
  foreach($keyName in $environment.Keys){
   [Environment]::SetEnvironmentVariable($keyName,$previous[$keyName],'Process')
  }
 }
}

$centralPid=Get-OwnedNodeProcess 4320 $testCentral ''
if(!$centralPid){
 $central=Start-NodeProcess $testCentral @() @{
  COMPANY_TEST_STATE=$stateFile;COMPANY_INSTALLATION_ID=$id;COMPANY_KEY=$key;COMPANY_TEST_PORT='4320'
 } 'test-central'
 $centralPid=$central.Id
}
$centralReady=$false
for($attempt=0;$attempt -lt 30;$attempt++){
 try{$null=Invoke-RestMethod -Uri 'http://127.0.0.1:4320/health' -TimeoutSec 2;$centralReady=$true;break}
 catch{Start-Sleep -Seconds 1}
}
if(!$centralReady){throw 'Il servizio centrale simulato non si è avviato. Consultare test-central.err.log.'}

$activate=Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:4320/api/installations/activate' `
 -Headers @{Authorization='Bearer '+$key} -ContentType 'application/json' `
 -Body (@{id=$id}|ConvertTo-Json -Compress) -TimeoutSec 5
if($activate.status -ne 'active'){throw 'Installazione di test non attivata.'}

$appPid=Get-OwnedNodeProcess 4313 $localApp 'InstallerTest'
if(!$appPid){
 $app=Start-NodeProcess $localApp @('InstallerTest') @{
  COMPANY_INSTALL_ROOT=$root;COMPANY_TEST_MODE='1';
  COMPANY_LICENSE_URL='http://127.0.0.1:4320/api/license/check';
  COMPANY_DB=$dbPassword;COMPANY_KEY=$key
 } 'company-local'
 $appPid=$app.Id
}
$appReady=$false
for($attempt=0;$attempt -lt 30;$attempt++){
 try{$null=Invoke-WebRequest -Uri 'http://127.0.0.1:4313/' -TimeoutSec 2;$appReady=$true;break}
 catch{Start-Sleep -Seconds 1}
}
if(!$appReady){throw 'L app locale non si e avviata. Consultare company-local.err.log.'}

@{central=$centralPid;application=$appPid}|ConvertTo-Json|Set-Content -LiteralPath $processFile -Encoding utf8
Write-Output 'Prototipo locale attivo: http://127.0.0.1:4313/'
