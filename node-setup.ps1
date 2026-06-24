$ErrorActionPreference = "Stop"

$projectDir = "C:\Users\Devadharshini\.gemini\antigravity\scratch\similar-question-finder"
$nodeDir = Join-Path $projectDir ".node"
$zipFile = Join-Path $projectDir "node-portable.zip"

Write-Host "=== Setting up Local Environment ===" -ForegroundColor Yellow

if (!(Test-Path $nodeDir)) {
    Write-Host "Downloading portable Node.js (v22.11.0)..." -ForegroundColor Cyan
    $url = "https://nodejs.org/dist/v22.11.0/node-v22.11.0-win-x64.zip"
    Invoke-WebRequest -Uri $url -OutFile $zipFile
    
    Write-Host "Extracting Node.js..." -ForegroundColor Cyan
    $tempExtract = Join-Path $projectDir "node_temp_extract"
    if (Test-Path $tempExtract) { Remove-Item -Recurse -Force $tempExtract }
    Expand-Archive -Path $zipFile -DestinationPath $tempExtract
    
    $extractedFolder = Join-Path $tempExtract "node-v22.11.0-win-x64"
    Move-Item -Path $extractedFolder -Destination $nodeDir
    
    Remove-Item -Force $zipFile
    Remove-Item -Recurse -Force $tempExtract
    Write-Host "Node.js successfully installed to .node/" -ForegroundColor Green
} else {
    Write-Host "Node.js is already installed locally." -ForegroundColor Green
}

$npmCmd = Join-Path $nodeDir "npm.cmd"

if (Test-Path $npmCmd) {
    Write-Host "Installing dependencies using portable npm..." -ForegroundColor Cyan
    & $npmCmd install
    Write-Host "Dependencies installed successfully!" -ForegroundColor Green
} else {
    Write-Error "Could not locate npm.cmd in portable Node directory!"
}

Write-Host "=== Setup Complete! ===" -ForegroundColor Yellow
Write-Host "You can now run the project using ./start.ps1" -ForegroundColor Yellow
