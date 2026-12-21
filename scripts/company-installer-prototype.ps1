param([switch]$Uninstall)
$ErrorActionPreference='Stop'

$stateRoot=Join-Path $env:LOCALAPPDATA 'AgenticTailor\InstallerPrototype'
$recordsRoot=Join-Path $env:LOCALAPPDATA 'AgenticTailor\InstallerPrototype-Records'
$runtimeRoot=Join-Path $stateRoot 'runtime'
$secretRoot=Join-Path $stateRoot 'secrets'
$profileRoot=Join-Path $stateRoot 'InstallerTest'
$nodeRoot=Join-Path $stateRoot 'tools\node'
$serviceName='postgresql-x64-17'
$database='AgenticTailor_InstallerTest'
$appUser='at_installertest'
$installName='InstallerTest'
$registrationId=$null
$registrationFile=$null
if($PSVersionTable.PSEdition -eq 'Desktop'){Add-Type -AssemblyName System.Security}

function Test-Administrator{
 $identity=[Security.Principal.WindowsIdentity]::GetCurrent()
 $principal=[Security.Principal.WindowsPrincipal]::new($identity)
 return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function ConvertTo-PlainText([Security.SecureString]$value){
 $pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
 try{return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)}
 finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)}
}

function New-HexSecret([int]$length){
 $bytes=New-Object byte[] $length
 $generator=[Security.Cryptography.RandomNumberGenerator]::Create()
 try{$generator.GetBytes($bytes)}finally{$generator.Dispose()}
 return [BitConverter]::ToString($bytes).Replace('-','')
}

function Protect-Secret([string]$path,[string]$value){
 $bytes=[Text.Encoding]::UTF8.GetBytes($value)
 $protected=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,'CurrentUser')
 [IO.File]::WriteAllBytes($path,$protected)
}

function Write-JsonFile([string]$path,[object]$value){
 $json=ConvertTo-Json -InputObject $value -Depth 10
 [IO.File]::WriteAllText($path,$json,[Text.UTF8Encoding]::new($false))
}

function Read-ProtectedSecret([string]$path){
 $bytes=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($path),$null,'CurrentUser')
 return [Text.Encoding]::UTF8.GetString($bytes)
}

function Test-PortFree([int]$port){
 $listeners=@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
 if($listeners.Count){throw "La porta locale $port e' gia occupata; nessun processo e' stato modificato."}
}

function Save-Registration([string]$id,[string]$key,[string]$status){
 $sha=[Security.Cryptography.SHA256]::Create()
 try{$hash=$sha.ComputeHash([Text.Encoding]::ASCII.GetBytes($key))}finally{$sha.Dispose()}
 $record=@{
  id=$id;name='Installazione test locale';computerName=$env:COMPUTERNAME
  status=$status;keyHash=([BitConverter]::ToString($hash).Replace('-','').ToLowerInvariant())
  createdAt=[DateTime]::UtcNow.ToString('o')
 }
 $script:registrationFile=Join-Path $recordsRoot ($id+'.json')
 Write-JsonFile $script:registrationFile $record
}

function Stop-OwnedNode([int]$processId,[string]$scriptPath,[string]$requiredArgument){
 if(!$processId){return}
 $process=Get-CimInstance Win32_Process -Filter "ProcessId=$processId" -ErrorAction SilentlyContinue
 if(!$process){return}
 if($process.Name -ne 'node.exe' -or
  $process.CommandLine.IndexOf($scriptPath,[StringComparison]::OrdinalIgnoreCase) -lt 0 -or
  ($requiredArgument -and $process.CommandLine.IndexOf($requiredArgument,[StringComparison]::OrdinalIgnoreCase) -lt 0)){
  throw 'Il PID registrato non corrisponde al processo del prototipo; non è stato terminato.'
 }
 Stop-Process -Id $processId -Force
}

