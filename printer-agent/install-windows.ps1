# Pasang agent sebagai Scheduled Task (jalan otomatis saat boot).
# Jalankan PowerShell sebagai Administrator:  powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
$ErrorActionPreference = 'Stop'

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node -ErrorAction SilentlyContinue).Source

if (-not $node) {
    Write-Error 'Node.js (>= 18) belum terpasang. Unduh dari https://nodejs.org'
}

$action = New-ScheduledTaskAction -Execute $node -Argument "`"$dir\agent.js`"" -WorkingDirectory $dir
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask -TaskName 'BukuTamuPrinterAgent' -Action $action -Trigger $trigger `
    -Settings $settings -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName 'BukuTamuPrinterAgent'

Write-Host 'Service terpasang (task: BukuTamuPrinterAgent). Hapus dengan: Unregister-ScheduledTask BukuTamuPrinterAgent'
