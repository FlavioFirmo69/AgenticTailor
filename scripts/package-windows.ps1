$ErrorActionPreference='Stop'
$repo=Split-Path -Parent $PSScriptRoot
$stage=Join-Path $repo ('data\package-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path "$stage\scripts","$stage\public\branding" | Out-Null
foreach($f in 'company-access.mjs','company-brand.mjs','company-cad.mjs','company-home-client.js','company-home-domain.mjs','company-home.css','company-home.mjs','company-local.mjs','company-policy.mjs','company-setup.mjs','company-ticket.mjs','company-ui.mjs','company-wizard.mjs','company-installer.ps1','company-launch.ps1','company-enroll.mjs'){
 Copy-Item -LiteralPath "$PSScriptRoot\$f" -Destination "$stage\scripts"
}
Copy-Item -LiteralPath "$repo\public\branding\cesare-strategy-navy.png" -Destination "$stage\public\branding"
Copy-Item -LiteralPath "$PSScriptRoot\installer-windows.cmd" -Destination "$stage\Installa.cmd"
Copy-Item -LiteralPath "$PSScriptRoot\installer-windows.txt" -Destination "$stage\LEGGIMI.txt"
Push-Location $repo
try{
 & node scripts/windows-dependencies.mjs $stage
 if($LASTEXITCODE){throw 'Dipendenze mancanti'}
 $archive=Join-Path $repo 'public\downloads\AgenticTailor-0.1.18-Windows.zip'
 Compress-Archive -Path "$stage\*" -DestinationPath $archive -Force
 Write-Output (Get-FileHash $archive).Hash
}finally{Pop-Location}