function Invoke-Uninstall{
 if(!(Test-Administrator)){throw 'Eseguire la rimozione in una console amministrativa.'}
 if(!(Test-Path -LiteralPath $stateRoot)){
  Write-Output 'Nessuna installazione di test da rimuovere.'
  return
 }
 if((Read-Host 'Per confermare la rimozione del prototipo, digitare RIMUOVI INSTALLERTEST') -cne 'RIMUOVI INSTALLERTEST'){
  throw 'Rimozione annullata.'
 }
 $fullRoot=[IO.Path]::GetFullPath($stateRoot).TrimEnd('\')
 $expectedRoot=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'AgenticTailor\InstallerPrototype')).TrimEnd('\')
 if($fullRoot -ne $expectedRoot){throw 'Percorso di installazione test non riconosciuto.'}
 $manifestPath=Join-Path $stateRoot 'manifest.json'
 if(!(Test-Path -LiteralPath $manifestPath)){throw 'Manifesto test assente: rimozione automatica bloccata.'}
 $manifest=Get-Content -Raw -LiteralPath $manifestPath|ConvertFrom-Json
 if($manifest.kind -ne 'local-installer-prototype'){throw 'Il percorso non appartiene al prototipo.'}
 $registrationId=[string]$manifest.id
 if($registrationId -notmatch '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'){
  throw 'Identificativo del prototipo non valido.'
 }
 $registrationFile=Join-Path $recordsRoot ($registrationId+'.json')
 if(!(Test-Path -LiteralPath $registrationFile)){throw 'Registro locale test assente; rimozione automatica bloccata.'}
 if(!$manifest.dbProvisionAttempted){
  $record=Get-Content -Raw -LiteralPath $registrationFile|ConvertFrom-Json
  if($record.id -ne $registrationId -or $record.status -notin @('pending','inactive') -or
   $record.keyHash -notmatch '^[0-9a-f]{64}$'){throw 'Registro locale test incoerente.'}
  $record.status='inactive'
  $record.updatedAt=[DateTime]::UtcNow.ToString('o')
  Write-JsonFile $registrationFile $record
  Remove-Item -LiteralPath $stateRoot -Recurse -Force
  Write-Output ('Preparazione incompleta rimossa; nessun database è stato creato. Registro locale inattivo: '+$registrationFile)
  return
 }
 $statePath=Join-Path $stateRoot 'processes.json'
 $processes=if(Test-Path -LiteralPath $statePath){Get-Content -Raw -LiteralPath $statePath|ConvertFrom-Json}else{@{}}
 $centralScript=Join-Path $runtimeRoot 'scripts\company-test-central.mjs'
 $localScript=Join-Path $runtimeRoot 'scripts\company-local.mjs'
 $node=Join-Path $nodeRoot 'node.exe'
 $keyFile=Join-Path $secretRoot 'license.dpapi'
 if(!(Test-Path -LiteralPath $registrationFile) -or !(Test-Path -LiteralPath $keyFile) -or !(Test-Path -LiteralPath $node)){
  throw 'Dati necessari per disattivare il registro locale mancanti; nessun database è stato rimosso.'
 }
 $key=Read-ProtectedSecret $keyFile
 $centralPid=0
 $listeners=@(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 4320 -State Listen -ErrorAction SilentlyContinue)
 if($listeners.Count){
  $centralPid=[int]($listeners|Select-Object -First 1 -ExpandProperty OwningProcess)
  $process=Get-CimInstance Win32_Process -Filter "ProcessId=$centralPid"
  if($process.Name -ne 'node.exe' -or $process.CommandLine.IndexOf($centralScript,[StringComparison]::OrdinalIgnoreCase) -lt 0){
   throw 'La porta del registro test è occupata da un processo diverso.'
  }
 }else{
  $environment=@{
   COMPANY_TEST_STATE=$registrationFile;COMPANY_INSTALLATION_ID=$registrationId
   COMPANY_KEY=$key;COMPANY_TEST_PORT='4320'
  }
  $previous=@{}
  foreach($keyName in $environment.Keys){
   $previous[$keyName]=[Environment]::GetEnvironmentVariable($keyName,'Process')
   [Environment]::SetEnvironmentVariable($keyName,[string]$environment[$keyName],'Process')
  }
  try{
   $proc=Start-Process -FilePath $node -ArgumentList ('"'+$centralScript+'"') -WorkingDirectory $runtimeRoot `
    -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $stateRoot 'test-central.out.log') `
    -RedirectStandardError (Join-Path $stateRoot 'test-central.err.log')
   $centralPid=$proc.Id
  }finally{
   foreach($keyName in $environment.Keys){[Environment]::SetEnvironmentVariable($keyName,$previous[$keyName],'Process')}
  }
 }
 $ready=$false
 for($attempt=0;$attempt -lt 30;$attempt++){
  try{$null=Invoke-RestMethod -Uri 'http://127.0.0.1:4320/health' -TimeoutSec 2;$ready=$true;break}
  catch{Start-Sleep -Seconds 1}
 }
 if(!$ready){throw 'Registro test locale non disponibile: la rimozione si ferma prima di cancellare il database.'}
 $deactivated=Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:4320/api/installations/deactivate' `
  -Headers @{Authorization='Bearer '+$key} -ContentType 'application/json' `
  -Body (@{id=$registrationId}|ConvertTo-Json -Compress) -TimeoutSec 5
 if($deactivated.status -ne 'inactive'){throw 'Il registro test non ha confermato lo stato inattivo.'}

 $appPid=[int]$processes.application
 if(!$appPid){
  $appListeners=@(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 4313 -State Listen -ErrorAction SilentlyContinue)
  if($appListeners.Count){
   $candidate=[int]($appListeners|Select-Object -First 1 -ExpandProperty OwningProcess)
   $appProcess=Get-CimInstance Win32_Process -Filter "ProcessId=$candidate"
   if($appProcess.Name -ne 'node.exe' -or
    $appProcess.CommandLine.IndexOf($localScript,[StringComparison]::OrdinalIgnoreCase) -lt 0 -or
    $appProcess.CommandLine.IndexOf($installName,[StringComparison]::OrdinalIgnoreCase) -lt 0){
    throw 'La porta locale e'' occupata da un processo diverso.'
   }
   $appPid=$candidate
  }
 }
 Stop-OwnedNode $appPid $localScript $installName
 Stop-OwnedNode $centralPid $centralScript ''
 $service=Get-Service -Name $serviceName -ErrorAction SilentlyContinue
 if($service){
  $pgPassword=ConvertTo-PlainText (Read-Host 'Password del superuser PostgreSQL locale' -AsSecureString)
  $env:POSTGRES_ADMIN_PASSWORD=$pgPassword
  try{
   & $node (Join-Path $runtimeRoot 'scripts\company-test-remove.mjs')
   if($LASTEXITCODE -ne 0){throw 'Rimozione del database test non riuscita.'}
  }finally{
   Remove-Item Env:POSTGRES_ADMIN_PASSWORD -ErrorAction SilentlyContinue
   $pgPassword=$null
  }
 }
 $finalState=Get-Content -Raw -LiteralPath $registrationFile|ConvertFrom-Json
 if($finalState.status -ne 'inactive'){throw 'Verifica finale dello stato inattivo non riuscita.'}
 Remove-Item -LiteralPath $stateRoot -Recurse -Force
 Write-Output ('Prototipo rimosso; PostgreSQL è stato lasciato installato. Registro locale inattivo: '+$registrationFile)
}

if($Uninstall){
 Invoke-Uninstall
 exit 0
}

if($PSVersionTable.PSVersion -lt [version]'5.1'){throw 'Usa PowerShell 5.1 o successivo.'}
if(!(Test-Administrator)){throw 'Avvia PowerShell come amministratore dallo stesso account Windows che usera il test.'}
if(Test-Path -LiteralPath $stateRoot){throw 'Esiste già un prototipo. Usa -Uninstall prima di una nuova prova.'}
foreach($port in @(4313,4320)){Test-PortFree $port}
if((Read-Host 'Per avviare l''installazione isolata di test, digitare INSTALLERTEST') -cne 'INSTALLERTEST'){
 throw 'Installazione annullata.'
}

$email=(Read-Host 'Email da usare solo per l account locale di test').Trim().ToLowerInvariant()
if($email.Length -gt 254 -or $email -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$'){throw 'Email di test non valida.'}
$first=Read-Host 'Password locale temporanea di test (minimo 12 caratteri)' -AsSecureString
$second=Read-Host 'Ripeti la password locale di test' -AsSecureString
$loginPassword=ConvertTo-PlainText $first
if($loginPassword.Length -lt 12 -or $loginPassword.Length -gt 256 -or $loginPassword -cne (ConvertTo-PlainText $second)){
 throw 'Le password di test non coincidono o non rispettano la lunghezza richiesta.'
}

$existingServices=@(Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue)
$postgres=Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if(!$postgres -and $existingServices.Count){throw 'Rilevata un''altra installazione PostgreSQL: il prototipo non la modifica.'}

$tempRoot=Join-Path $env:TEMP ('AgenticTailorInstaller-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempRoot|Out-Null
$nodeVersion='22.24.0'
$nodeHash='4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
$postgresHash='26f260324a9e78330f8d7b2d5cac2e2aab32c6662cf38a9f11bb78f1e20315e2'
$id=[guid]::NewGuid().ToString()
$key=New-HexSecret 32
$dbPassword=New-HexSecret 32
$nodeArchive=Join-Path $tempRoot ('node-v'+$nodeVersion+'-win-x64.zip')
$postgresInstaller=Join-Path $tempRoot 'postgresql-17.12-4-windows-x64.exe'

try{
 $nodeUrl="https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip"
 Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeArchive
 if((Get-FileHash -LiteralPath $nodeArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $nodeHash){
  throw 'Hash del pacchetto Node.js non valido.'
 }
 $extractRoot=Join-Path $tempRoot 'node'
 Expand-Archive -LiteralPath $nodeArchive -DestinationPath $extractRoot
 $nodeSource=Join-Path $extractRoot ('node-v'+$nodeVersion+'-win-x64')
 if(!(Test-Path -LiteralPath (Join-Path $nodeSource 'node.exe'))){throw 'Runtime Node.js incompleto.'}

 if(!$postgres){
  $listener=@(Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue)
  if($listener.Count){throw 'La porta 5432 e'' occupata; PostgreSQL non verra installato.'}
  Invoke-WebRequest -Uri 'https://get.enterprisedb.com/postgresql/postgresql-17.12-4-windows-x64.exe' -OutFile $postgresInstaller
  if((Get-FileHash -LiteralPath $postgresInstaller -Algorithm SHA256).Hash.ToLowerInvariant() -ne $postgresHash){
   throw 'Hash dell installer PostgreSQL non valido.'
  }
  $signature=Get-AuthenticodeSignature -LiteralPath $postgresInstaller
  if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'EnterpriseDB'){
   throw 'Firma Authenticode dell installer PostgreSQL non valida.'
  }
  Write-Output 'Si aprira l installer ufficiale EDB. Mantieni PostgreSQL 17, percorso predefinito e porta 5432; scegli una password per postgres e annotala per la rimozione.'
  $setup=Start-Process -FilePath $postgresInstaller -Wait -PassThru
  $postgres=Get-Service -Name $serviceName -ErrorAction SilentlyContinue
  if(!$postgres){throw 'Installer PostgreSQL annullato o incompleto.'}
 }
 if($postgres.Status -ne 'Running'){Start-Service -Name $serviceName; $postgres.WaitForStatus('Running',[TimeSpan]::FromSeconds(60))}
 $pgBin='C:\Program Files\PostgreSQL\17\bin'
 if(!(Test-Path -LiteralPath (Join-Path $pgBin 'pg_isready.exe'))){throw 'Strumenti PostgreSQL 17 non trovati nel percorso predefinito.'}

 New-Item -ItemType Directory -Path $stateRoot,$recordsRoot,$secretRoot,$profileRoot,$runtimeRoot,(Join-Path $stateRoot 'logs'),$nodeRoot -Force|Out-Null
 $manifest=@{kind='local-installer-prototype';id=$id;createdAt=[DateTime]::UtcNow.ToString('o');dbProvisionAttempted=$false}
 $manifest|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $stateRoot 'manifest.json') -Encoding utf8
 Save-Registration $id $key 'pending'
 Protect-Secret (Join-Path $secretRoot 'license.dpapi') $key
 Protect-Secret (Join-Path $secretRoot 'database.dpapi') $dbPassword
 Copy-Item -Path (Join-Path $nodeSource '*') -Destination $nodeRoot -Recurse -Force
 $repoRoot=Split-Path -Parent $PSScriptRoot
 Copy-Item -LiteralPath (Join-Path $repoRoot 'package.json') -Destination (Join-Path $runtimeRoot 'package.json')
 Copy-Item -LiteralPath (Join-Path $repoRoot 'package-lock.json') -Destination (Join-Path $runtimeRoot 'package-lock.json')
 $runtimeScripts=Join-Path $runtimeRoot 'scripts'
 New-Item -ItemType Directory -Path $runtimeScripts,(Join-Path $runtimeRoot 'public\branding') -Force|Out-Null
 $runtimeFiles=@(
  'company-access.mjs','company-brand.mjs','company-cad.mjs','company-home-client.js',
  'company-home-domain.mjs','company-home.css','company-home.mjs','company-local.mjs',
  'company-policy.mjs','company-setup.mjs','company-test-central.mjs','company-test-db.mjs',
  'company-test-remove.mjs','company-ticket.mjs','company-ui.mjs','company-wizard.mjs'
 )
 foreach($file in $runtimeFiles){
  $source=Join-Path $PSScriptRoot $file
  if(!(Test-Path -LiteralPath $source)){throw "File runtime necessario mancante: $file"}
  Copy-Item -LiteralPath $source -Destination $runtimeScripts -Force
 }
 Copy-Item -LiteralPath (Join-Path $repoRoot 'public\branding\cesare-strategy-navy.png') `
  -Destination (Join-Path $runtimeRoot 'public\branding\cesare-strategy-navy.png')
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'company-test-start.ps1') -Destination (Join-Path $stateRoot 'Avvia-Test.ps1')
 $profile=@{n=$installName;id=$id;user=$appUser;database=$database;port=4313}
 Write-JsonFile (Join-Path $profileRoot 'profile.json') $profile
 $originalPath=$env:PATH
 $env:PATH=$nodeRoot+';'+$pgBin+';'+$env:PATH
 Push-Location $runtimeRoot
 try{
  & (Join-Path $nodeRoot 'npm.cmd') ci --omit=dev --no-audit --no-fund
  if($LASTEXITCODE -ne 0){throw 'Installazione dipendenze runtime non riuscita.'}
 }finally{
  Pop-Location
  $env:PATH=$originalPath
 }
 $manifest.dbProvisionAttempted=$true
 $manifest|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $stateRoot 'manifest.json') -Encoding utf8
 $env:POSTGRES_ADMIN_PASSWORD=ConvertTo-PlainText (Read-Host 'Password del superuser postgres impostata nell installer EDB' -AsSecureString)
 $env:COMPANY_DB_PASSWORD=$dbPassword
 $env:COMPANY_KEY=$key
 $env:COMPANY_INSTALLATION_ID=$id
 $env:COMPANY_TEST_EMAIL=$email
 $env:COMPANY_TEST_PASSWORD=$loginPassword
 try{
  & (Join-Path $nodeRoot 'node.exe') (Join-Path $runtimeScripts 'company-test-db.mjs')
  if($LASTEXITCODE -ne 0){throw 'Creazione del database locale non riuscita.'}
 }finally{
  Remove-Item Env:POSTGRES_ADMIN_PASSWORD,Env:COMPANY_DB_PASSWORD,Env:COMPANY_KEY,Env:COMPANY_INSTALLATION_ID,Env:COMPANY_TEST_EMAIL,Env:COMPANY_TEST_PASSWORD -ErrorAction SilentlyContinue
 }
 & (Join-Path $PSScriptRoot 'company-test-start.ps1')
 if($LASTEXITCODE -ne 0){throw 'Avvio del prototipo locale non riuscito.'}
 Write-Output ('Login locale di test: '+$email+'. La password è quella immessa e non è stata salvata in chiaro.')
 Write-Output 'Registro centrale simulato solo su localhost: nessuna chiamata a Vercel o a Supabase.'
 Write-Output 'Per rimuovere app e database test, esegui questo script con -Uninstall. PostgreSQL resterà installato.'
}finally{
 Remove-Item Env:POSTGRES_ADMIN_PASSWORD,Env:COMPANY_DB_PASSWORD,Env:COMPANY_KEY,Env:COMPANY_INSTALLATION_ID,Env:COMPANY_TEST_EMAIL,Env:COMPANY_TEST_PASSWORD -ErrorAction SilentlyContinue
 $loginPassword=$null;$key=$null;$dbPassword=$null
 if(Test-Path -LiteralPath $tempRoot){Remove-Item -LiteralPath $tempRoot -Recurse -Force}
}
