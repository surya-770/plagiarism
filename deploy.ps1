param(
    [Parameter(Mandatory = $true)]
    [string]$RepoUrl
)

Write-Host "=== AcademiGuard Deployment ===" -ForegroundColor Cyan

# Check if git is installed
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: Git is not installed. Install it from https://git-scm.com/" -ForegroundColor Red
    exit 1
}

Set-Location $PSScriptRoot

# Initialize git repo if not already
if (-not (Test-Path ".git")) {
    Write-Host "Initializing Git repository..." -ForegroundColor Yellow
    git init
    git branch -M main
}

# Add remote
$existingRemote = git remote get-url origin 2>$null
if ($existingRemote) {
    Write-Host "Updating remote origin to: $RepoUrl" -ForegroundColor Yellow
    git remote set-url origin $RepoUrl
}
else {
    Write-Host "Adding remote origin: $RepoUrl" -ForegroundColor Yellow
    git remote add origin $RepoUrl
}

# Stage, commit, and push
Write-Host "Staging files..." -ForegroundColor Yellow
git add index.html app.js styles.css README.md server.ps1 deploy.ps1

Write-Host "Creating commit..." -ForegroundColor Yellow
git commit -m "Deploy AcademiGuard v1.0 - Plagiarism & AI Content Detector"

Write-Host "Pushing to GitHub..." -ForegroundColor Yellow
git push -u origin main

Write-Host ""
Write-Host "=== Deployment Complete! ===" -ForegroundColor Green
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. Go to your GitHub repo: $RepoUrl" -ForegroundColor White
Write-Host "  2. Settings -> Pages -> Source: Deploy from branch -> main" -ForegroundColor White
Write-Host "  3. Your site will be live in ~1 minute!" -ForegroundColor White
