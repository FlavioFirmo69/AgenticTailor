$ErrorActionPreference='Stop'

$repoRoot=Split-Path -Parent $PSScriptRoot
$stageRoot=Join-Path $env:TEMP ('AgenticTailorInstallerPackage-'+[guid]::NewGuid().ToString('N'))
$verifyRoot=Join-Path $stageRoot 'verify'
$scriptsRoot=Join-Path $stageRoot 'scripts'
$assetRoot=Join-Path $stageRoot 'public\branding'
$outputRoot=Join-Path $repoRoot 'public\downloads'
$archiveTemp=Join-Path $env:TEMP ('AgenticTailorInstallerPackage-'+[guid]::NewGuid().ToString('N')+'.zip')
$outputArchive=Join-Path $outputRoot 'installer-prototype-test.zip'
$runtimeFiles=@(
 'company-access.mjs','company-brand.mjs','company-cad.mjs','company-home-client.js',
 'company-home-domain.mjs','company-home.css','company-home.mjs','company-local.mjs',
 'company-policy.mjs','company-setup.mjs','company-test-central.mjs','company-test-db.mjs',
 'company-test-remove.mjs','company-ticket.mjs','company-ui.mjs','company-wizard.mjs'
)

try{
 New-Item -ItemType Directory -Path $stageRoot,$scriptsRoot,$assetRoot -Force|Out-Null
 Copy-Item -LiteralPath (Join-Path $repoRoot 'package.json') -Destination $stageRoot
 Copy-Item -LiteralPath (Join-Path $repoRoot 'package-lock.json') -Destination $stageRoot
 Copy-Item -LiteralPath (Join-Path $repoRoot 'scripts\installer-test-README.txt') -Destination $stageRoot
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'company-installer-prototype.ps1') -Destination $scriptsRoot
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'company-test-start.ps1') -Destination $scriptsRoot
 foreach($file in $runtimeFiles){
  $source=Join-Path $PSScriptRoot $file
  if(!(Test-Path -LiteralPath $source)){throw "File runtime necessario mancante: $file"}
  Copy-Item -LiteralPath $source -Destination $scriptsRoot
 }
 Copy-Item -LiteralPath (Join-Path $repoRoot 'public\branding\cesare-strategy-navy.png') -Destination $assetRoot

 Compress-Archive -Path (Join-Path $stageRoot '*') -DestinationPath $archiveTemp -CompressionLevel Optimal
 Expand-Archive -LiteralPath $archiveTemp -DestinationPath $verifyRoot
 $required=@(
  'package.json','package-lock.json','installer-test-README.txt',
  'scripts\company-installer-prototype.ps1','scripts\company-test-start.ps1',
  'scripts\company-test-db.mjs','scripts\company-test-central.mjs','scripts\company-test-remove.mjs',
  'scripts\company-local.mjs','scripts\company-access.mjs',
  'public\branding\cesare-strategy-navy.png'
 )
 foreach($relativePath in $required){
  if(!(Test-Path -LiteralPath (Join-Path $verifyRoot $relativePath))){throw "File richiesto assente dal pacchetto: $relativePath"}
 }
 $forbidden=Get-ChildItem -LiteralPath $verifyRoot -Force -Recurse|Where-Object{
  $_.Name -match '^\.env($|\.)' -or $_.Name -in @('data','.vercel','node_modules','.npm-cache','company-provision.ps1') -or $_.Name -like '*.test.mjs'
 }
 if($forbidden){throw 'Il pacchetto contiene file non consentiti.'}

 New-Item -ItemType Directory -Path $outputRoot -Force|Out-Null
 Move-Item -LiteralPath $archiveTemp -Destination $outputArchive -Force
 $hash=(Get-FileHash -LiteralPath $outputArchive -Algorithm SHA256).Hash.ToLowerInvariant()
 $checksumPath=$outputArchive+'.sha256'
 [IO.File]::WriteAllText($checksumPath,($hash+'  installer-prototype-test.zip'+[Environment]::NewLine),[Text.UTF8Encoding]::new($false))
 Write-Output ('Pacchetto creato: '+$outputArchive)
 Write-Output ('SHA-256: '+$hash)
}finally{
 if(Test-Path -LiteralPath $stageRoot){Remove-Item -LiteralPath $stageRoot -Recurse -Force}
 if(Test-Path -LiteralPath $archiveTemp){Remove-Item -LiteralPath $archiveTemp -Force}
}
