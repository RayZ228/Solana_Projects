# Builds the Vite frontend and deploys it to https://spark-crowdfund.vercel.app
$ErrorActionPreference = "Stop"
Set-Location -Path "$PSScriptRoot\app"
npm run build
Copy-Item -Force "vercel.json" "dist\vercel.json"
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue "dist\.vercel"
Set-Location -Path "$PSScriptRoot\app\dist"
vercel deploy --prod --yes --project spark-crowdfund --scope team_inu4XDEOurPEsD89xKGWiCab
