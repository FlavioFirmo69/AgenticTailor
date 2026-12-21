$ErrorActionPreference='Stop'
if($PSVersionTable.PSEdition -eq 'Desktop'){Add-Type -AssemblyName System.Security}
$root=$PSScriptRoot
$profile=Get-Content -Raw -Encoding UTF8 (Join-Path $root 'profile.json') | ConvertFrom-Json
$url='http://127.0.0.1:'+$profile.port
function Read-LocalSecret($file){
 [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes((Join-Path $root $file)),$null,'CurrentUser'))
}
$node=Join-Path $root 'tools\node\node.exe'
$runtime=Join-Path $root 'runtime'
$script=Join-Path $runtime 'scripts\company-local.mjs'
if(!(Test-Path -LiteralPath (Join-Path $root 'registered'))){throw 'Completa la registrazione con Installa.cmd.'}
$listener=Get-NetTCPConnection -LocalPort $profile.port -State Listen -ErrorAction SilentlyContinue
if($listener){
 $owner=Get-CimInstance Win32_Process -Filter ('ProcessId='+@($listener)[0].OwningProcess)
 if($owner.ExecutablePath -ne $node -or !$owner.CommandLine.Contains($script)){throw 'Porta occupata da un altro programma.'}
}else{
 try{
  $env:COMPANY_INSTALL_ROOT=$root
  $env:COMPANY_DB=Read-LocalSecret 'database.dpapi'
  $env:COMPANY_KEY=Read-LocalSecret 'license.dpapi'
  $env:COMPANY_TEST_MODE='0'
  $proc=Start-Process -FilePath $node -ArgumentList @('"'+$script+'" '+$profile.n) -WindowStyle Hidden -WorkingDirectory $runtime -RedirectStandardError (Join-Path $root 'avvio.log') -PassThru
 }finally{Remove-Item Env:COMPANY_INSTALL_ROOT,Env:COMPANY_DB,Env:COMPANY_KEY,Env:COMPANY_TEST_MODE -ErrorAction SilentlyContinue}
 for($i=0;$i -lt 30;$i++){
  if($proc.HasExited){throw 'Avvio fallito. Consulta avvio.log.'}
  if(Get-NetTCPConnection -LocalPort $profile.port -OwningProcess $proc.Id -State Listen -ErrorAction SilentlyContinue){break}
  Start-Sleep -Milliseconds 500
 }
 if($i -eq 30){throw 'Avvio non confermato.'}
}
Start-Process -FilePath $url
