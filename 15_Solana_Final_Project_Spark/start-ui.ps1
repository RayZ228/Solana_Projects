# Переходим в директорию с React-приложением относительно расположения скрипта
Set-Location -Path "$PSScriptRoot\app"

# Проверяем / обновляем зависимости
Write-Host "Checking dependencies..." -ForegroundColor Cyan
npm install

# Запускаем Vite-сервер разработки
Write-Host "Starting Vite dev server on http://localhost:5173 ..." -ForegroundColor Green
npm run dev
