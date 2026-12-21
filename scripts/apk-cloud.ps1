# One-shot APK: signs you in to GitHub, uploads this project, lets GitHub build the APK, downloads it here.
$ErrorActionPreference = 'Continue'  # native tools write to stderr; we check $LASTEXITCODE ourselves
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
foreach ($t in 'git', 'gh', 'adb') { & "$PSScriptRoot\bootstrap.ps1" -Tool $t }
$env:PATH = "$root\tools\git\cmd;$root\tools\gh\bin;$root\tools\platform-tools;$env:PATH"

if (-not (Test-Path '.github\workflows\build-apk.yml')) { throw 'Missing .github\workflows\build-apk.yml - re-extract the zip (hidden folder .github must be included).' }

& gh auth status 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Sign in to GitHub: a code + browser page will open. (free account is fine)'
  & gh auth login --web --git-protocol https --scopes 'repo,workflow'
  if ($LASTEXITCODE -ne 0) { throw 'GitHub sign-in failed' }
}
& gh auth setup-git
$login = (& gh api user -q .login).Trim()
$name = "$login.github.io"   # must be the user-site repo: Quest needs assetlinks.json at the host root

if (-not (Test-Path '.git')) { & git init -b main | Out-Null }
& git config user.name  $login
& git config user.email "$login@users.noreply.github.com"
Set-Content -Path '.gitignore' -Value "tools/`ndist/`napk-out/`nnode_modules/`n*.zip`n"
& git add -A
& git commit -m 'Thursday-VR' 2>$null | Out-Null

& gh repo view "$login/$name" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { & gh repo create $name --public }
& git remote remove origin 2>$null
& git remote add origin "https://github.com/$login/$name.git"

# Pages must exist before the workflow deploys to it
& gh api -X POST "repos/$login/$name/pages" -f build_type=workflow 2>$null | Out-Null

& git push -u origin main --force
if ($LASTEXITCODE -ne 0) { throw 'git push failed (if it mentions "workflow" scope: run  tools\gh\bin\gh auth refresh -s workflow  then retry)' }

Write-Host 'Waiting for GitHub to start the build...'
Start-Sleep 15
$id = ''
$sha = (& git rev-parse HEAD).Trim()
for ($i = 0; $i -lt 12 -and -not $id; $i++) { $id = (& gh run list --repo "$login/$name" --commit $sha -L 1 --json databaseId -q '.[0].databaseId'); if (-not $id) { Start-Sleep 5 } }
if (-not $id) { throw 'No build started. Open https://github.com/' + "$login/$name" + '/actions and click Run workflow.' }
& gh run watch $id --repo "$login/$name" --exit-status
if ($LASTEXITCODE -ne 0) {
  Write-Host "`n===== FAILED STEP LOG (last 60 lines) - paste this to Claude =====" 
  & gh run view $id --repo "$login/$name" --log-failed 2>&1 | Select-Object -Last 60
  throw "Build failed. Open https://github.com/$login/$name/actions/runs/$id to see which step."
}

Remove-Item apk-out -Recurse -Force -ErrorAction SilentlyContinue
& gh run download $id --repo "$login/$name" -n Thursday-VR-apk -D apk-out
Copy-Item 'apk-out\app-release-signed.apk' 'Thursday-VR.apk' -Force
$dl = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'Downloads'
New-Item -ItemType Directory -Force $dl | Out-Null
Copy-Item 'Thursday-VR.apk' (Join-Path $dl 'Thursday-VR.apk') -Force
Write-Host "`nAPK saved to: $dl\Thursday-VR.apk"
Start-Process explorer.exe "/select,`"$dl\Thursday-VR.apk`""
if ((& adb devices) -match "`tdevice") { & adb install -r 'Thursday-VR.apk'; Write-Host 'Installed on your Quest (Library > Unknown Sources).' }
else { Write-Host 'Plug in the Quest (Developer Mode on, allow USB debugging) and run:  tools\platform-tools\adb install -r Thursday-VR.apk' }
