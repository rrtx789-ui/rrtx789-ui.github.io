# Downloads portable tools into .\tools so nothing needs installing. Usage: bootstrap.ps1 -Tool node|git|gh|adb
param([Parameter(Mandatory = $true)][string]$Tool)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = Split-Path $PSScriptRoot -Parent
$tools = Join-Path $root 'tools'
New-Item -ItemType Directory -Force $tools | Out-Null

function Get-Zip($url, $dest) {
  $zip = Join-Path $tools ([IO.Path]::GetFileName($url))
  Write-Host "Downloading $url"
  Invoke-WebRequest $url -OutFile $zip -UseBasicParsing
  Expand-Archive $zip -DestinationPath $dest -Force
  Remove-Item $zip -Force
}

switch ($Tool) {
  'node' {
    if (-not (Test-Path "$tools\node\node.exe")) {
      Get-Zip 'https://nodejs.org/dist/v22.12.0/node-v22.12.0-win-x64.zip' $tools
      if (Test-Path "$tools\node") { Remove-Item "$tools\node" -Recurse -Force }
      Rename-Item "$tools\node-v22.12.0-win-x64" 'node'
    }
  }
  'git' {
    if (-not (Test-Path "$tools\git\cmd\git.exe")) {
      Get-Zip 'https://github.com/git-for-windows/git/releases/download/v2.47.1.windows.1/MinGit-2.47.1-64-bit.zip' "$tools\git"
    }
  }
  'gh' {
    if (-not (Test-Path "$tools\gh\bin\gh.exe")) {
      Get-Zip 'https://github.com/cli/cli/releases/download/v2.63.2/gh_2.63.2_windows_amd64.zip' "$tools\gh"
    }
  }
  'adb' {
    if (-not (Test-Path "$tools\platform-tools\adb.exe")) {
      Get-Zip 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' $tools
    }
  }
}
Write-Host "$Tool ready"
