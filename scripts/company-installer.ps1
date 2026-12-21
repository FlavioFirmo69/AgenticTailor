$ErrorActionPreference='Stop'
if($PSVersionTable.PSEdition -eq 'Desktop'){Add-Type -AssemblyName System.Security}
$root=Join-Path $env:LOCALAPPDATA 'AgenticTailor\Azienda'
$runtime=Join-Path $root 'runtime'
$nodeRoot=Join-Path $root 'tools\node'
$node=Join-Path $nodeRoot 'node.exe'
$profileFile=Join-Path $root 'profile.json'
$serviceName='postgresql-x64-17'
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

function Get-CompanyPort {
 foreach($candidate in 4313..4399){
  $loop=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$candidate)
  try{$loop.ExclusiveAddressUse=$true;$loop.Start();return $candidate}
  catch [Net.Sockets.SocketException]{continue}
  finally{$loop.Stop()}
 }
 throw 'Nessuna porta disponibile fra 4313 e 4399.'
}


if(!(Test-Path -LiteralPath $profileFile)){
 if(!(Test-Administrator)){throw 'Avvia Installa.cmd come amministratore con il tuo account Windows.'}
 if(Test-Path -LiteralPath $root){throw 'Cartella esistente senza profilo. Nessun file sovrascritto.'}
 $port=Get-CompanyPort
 $name=(Read-Host 'Ragione sociale della nuova azienda').Trim()
 if(!$name -or $name.Length -gt 120 -or $name -match '[\x00-\x1f]'){throw 'Nome non valido.'}
 $id=[guid]::NewGuid().ToString()
 $n='AT_'+$id.Replace('-','').Substring(0,12)
 $profile=@{id=$id;n=$n;name=$name;database="AgenticTailor_$n";user=('at_'+$n.ToLowerInvariant());port=$port}
 if((Read-Host "Creare $name su questo PC e registrarla su Vercel? Digita INSTALLA") -cne 'INSTALLA'){throw 'Annullato'}
$existingServices=@(Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue)
$postgres=Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if(!$postgres -and $existingServices.Count){throw 'Rilevata un''altra installazione PostgreSQL: il programma non la modifica.'}

$tempRoot=Join-Path $env:TEMP ('AgenticTailorInstaller-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempRoot|Out-Null
$nodeVersion='22.24.0'
$nodeHash='4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
$postgresHash='26f260324a9e78330f8d7b2d5cac2e2aab32c6662cf38a9f11bb78f1e20315e2'

$key=New-HexSecret 32
$dbPassword=New-HexSecret 32
$nodeArchive=Join-Path $tempRoot ('node-v'+$nodeVersion+'-win-x64.zip')
$postgresInstaller=Join-Path $tempRoot 'postgresql-17.12-4-windows-x64.exe'

try{
 $nodeUrl="https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip"
 Invoke-WebRequest -UseBasicParsing -Uri $nodeUrl -OutFile $nodeArchive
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
  Invoke-WebRequest -UseBasicParsing -Uri 'https://get.enterprisedb.com/postgresql/postgresql-17.12-4-windows-x64.exe' -OutFile $postgresInstaller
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


 $source=Split-Path -Parent $PSScriptRoot
 $stage=Join-Path $tempRoot 'runtime'
 New-Item -ItemType Directory -Path $stage | Out-Null
 foreach($file in 'package.json','package-lock.json','scripts','public'){Copy-Item -LiteralPath (Join-Path $source $file) -Destination $stage -Recurse}
 $oldPath=$env:PATH
 Push-Location $stage
 try{
  $env:PATH=$nodeSource+';'+$oldPath
  & (Join-Path $nodeSource 'npm.cmd') ci --omit=dev --ignore-scripts --no-audit --no-fund
  if($LASTEXITCODE -ne 0){throw 'Installazione dipendenze fallita.'}
  & (Join-Path $nodeSource 'node.exe') --input-type=module -e "import './scripts/company-ui.mjs';import 'pg'"
  if($LASTEXITCODE -ne 0){throw 'Runtime non valido.'}
 }finally{Pop-Location;$env:PATH=$oldPath}
 New-Item -ItemType Directory -Path $root | Out-Null
 New-Item -ItemType Directory -Path (Join-Path $root 'tools'),(Join-Path $root $n) | Out-Null
 Copy-Item -LiteralPath $nodeSource -Destination $nodeRoot -Recurse
 Copy-Item -LiteralPath $stage -Destination $runtime -Recurse
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'company-launch.ps1') -Destination (Join-Path $root 'Avvia.ps1')
 Protect-Secret (Join-Path $root 'license.dpapi') $key
 Protect-Secret (Join-Path $root 'database.dpapi') $dbPassword
 Write-JsonFile (Join-Path $root "$n\profile.json") $profile
 Write-JsonFile $profileFile $profile
 }finally{
  if($tempRoot -and (Split-Path -Parent $tempRoot) -eq $env:TEMP.TrimEnd('\') -and (Split-Path -Leaf $tempRoot) -match '^AgenticTailorInstaller-[0-9a-f]{32}$'){
   Remove-Item -LiteralPath $tempRoot -Recurse -Force
  }
 }
}
$profile=Get-Content -Raw -Encoding UTF8 $profileFile | ConvertFrom-Json
$module=Join-Path $runtime 'scripts\company-enroll.mjs'
if(!(Test-Path -LiteralPath (Join-Path $root 'registered'))){
 try{
  $env:COMPANY_DB=Read-ProtectedSecret (Join-Path $root 'database.dpapi')
  $env:COMPANY_KEY=Read-ProtectedSecret (Join-Path $root 'license.dpapi')
  if(!(Test-Path -LiteralPath (Join-Path $root 'initialized'))){
   $env:POSTGRES_ADMIN_PASSWORD=ConvertTo-PlainText (Read-Host 'Password di postgres locale' -AsSecureString)
   & $node $module $profileFile init
   Remove-Item Env:POSTGRES_ADMIN_PASSWORD -ErrorAction SilentlyContinue
   if($LASTEXITCODE -ne 0){throw 'Database non inizializzato.'}
   New-Item -ItemType File -Path (Join-Path $root 'initialized') | Out-Null
  }
  Write-Host ('Azienda: '+$profile.name+' - PC: '+$env:COMPUTERNAME)
  Write-Host 'Genera il codice in https://agentic-tailor.vercel.app/commerciale > Installa su Windows'
  $env:COMPANY_REGISTRATION_CODE=(ConvertTo-PlainText (Read-Host 'Codice di registrazione' -AsSecureString)).Trim().ToUpperInvariant()
  & $node $module $profileFile register
  if($LASTEXITCODE -ne 0){throw 'Riapri Installa.cmd per riprovare con lo stesso profilo.'}
  New-Item -ItemType File -Path (Join-Path $root 'registered') | Out-Null
 }finally{
  Remove-Item Env:COMPANY_DB,Env:COMPANY_KEY,Env:POSTGRES_ADMIN_PASSWORD,Env:COMPANY_REGISTRATION_CODE -ErrorAction SilentlyContinue
 }
}
$shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Agentic Tailor - Azienda.lnk'))
$shortcut.TargetPath="$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$shortcut.Arguments='-NoProfile -ExecutionPolicy RemoteSigned -File "'+(Join-Path $root 'Avvia.ps1')+'"'
$shortcut.WorkingDirectory=$root
$shortcut.Save()
& (Join-Path $root 'Avvia.ps1')