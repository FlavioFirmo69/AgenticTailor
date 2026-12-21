param([switch]$EngineOnly)
$ErrorActionPreference='Stop'
$repo=(Resolve-Path "$PSScriptRoot\..\..").Path
$base=Join-Path $repo 'data\build-021'
$runtime=Join-Path $base ('runtime-'+[guid]::NewGuid().ToString('N'))
$package=Join-Path $base 'runtime.zip'
$target=Join-Path $repo 'public\downloads\AgenticTailor-Setup-0.1.21.exe'
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
Push-Location $repo
try{
 New-Item -ItemType Directory -Force "$runtime\scripts","$runtime\public\branding"|Out-Null
 foreach($file in 'company-access.mjs','company-brand.mjs','company-cad.mjs','company-release.mjs','company-provision-cad.mjs','company-home-client.js','company-home-domain.mjs','company-home.css','company-home.mjs','company-local.mjs','company-policy.mjs','company-setup.mjs','company-ticket.mjs','company-ui.mjs','company-wizard.mjs','company-enroll.mjs'){
  Copy-Item -LiteralPath "scripts\$file" -Destination "$runtime\scripts"
 }
 $brand="$repo\public\branding\cesare-strategy-navy.png"
 Copy-Item -LiteralPath $brand -Destination "$runtime\public\branding"
 node scripts/windows-dependencies.mjs $runtime
 if($LASTEXITCODE){throw 'Manifesto dipendenze'}
 Push-Location $runtime
 try{
  npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund
  if($LASTEXITCODE){throw 'Dipendenze'}
  node --input-type=module -e "import './scripts/company-ui.mjs';import 'pg'"
  if($LASTEXITCODE){throw 'Moduli non disponibili'}
 }finally{Pop-Location}
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 if(Test-Path $package){$package=Join-Path $base ('runtime-'+[guid]::NewGuid().ToString('N')+'.zip')}
 [IO.Compression.ZipFile]::CreateFromDirectory($runtime,$package)
 $flags=@('/nologo','/platform:x64','/optimize+','/codepage:65001','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:System.Security.dll','/r:System.Web.Extensions.dll','/r:Microsoft.CSharp.dll',"/resource:$package,runtime.zip")
 if($EngineOnly){
  & $compiler @flags /target:library "/out:$base\Engine.dll" scripts\windows\Engine.cs
 }else{
  Add-Type -AssemblyName System.Drawing
  $img=[Drawing.Bitmap]::new($brand)
  $square=$img.Clone([Drawing.Rectangle]::new(0,0,$img.Height,$img.Height),[Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bitmap=[Drawing.Bitmap]::new(64,64)
  $graphics=[Drawing.Graphics]::FromImage($bitmap)
  $graphics.Clear([Drawing.Color]::White)
  $graphics.DrawImage($square,0,0,64,64)
  $icon=[Drawing.Icon]::FromHandle($bitmap.GetHicon())
  $stream=[IO.File]::Create("$base\logo.ico")
  try{$icon.Save($stream)}finally{$stream.Dispose();$icon.Dispose();$graphics.Dispose();$bitmap.Dispose();$square.Dispose();$img.Dispose()}
  & $compiler @flags "/win32icon:$base\logo.ico" /target:winexe "/out:$target" "/resource:$brand,brand.png" /r:System.Windows.Forms.dll /r:System.Drawing.dll /win32manifest:scripts\windows\setup.manifest scripts\windows\Engine.cs scripts\windows\Setup.cs
 }
 if($LASTEXITCODE){throw 'Compilazione fallita'}
 if(!$EngineOnly){Get-FileHash $target|Select-Object -ExpandProperty Hash}
}finally{Pop-Location}
