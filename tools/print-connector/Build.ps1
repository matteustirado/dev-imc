param([string]$OutputDirectory = (Join-Path $env:TEMP 'VorticePrintBuild'))

$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$out = Join-Path (Resolve-Path -LiteralPath $OutputDirectory) 'vortice-print-0.1.0.exe'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$source = Join-Path $PSScriptRoot 'Program.cs'
& $csc /nologo /target:winexe /codepage:65001 /optimize+ "/out:$out" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll /reference:System.Security.dll $source
if ($LASTEXITCODE) { throw 'Falha ao compilar o conector de impressão.' }
Get-Item -LiteralPath $out
