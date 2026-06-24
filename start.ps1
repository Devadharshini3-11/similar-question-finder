$projectDir = "C:\Users\Devadharshini\.gemini\antigravity\scratch\similar-question-finder"
$nodeExe = Join-Path $projectDir ".node\node.exe"

# 1. Check if agy-node.cmd is available in PATH
$nodeCmd = Get-Command "agy-node.cmd" -ErrorAction SilentlyContinue

if ($nodeCmd) {
    Write-Host "Starting Similar Question Finder server using system runtime..." -ForegroundColor Cyan
    Write-Host "Server will be accessible at http://localhost:3000" -ForegroundColor Green
    & "agy-node.cmd" --experimental-sqlite server.js
} else {
    # 2. Fallback to local portable node.exe
    if (!(Test-Path $nodeExe)) {
        Write-Host "Local Node.js not found. Running setup script..." -ForegroundColor Yellow
        & (Join-Path $projectDir "node-setup.ps1")
    }
    
    Write-Host "Starting Similar Question Finder server using local portable runtime..." -ForegroundColor Cyan
    Write-Host "Server will be accessible at http://localhost:3000" -ForegroundColor Green
    & $nodeExe --experimental-sqlite server.js
}
